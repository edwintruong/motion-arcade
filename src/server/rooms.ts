import {
  parseRoomSettings,
  type RoomSettings,
  type RoomListing,
} from "../shared/directory";
import {
  defaultProfile,
  idleController,
  parseProfile,
  parseStatus,
  type LobbyPlayer,
  type PlayerProfile,
  type GamePhase,
} from "../shared/multiplayer";
import type { Server } from "node:http";
import { randomInt, randomUUID } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import {
  MAX_CONTROLLERS,
  PAIR_CODE_LENGTH,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  type ServerMessage,
} from "../shared/protocol";

/** One computer (the host, showing the game) and its phones, one per seat. */
interface Room {
  settings?: RoomSettings;
  ownerName?: string;
  parent?: Room;
  pairCode?: string;
  code: string;
  host: WebSocket;
  controllers: (WebSocket | undefined)[];
  /** The other computer in an online match, if any. */
  opponent?: Room;
  token?: string;
  expiresAt?: number;
  players: LobbyPlayer[];
  accepting: boolean;
  game?: Game;
  reservations: ({ token: string; until: number } | undefined)[];
}

interface Game {
  id: string;
  rooms: Room[];
  kind: "local2" | "online";
  phase: GamePhase;
  revision: number;
  startsAt: number;
  waitUntil: number;
  timer?: ReturnType<typeof setTimeout>;
  snapshot?: unknown;
  freezePending?: boolean;
}

type Seat = { room: Room; slot: number | "host" };

function send(ws: WebSocket | undefined, msg: ServerMessage) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function parse(raw: string): ClientMessage | null {
  try {
    const m = JSON.parse(raw);
    const slot = m?.slot;
    const token =
      typeof m?.token === "string" &&
      m.token.length >= 16 &&
      m.token.length <= 128
        ? m.token
        : undefined;
    const slotOk =
      slot === undefined ||
      (Number.isInteger(slot) && slot >= 0 && slot < MAX_CONTROLLERS);
    switch (m?.type) {
      case "resume-room":
        if (typeof m.code === "string" && token)
          return { type: "resume-room", code: m.code, token };
        break;
      case "checkpoint":
        if (
          typeof m.gameId === "string" &&
          m.snapshot &&
          typeof m.snapshot === "object" &&
          (m.pauseRevision === undefined ||
            (Number.isInteger(m.pauseRevision) && m.pauseRevision >= 0))
        )
          return {
            type: "checkpoint",
            gameId: m.gameId,
            snapshot: m.snapshot,
            pauseRevision: m.pauseRevision,
          };
        break;
      case "watch-rooms":
      case "leave-room":
      case "close-room":
        return { type: m.type };
      case "pair-controller":
        if (typeof m.code === "string" && token)
          return { type: m.type, code: m.code, token };
        break;
      case "create-room": {
        const settings = parseRoomSettings(m.settings);
        if (
          m.settings !== undefined &&
          (!settings || !token || !parseProfile(m.profile))
        )
          break;
        return {
          type: "create-room",
          token,
          settings,
          profile: parseProfile(m.profile) ?? undefined,
        };
      }
      case "join-room":
        if (typeof m.code === "string" && slotOk)
          return {
            type: "join-room",
            code: m.code,
            slot,
            token,
            profile: parseProfile(m.profile) ?? undefined,
          };
        break;
      case "controller-status": {
        const profile = parseProfile(m.profile),
          status = parseStatus(m.status);
        if (profile && status)
          return { type: "controller-status", profile, status };
        break;
      }
      case "prepare-game":
        if (m.kind === "local2" || m.kind === "online")
          return { type: "prepare-game", kind: m.kind };
        break;
      case "end-game":
        return { type: "end-game" };
      case "continue-wait":
        return { type: "continue-wait" };
      case "to-host":
        if ("data" in m) return { type: "to-host", data: m.data };
        break;
      case "to-controller":
        if ("data" in m && slotOk)
          return { type: "to-controller", slot, data: m.data };
        break;
      case "join-match":
        if (typeof m.code === "string")
          return { type: "join-match", code: m.code };
        break;
      case "leave-match":
        return { type: "leave-match" };
      case "to-opponent":
        if ("data" in m) return { type: "to-opponent", data: m.data };
        break;
    }
  } catch {}
  return null;
}

