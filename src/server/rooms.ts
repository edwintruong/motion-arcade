import {
  defaultProfile,
  idleController,
  parseProfile,
  parseStatus,
  type LobbyPlayer,
  type GamePhase,
} from "../shared/multiplayer";
import type { Server } from "node:http";
import { randomInt, randomUUID } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
import {
  MAX_CONTROLLERS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  type ServerMessage,
} from "../shared/protocol";

/** One computer (the host, showing the game) and its phones, one per seat. */
interface Room {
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
      case "create-room":
        return { type: "create-room", token };
      case "join-room":
        if (typeof m.code === "string" && slotOk)
          return { type: "join-room", code: m.code, slot, token };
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

  function join(
    ws: WebSocket,
    rawCode: string,
    wanted?: number,
    token?: string,
  ) {
    leave(ws);
    const code = rawCode.trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return send(ws, { type: "error", reason: "room-not-found" });
    const free = (i: number) =>
      i < MAX_CONTROLLERS &&
      !room.controllers[i] &&
      (!room.reservations[i] ||
        (room.reservations[i]!.until < Date.now() && !room.game) ||
        room.reservations[i]!.token === token);
    if (wanted !== undefined && !free(wanted))
      return send(ws, { type: "error", reason: "seat-taken" });
    let slot = wanted !== undefined && free(wanted) ? wanted : 0;
    while (slot < MAX_CONTROLLERS && !free(slot)) slot++;
    if (slot >= MAX_CONTROLLERS)
      return send(ws, { type: "error", reason: "room-full" });
    room.controllers[slot] = ws;
    room.players[slot]!.connected = true;
    room.players[slot]!.status = idleController();
    room.reservations[slot] = token ? { token, until: Infinity } : undefined;
    seats.set(ws, { room, slot });
    send(ws, { type: "room-joined", code, slot });
    send(room.host, { type: "peer-joined", slot });
    refreshGame(room);
  }

  function handle(ws: WebSocket, msg: ClientMessage) {
    const seat = seats.get(ws);
    switch (msg.type) {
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
        send(ws, { type: "room-created", code: room.code });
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
        leave(ws);
        const room: Room = {
          code: newCode(),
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
        rooms.set(room.code, room);
        seats.set(ws, { room, slot: "host" });
        send(ws, { type: "room-created", code: room.code });
        return broadcast(room);
      }
      case "join-room":
        return join(ws, msg.code, msg.slot, msg.token);
      case "controller-status": {
        if (!seat || seat.slot === "host") break;
        const p = seat.room.players[seat.slot]!;
        p.profile = msg.profile;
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
        unlink(seat.room);
        broadcast(seat.room);
        return;
      case "continue-wait":
        if (seat?.slot !== "host" || seat.room.game?.phase !== "paused") break;
        seat.room.game.waitUntil = Date.now() + 60_000;
        for (const member of seat.room.game.rooms) {
          if (member.expiresAt !== undefined)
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
    ws.on("close", () => leave(ws));
    ws.on("error", () => ws.terminate());
    ws.on("message", (raw) => {
      const msg = parse(String(raw));
      if (msg) handle(ws, msg);
      else send(ws, { type: "error", reason: "bad-message" });
    });
  });
}