/** Serves rooms over WebSocket at `path` on an existing HTTP server. */
export function attachRooms(http: Server, path = "/ws", heartbeatMs = 15_000) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const rooms = new Map<string, Room>();
  /** Where each connection currently sits. */
  const seats = new Map<WebSocket, Seat>();
  const watchers = new Set<WebSocket>();
  function directory() {
    const listings: RoomListing[] = [...rooms.values()]
      .filter((r) => r.settings?.visibility === "public" && !r.parent)
      .map((r) => ({
        ...r.settings!,
        code: r.code,
        owner: r.ownerName!,
        occupancy:
          r.settings!.mode === "online"
            ? 1 + Number(!!r.opponent)
            : r.players.filter((p, i) => p.connected || !!r.reservations[i])
                .length,
        phase: r.game && r.game.phase !== "lobby" ? "playing" : "waiting",
      }));
    watchers.forEach((ws) =>
      send(ws, { type: "room-directory", rooms: listings }),
    );
  }
  function closeRoom(
    room: Room,
    reason: "owner-left" | "owner-timeout" | "left",
  ) {
    const members = [room, ...(room.opponent ? [room.opponent] : [])];
    unlink(room);
    for (const r of members) {
      rooms.delete(r.code);
      for (const ws of [r.host, ...r.controllers])
        if (ws) {
          seats.delete(ws);
          send(ws, { type: "room-closed", reason });
        }
    }
    directory();
  }

  // Only claim our own path, so other upgrade listeners (Vite HMR) still work.
  http.on("upgrade", (req, socket, head) => {
    if (new URL(req.url ?? "", "http://x").pathname !== path) return;
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });

  function newCode(): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < ROOM_CODE_LENGTH; i++)
        code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
  }

  function broadcast(room: Room) {
    directory();
    if (!room.token) return;
    const g = room.game;
    const opponent =
      g?.kind === "online"
        ? g.rooms.find((r) => r !== room)?.players[0]
        : undefined;
    const msg: ServerMessage = {
      type: "lobby-state",
      state: {
        players: room.players,
        opponent,
        accepting: room.accepting,
        game: g
          ? {
              id: g.id,
              kind: g.kind,
              side: g.rooms[0] === room ? 0 : 1,
              phase: g.phase,
              revision: g.revision,
              countdownMs: Math.max(0, g.startsAt - Date.now()),
              waitMs: Math.max(0, g.waitUntil - Date.now()),
              needsCheckpoint: g.freezePending && g.rooms[0] === room,
              snapshot:
                !g.freezePending &&
                (g.phase === "paused" || g.phase === "countdown")
                  ? g.snapshot
                  : undefined,
            }
          : undefined,
      },
    };
    send(room.host, msg);
    room.controllers.forEach((c) => send(c, msg));
  }
  function gameReady(g: Game) {
    return g.rooms.every(
      (r) =>
        r.host.readyState === WebSocket.OPEN &&
        (g.kind === "local2" ? r.players : r.players.slice(0, 1)).every(
          (p) => p.connected && p.status.ready,
        ),
    );
  }
  function refreshGame(room: Room) {
    const g = room.game;
    if (!g) {
      broadcast(room);
      return;
    }
    if (gameReady(g) && !g.freezePending) {
      if (g.phase === "lobby" || g.phase === "paused") {
        if (g.phase === "paused" && g.waitUntil <= Date.now()) {
          g.rooms.forEach(broadcast);
          return;
        }
        g.phase = "countdown";
        g.startsAt = Date.now() + 3000;
        g.revision++;
        g.timer = setTimeout(() => {
          if (!gameReady(g)) {
            refreshGame(room);
            return;
          }
          g.phase = "playing";
          g.revision++;
          g.rooms.forEach(broadcast);
        }, 3000);
        g.timer.unref();
      }
    } else if (g.phase === "countdown" || g.phase === "playing") {
      g.rooms.forEach((r) =>
        r.players.forEach((p) => (p.status.ready = false)),
      );
      clearTimeout(g.timer);
      g.freezePending = g.rooms[0]!.host.readyState === WebSocket.OPEN;
      g.phase = "paused";
      g.startsAt = 0;
      g.waitUntil = Date.now() + 60_000;
      g.revision++;
    }
    g.rooms.forEach(broadcast);
  }
  function newGame(members: Room[], kind: Game["kind"]) {
    const g: Game = {
      id: randomUUID(),
      rooms: members,
      kind,
      phase: "lobby",
      revision: 0,
      startsAt: 0,
      waitUntil: 0,
    };
    members.forEach((r) => {
      r.game = g;
      r.accepting = false;
    });
    refreshGame(members[0]!);
  }
  function endGame(room: Room) {
    const g = room.game;
    if (g) {
      clearTimeout(g.timer);
      g.rooms.forEach((r) => {
        r.game = undefined;
        r.players.forEach((p) => (p.status.ready = false));
      });
      g.rooms.forEach(broadcast);
    }
    room.accepting = false;
  }

  function resetGame(room: Room) {
    const g = room.game;
    if (!g) {
      broadcast(room);
      return;
    }
    const members = g.rooms,
      kind = g.kind;
    endGame(room);
    newGame(members, kind);
  }
  function leaveGuestScreen(room: Room) {
    const owner = room.parent;
    if (!owner) return;
    unlink(room);
    rooms.delete(room.code);
    for (const ws of [room.host, ...room.controllers])
      if (ws) {
        seats.delete(ws);
        send(ws, { type: "room-closed", reason: "left" });
      }
    owner.accepting = true;
    broadcast(owner);
  }

  /** A room lives exactly as long as its host; phones can come and go. */
  function leave(ws: WebSocket) {
    const seat = seats.get(ws);
    if (!seat) return;
    seats.delete(ws);
    const { room, slot } = seat;
    if (slot === "host") {
      if (room.host !== ws) return;
      if (room.token) {
        room.expiresAt = Date.now() + 60_000;
        if (room.game?.rooms[0] === room) room.game.freezePending = false;
        room.players.forEach((p) => (p.status.ready = false));
        room.controllers.forEach((c) => send(c, { type: "host-away" }));
        refreshGame(room);
        return;
      }
      unlink(room);
      rooms.delete(room.code);
      room.controllers.forEach((c, i) => {
        if (!c) return;
        seats.delete(c);
        send(c, { type: "peer-left", slot: i });
      });
    } else {
      room.controllers[slot] = undefined;
      room.players[slot]!.connected = false;
      room.players[slot]!.status.ready = false;
      if (room.reservations[slot])
        room.reservations[slot]!.until = Date.now() + 60_000;
      send(room.host, { type: "peer-left", slot });
      refreshGame(room);
    }
  }

  function unlink(room: Room) {
    endGame(room);
    const opponent = room.opponent;
    if (!opponent) return;
    room.opponent = opponent.opponent = undefined;
    send(opponent.host, { type: "opponent-left" });
  }

  function uniqueProfile(
    room: Room,
    slot: number,
    profile: PlayerProfile,
  ): PlayerProfile {
    const names = room.players
      .filter(
        (p) =>
          p.slot !== slot &&
          (p.connected ||
            room.reservations[p.slot] ||
            (room.settings?.mode === "online" && p.slot === 0)),
      )
      .map((p) => p.profile.name);
    let name = profile.name;
    for (let n = 2; names.includes(name); n++)
      name = `${profile.name.slice(0, 19)} (${n})`;
    return { ...profile, name };
  }

  function join(
    ws: WebSocket,
    rawCode: string,
    wanted?: number,
    token?: string,
    profile?: PlayerProfile,
    pairing = false,
  ) {
    if (seats.has(ws))
      return send(ws, { type: "error", reason: "already-in-room" });
    const code = rawCode.trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return send(ws, { type: "error", reason: "room-not-found" });
    if (
      (room.settings?.mode === "online" || room.parent) &&
      !pairing &&
      !room.reservations.some((r) => r?.token === token)
    )
      return send(ws, { type: "error", reason: "pairing-required" });
    const limit =
      room.settings?.mode === "online" || room.parent ? 1 : MAX_CONTROLLERS;
    if (
      token &&
      [...rooms.values()].some(
        (r) =>
          r !== room &&
          r.reservations.some(
            (res) =>
              res?.token === token && (res.until > Date.now() || !!r.game),
          ),
      )
    )
      return send(ws, { type: "error", reason: "already-in-room" });
    const free = (i: number) =>
      i < limit &&
      !room.controllers[i] &&
      (!room.reservations[i] ||
        (room.reservations[i]!.until < Date.now() && !room.game) ||
        room.reservations[i]!.token === token);
    if (wanted !== undefined && !free(wanted))
      return send(ws, { type: "error", reason: "seat-taken" });
    const reserved = token
      ? room.reservations.findIndex((r) => r?.token === token)
      : -1;
    if (reserved >= 0 && !free(reserved))
      return send(ws, { type: "error", reason: "session-in-use" });
    let slot =
      reserved >= 0
        ? reserved
        : wanted !== undefined && free(wanted)
          ? wanted
          : 0;
    while (slot < limit && !free(slot)) slot++;
    if (slot >= limit) return send(ws, { type: "error", reason: "room-full" });
    if (profile && reserved < 0 && !pairing)
      room.players[slot]!.profile = uniqueProfile(room, slot, profile);
    room.controllers[slot] = ws;
    room.players[slot]!.connected = true;
    room.players[slot]!.status = idleController();
    room.reservations[slot] = token ? { token, until: Infinity } : undefined;
    seats.set(ws, { room, slot });
    send(ws, {
      type: "room-joined",
      code,
      slot,
      ...(room.token ? { profile: room.players[slot]!.profile } : {}),
    });
    send(room.host, { type: "peer-joined", slot });
    refreshGame(room);
  }

  function handle(ws: WebSocket, msg: ClientMessage) {
    const seat = seats.get(ws);
    switch (msg.type) {
      case "watch-rooms":
        watchers.add(ws);
        directory();
        return;
      case "pair-controller": {
        const target = [...rooms.values()].find(
          (r) => r.pairCode === msg.code.trim().toUpperCase(),
        );
        if (!target)
          return send(ws, { type: "error", reason: "room-not-found" });
        return join(ws, target.code, 0, msg.token, undefined, true);
      }
      case "close-room":
        if (seat?.slot !== "host" || !seat.room.settings || seat.room.parent)
          break;
        return closeRoom(seat.room, "owner-left");
      case "leave-room": {
        if (!seat) return send(ws, { type: "room-closed", reason: "left" });
        if (seat.slot === "host") {
          if (!seat.room.parent) return closeRoom(seat.room, "owner-left");
          leaveGuestScreen(seat.room);
        } else {
          leave(ws);
          seat.room.reservations[seat.slot] = undefined;
          if (!seat.room.parent && seat.room.settings?.mode !== "online")
            seat.room.players[seat.slot]!.profile = defaultProfile(seat.slot);
          resetGame(seat.room);
          send(ws, { type: "room-closed", reason: "left" });
        }
        directory();
        return;
      }
      case "resume-room": {
        const room = rooms.get(msg.code);
        if (
          !room ||
          room.token !== msg.token ||
          (room.expiresAt !== undefined && room.expiresAt < Date.now())
        )
          return send(ws, { type: "error", reason: "session-expired" });
        if (room.host.readyState === WebSocket.OPEN && room.host !== ws)
          return send(ws, { type: "error", reason: "session-in-use" });
        leave(ws);
        seats.delete(room.host);
        room.host = ws;
        room.expiresAt = undefined;
        seats.set(ws, { room, slot: "host" });
        send(ws, {
          type: "room-created",
          code: room.code,
          ...(room.pairCode ? { pairCode: room.pairCode } : {}),
        });
        refreshGame(room);
        return;
      }
      case "checkpoint": {
        const g = seat?.room.game;
        if (
          seat?.slot !== "host" ||
          !g ||
          g.rooms[0] !== seat.room ||
          g.id !== msg.gameId ||
          (g.phase !== "playing" && g.phase !== "paused")
        )
          break;
        // Only a reply to this exact pause may settle the freeze barrier.
        // Periodic packets already in flight must never acknowledge it.
        if (
          g.phase === "paused" &&
          (!g.freezePending || msg.pauseRevision !== g.revision)
        )
          return;
        if (g.phase === "playing" && msg.pauseRevision !== undefined) return;
        g.snapshot = msg.snapshot;
        if (g.freezePending) {
          g.freezePending = false;
          g.revision++;
          refreshGame(seat.room);
        }
        return;
      }

      case "create-room": {
        if (seat) return send(ws, { type: "error", reason: "already-in-room" });
        if (
          msg.settings &&
          [...rooms.values()].some((r) => r.token === msg.token)
        )
          return send(ws, { type: "error", reason: "already-in-room" });
        const room: Room = {
          code: newCode(),
          settings: msg.settings,
          ownerName: msg.profile?.name,
          pairCode:
            msg.settings?.mode === "online"
              ? randomUUID()
                  .replaceAll("-", "")
                  .slice(0, PAIR_CODE_LENGTH)
                  .toUpperCase()
              : undefined,
          host: ws,
          controllers: [],
          reservations: [],
          token: msg.token,
          accepting: false,
          players: [0, 1].map((slot) => ({
            slot,
            connected: false,
            profile: defaultProfile(slot),
            status: idleController(),
          })),
        };
        if (msg.profile) room.players[0]!.profile = msg.profile;
        rooms.set(room.code, room);
        seats.set(ws, { room, slot: "host" });
        send(ws, {
          type: "room-created",
          code: room.code,
          ...(room.pairCode ? { pairCode: room.pairCode } : {}),
        });
        if (room.settings?.mode === "local2") newGame([room], "local2");
        if (room.settings?.mode === "online") room.accepting = true;
        return broadcast(room);
      }
      case "join-room":
        return join(ws, msg.code, msg.slot, msg.token, msg.profile);
      case "controller-status": {
        if (!seat || seat.slot === "host") break;
        const p = seat.room.players[seat.slot]!;
        p.profile = uniqueProfile(seat.room, seat.slot, {
          ...msg.profile,
          name:
            seat.room.settings?.mode === "online" || seat.room.parent
              ? p.profile.name
              : msg.profile.name,
        });
        p.status = msg.status;
        refreshGame(seat.room);
        return;
      }
      case "prepare-game": {
        if (seat?.slot !== "host") break;
        if (seat.room.game) break;
        if (msg.kind === "local2") newGame([seat.room], "local2");
        else {
          seat.room.accepting = !seat.room.accepting;
          broadcast(seat.room);
        }
        return;
      }
      case "end-game":
        if (seat?.slot !== "host") break;
        if (seat.room.settings || seat.room.parent) {
          resetGame(seat.room);
          return;
        }
        unlink(seat.room);
        broadcast(seat.room);
        return;
      case "continue-wait":
        if (seat?.slot !== "host" || seat.room.game?.phase !== "paused") break;
        seat.room.game.waitUntil = Date.now() + 60_000;
        for (const member of seat.room.game.rooms) {
          if (member.expiresAt !== undefined && !member.settings)
            member.expiresAt = seat.room.game.waitUntil;
          member.reservations.forEach((reservation, slot) => {
            if (reservation && !member.controllers[slot])
              reservation.until = seat.room.game!.waitUntil;
          });
        }
        refreshGame(seat.room);
        return;
      case "to-host":
        if (!seat || seat.slot === "host") break;
        return send(seat.room.host, {
          type: "from-controller",
          slot: seat.slot,
          data: msg.data,
        });
      case "to-controller": {
        if (seat?.slot !== "host") break;
        const targets =
          msg.slot === undefined
            ? seat.room.controllers
            : [seat.room.controllers[msg.slot]];
        for (const c of targets) send(c, { type: "from-host", data: msg.data });
        return;
      }
      case "join-match": {
        if (seat?.slot !== "host") break;
        const mine = seat.room;
        const theirs = rooms.get(msg.code.trim().toUpperCase());
        if (!theirs || theirs === mine)
          return send(ws, { type: "error", reason: "match-not-found" });
        if (theirs.token && !theirs.accepting)
          return send(ws, { type: "error", reason: "match-not-found" });
        if (mine.game || theirs.game)
          return send(ws, { type: "error", reason: "match-full" });
        if (theirs.opponent)
          return send(ws, { type: "error", reason: "match-full" });
        unlink(mine);
        if (theirs.settings) {
          mine.parent = theirs;
          mine.players[0]!.profile = uniqueProfile(
            theirs,
            -1,
            mine.players[0]!.profile,
          );
          mine.pairCode = randomUUID()
            .replaceAll("-", "")
            .slice(0, PAIR_CODE_LENGTH)
            .toUpperCase();
          send(ws, {
            type: "room-created",
            code: mine.code,
            pairCode: mine.pairCode,
          });
        }
        mine.opponent = theirs;
        theirs.opponent = mine;
        send(ws, { type: "match-joined", code: theirs.code });
        send(theirs.host, { type: "opponent-joined" });
        if (mine.token && theirs.token) newGame([theirs, mine], "online");
        return;
      }
      case "leave-match":
        if (seat?.slot !== "host") break;
        return unlink(seat.room);
      case "to-opponent":
        if (seat?.slot !== "host" || !seat.room.opponent) break;
        if (seat.room.game && seat.room.game.phase !== "playing") return;
        return send(seat.room.opponent.host, {
          type: "from-opponent",
          data: msg.data,
        });
    }
    send(ws, { type: "error", reason: "bad-message" });
  }

  const expiry = setInterval(() => {
    rooms.forEach((room) => {
      if (room.expiresAt !== undefined && room.expiresAt <= Date.now()) {
        if (room.settings) {
          closeRoom(room, "owner-timeout");
          return;
        }
        if (room.parent) {
          leaveGuestScreen(room);
          return;
        }
        if (
          room.game?.rooms.some(
            (other) =>
              other !== room && other.host.readyState === WebSocket.OPEN,
          )
        )
          return;
        unlink(room);
        rooms.delete(room.code);
        room.controllers.forEach((c, slot) => {
          if (c) {
            seats.delete(c);
            send(c, { type: "peer-left", slot });
          }
        });
      }
    });
  }, 1000);
  expiry.unref();
  // A phone that drops off wifi never says goodbye; pings find it.
  const alive = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate();
      alive.delete(ws);
      ws.ping();
    }
  }, heartbeatMs);
  http.on("close", () => {
    clearInterval(heartbeat);
    clearInterval(expiry);
    rooms.forEach((r) => clearTimeout(r.game?.timer));
  });

  wss.on("connection", (ws: WebSocket) => {
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
    ws.on("close", () => {
      watchers.delete(ws);
      leave(ws);
    });
    ws.on("error", () => ws.terminate());
    ws.on("message", (raw) => {
      const msg = parse(String(raw));
      if (msg) handle(ws, msg);
      else send(ws, { type: "error", reason: "bad-message" });
    });
  });
}
