import { CHARACTER_DESIGNS } from "../shared/characters";
import {
  parseRoomSettings,
  type RoomSettings,
  type RoomListing,
} from "../shared/directory";
import {
  GENERIC_NAME,
  seatName,
  defaultProfile,
  idleController,
  parseProfile,
  parseStatus,
  soloAvailable,
  type LobbyPlayer,
  type PlayerProfile,
  type GamePhase,
  type GameInfo,
} from "../shared/multiplayer";
import { randomInt, randomUUID } from "node:crypto";
import {
  MAX_CONTROLLERS,
  PAIR_CODE_LENGTH,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  isPairCode,
  type ServerMessage,
} from "../shared/protocol";

/** How long, and for how many rooms, a closed code still says "closed". */
const ENDED_MEMORY_MS = 6 * 60 * 60_000;
const ENDED_MEMORY_SIZE = 5000;
export const MAX_MESSAGE_BYTES = 16 * 1024;
const OPEN = 1;

interface RoomSocket {
  readonly readyState: number;
  send(message: string): void;
}

/** One computer (the host, showing the game) and its phones, one per seat. */
interface Room {
  createdAt: number;
  settings?: RoomSettings;
  parent?: Room;
  pairCode?: string;
  code: string;
  host: RoomSocket;
  controllers: (RoomSocket | undefined)[];
  /** The other computer in an online match, if any. */
  opponent?: Room;
  token?: string;
  expiresAt?: number;
  players: LobbyPlayer[];
  modeSelectorSlot?: number;
  accepting: boolean;
  game?: Game;
  reservations: ({ token: string; until: number } | undefined)[];
}

interface Game {
  id: string;
  modeId: string;
  rooms: Room[];
  kind: GameInfo["kind"];
  level?: GameInfo["level"];
  manualPause?: boolean;
  resumeAfterFreeze?: boolean;
  soloSlot?: number;
  phase: GamePhase;
  revision: number;
  startsAt: number;
  waitUntil: number;
  timer?: ReturnType<typeof setTimeout>;
  snapshot?: unknown;
  freezePending?: boolean;
}

type Seat = { room: Room; slot: number | "host" };

function send(ws: RoomSocket | undefined, msg: ServerMessage) {
  if (ws?.readyState === OPEN) ws.send(JSON.stringify(msg));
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
      case "lookup-room":
        if (typeof m.code === "string") return { type: m.type, code: m.code };
        break;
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
      case "select-mode":
        if (
          ["local2", "ai", "practice"].includes(m.kind) &&
          (m.level === undefined ||
            ["easy", "normal", "hard"].includes(m.level))
        )
          return { type: m.type, kind: m.kind, level: m.level };
        break;
      case "set-visibility":
        if (m.visibility === "public" || m.visibility === "private")
          return { type: m.type, visibility: m.visibility };
        break;
      case "pause-game":
      case "resume-game":
      case "watch-rooms":
      case "leave-room":
      case "close-room":
        return { type: m.type };
      case "pair-controller":
        if (typeof m.code === "string" && token)
          return {
            type: m.type,
            code: m.code,
            token,
            profile: parseProfile(m.profile) ?? undefined,
          };
        break;
      case "create-room": {
        const settings = parseRoomSettings(m.settings);
        if (m.settings !== undefined && (!settings || !token)) break;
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
          return {
            type: "controller-status",
            profile,
            status,
            modeId: typeof m.modeId === "string" ? m.modeId : undefined,
          };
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

/** Room state and relay protocol shared by the Node and Cloudflare transports. */
export function createRoomHub() {
  const rooms = new Map<string, Room>();
  /** Where each connection currently sits. */
  const seats = new Map<RoomSocket, Seat>();
  const watchers = new Set<RoomSocket>();
  /** Codes of rooms that closed recently, so a late link can say so. */
  const ended = new Map<string, number>();
  function missing(code: string): "room-ended" | "room-not-found" {
    const at = ended.get(code);
    return at !== undefined && Date.now() - at < ENDED_MEMORY_MS
      ? "room-ended"
      : "room-not-found";
  }
  function forget(room: Room) {
    rooms.delete(room.code);
    ended.set(room.code, Date.now());
    if (room.pairCode) ended.set(room.pairCode, Date.now());
    if (ended.size > ENDED_MEMORY_SIZE)
      ended.delete(ended.keys().next().value!);
  }
  function directory() {
    const listings: RoomListing[] = [...rooms.values()]
      .filter(
        (r) =>
          r.settings?.visibility === "public" &&
          r.settings.mode === "online" &&
          !r.parent &&
          r.host.readyState === OPEN,
      )
      .map((r) => ({
        ...r.settings!,
        code: r.code,
        createdAt: r.createdAt,
        occupancy:
          r.settings!.mode === "online"
            ? 1 + Number(r.opponent?.host.readyState === OPEN)
            : r.players.filter((p) => p.connected).length,
        joinable:
          r.settings!.mode === "online"
            ? !r.opponent
            : r.players.some((p) => !p.connected && !r.reservations[p.slot]),
        phase:
          r.game && r.game.kind === "online" && r.game.phase !== "lobby"
            ? "playing"
            : "waiting",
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
      forget(r);
      for (const ws of [r.host, ...r.controllers])
        if (ws) {
          seats.delete(ws);
          send(ws, { type: "room-closed", reason });
        }
    }
    directory();
  }

  function newCode(): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < ROOM_CODE_LENGTH; i++)
        code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!rooms.has(code) && !ended.has(code)) return code;
    }
  }

  function liveRoom(room: Room | undefined): room is Room {
    return (
      !!room &&
      room.host.readyState === OPEN &&
      (!room.parent || room.parent.host.readyState === OPEN)
    );
  }

  function findPairCode(code: string) {
    return [...rooms.values()].find((r) => r.pairCode === code);
  }

  function personalPairing(room: Room) {
    return room.settings?.mode === "online" || !!room.parent;
  }

  /** An online room's owner, which may play the computer until a friend comes. */
  function waitingOwner(room: Room) {
    return room.settings?.mode === "online" && !room.parent;
  }

  function modeSelector(room: Room) {
    return room.modeSelectorSlot;
  }

  function isSolo(
    game: Game | undefined,
  ): game is Game & { kind: "ai" | "practice" } {
    return game?.kind === "ai" || game?.kind === "practice";
  }

  function setMode(game: Game, kind: Game["kind"], level?: Game["level"]) {
    if (game.kind === kind && game.level === level) return;
    game.rooms.forEach((room) =>
      room.players.forEach((player) => (player.status.ready = false)),
    );
    game.snapshot = undefined;
    game.waitUntil = 0;
    game.soloSlot = undefined;
    game.modeId = randomUUID();
    game.kind = kind;
    game.level = level;
  }

  function broadcast(room: Room) {
    directory();
    if (!room.token) return;
    const g = room.game;
    const opponent = room.opponent?.players[0];
    const busy = room.opponent?.game && room.opponent.game.kind !== "online";
    const msg: ServerMessage = {
      type: "lobby-state",
      state: {
        roomName: (room.parent ?? room).settings?.name,
        visibility: room.settings?.visibility,
        guest: room.parent ? true : undefined,
        opponentBusy: personalPairing(room) ? !!busy : undefined,
        players: room.players,
        hostWaitMs:
          room.expiresAt === undefined
            ? undefined
            : Math.max(0, room.expiresAt - Date.now()),
        modeSelector:
          room.settings?.mode === "local2" ? modeSelector(room) : undefined,
        opponentScreen: personalPairing(room)
          ? !room.opponent
            ? "waiting"
            : room.opponent.host.readyState === OPEN
              ? "connected"
              : "disconnected"
          : undefined,
        opponent: opponent && {
          ...opponent,
          disconnected:
            opponent.disconnected || room.opponent?.host.readyState !== OPEN,
        },
        accepting: room.accepting,
        game: g
          ? {
              id: g.id,
              modeId: g.modeId,
              kind: g.kind,
              level: g.level,
              manualPause: g.manualPause,
              soloSlot: g.soloSlot,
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
  function requiredPlayers(g: Game, room: Room) {
    return g.kind === "local2"
      ? room.players
      : [room.players[g.soloSlot ?? 0]!];
  }

  function devicesConnected(g: Game) {
    return g.rooms.every(
      (r) =>
        r.host.readyState === OPEN &&
        requiredPlayers(g, r).every((p) => p.connected),
    );
  }

  function gameReady(g: Game) {
    return (
      devicesConnected(g) &&
      g.rooms.every((r) => requiredPlayers(g, r).every((p) => p.status.ready))
    );
  }

  function pauseForReconnect(g: Game) {
    const alreadyPaused = g.phase === "paused";
    clearTimeout(g.timer);
    g.rooms.forEach((r) => r.players.forEach((p) => (p.status.ready = false)));
    g.manualPause = false;
    g.resumeAfterFreeze = false;
    // A manual pause may already have an up-to-date frozen snapshot.
    if (!alreadyPaused) g.freezePending = g.rooms[0]!.host.readyState === OPEN;
    g.phase = "paused";
    g.startsAt = 0;
    g.waitUntil = Date.now() + 60_000;
    g.revision++;
  }

  function refreshGame(room: Room) {
    const g = room.game;
    if (!g) return broadcast(room);
    if (isSolo(g) && g.phase === "lobby" && !g.snapshot)
      g.soloSlot = modeSelector(room);

    if (
      g.phase === "paused" &&
      (g.manualPause || g.resumeAfterFreeze) &&
      !gameReady(g)
    ) {
      pauseForReconnect(g);
    } else if (g.phase === "countdown" && !gameReady(g)) {
      if (devicesConnected(g)) {
        // A player cancelled before service. Keep any recovery snapshot for the next start.
        clearTimeout(g.timer);
        g.phase = "lobby";
        g.startsAt = 0;
        g.revision++;
      } else {
        pauseForReconnect(g);
      }
    } else if (g.phase === "playing" && !gameReady(g)) {
      pauseForReconnect(g);
    } else if (
      (g.phase === "paused" || g.phase === "lobby") &&
      gameReady(g) &&
      !g.freezePending &&
      !g.manualPause &&
      (!g.waitUntil || g.waitUntil > Date.now())
    ) {
      if (g.resumeAfterFreeze) {
        g.phase = "playing";
        g.resumeAfterFreeze = false;
      } else {
        g.phase = "countdown";
        g.startsAt = Date.now() + 3000;
        g.timer = setTimeout(() => {
          if (!gameReady(g)) return refreshGame(room);
          g.phase = "playing";
          g.revision++;
          g.rooms.forEach(broadcast);
        }, 3000);
        g.timer.unref?.();
      }
      g.waitUntil = 0;
      g.revision++;
    }
    g.rooms.forEach(broadcast);
  }
  function newGame(members: Room[], kind: Game["kind"], level?: Game["level"]) {
    const g: Game = {
      id: randomUUID(),
      modeId: randomUUID(),
      rooms: members,
      kind,
      level,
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
    newGame(members, kind, g.level);
  }
  function leaveGuestScreen(room: Room) {
    const owner = room.parent;
    if (!owner) return;
    unlink(room);
    forget(room);
    for (const ws of [room.host, ...room.controllers])
      if (ws) {
        seats.delete(ws);
        send(ws, {
          type: "room-closed",
          reason: ws === room.host ? "left" : "owner-left",
        });
      }
    owner.accepting = true;
    broadcast(owner);
  }

  /** A room lives exactly as long as its host; phones can come and go. */
  function leave(ws: RoomSocket) {
    const seat = seats.get(ws);
    if (!seat) return;
    seats.delete(ws);
    const { room, slot } = seat;
    if (slot === "host") {
      if (room.host !== ws) return;
      if (room.token) {
        room.expiresAt = Date.now() + 60_000;
        scheduleExpiry();
        if (room.game?.rooms[0] === room) room.game.freezePending = false;
        room.players.forEach((p) => (p.status.ready = false));
        room.controllers.forEach((c) => send(c, { type: "host-away" }));
        refreshGame(room);
        return;
      }
      unlink(room);
      forget(room);
      room.controllers.forEach((c, i) => {
        if (!c) return;
        seats.delete(c);
        send(c, { type: "peer-left", slot: i });
      });
    } else {
      room.controllers[slot] = undefined;
      room.players[slot]!.connected = false;
      if (room.modeSelectorSlot === slot)
        room.modeSelectorSlot = room.players.find((p) => p.connected)?.slot;
      room.players[slot]!.disconnected = true;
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
    const occupied = (r: Room) =>
      r.players.filter((p) => p.connected || r.reservations[p.slot]);
    const others = occupied(room)
      .filter((p) => p.slot !== slot)
      .concat(room.opponent ? occupied(room.opponent) : []);
    const names = others.map((p) => p.profile.name);
    const used = new Set(others.map((p) => p.profile.character));
    const character = used.has(profile.character)
      ? room.players[slot]!.connected &&
        !used.has(room.players[slot]!.profile.character)
        ? room.players[slot]!.profile.character
        : CHARACTER_DESIGNS.find((c) => !used.has(c.id))!.id
      : profile.character;
    let name =
      profile.name === GENERIC_NAME
        ? seatName(room.parent ? 2 : slot + 1)
        : profile.name;
    for (let n = 2; names.includes(name); n++)
      name = `${profile.name.slice(0, 19)} (${n})`;
    return { ...profile, name, character };
  }

  function join(
    ws: RoomSocket,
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
    const returning =
      room && token && room.reservations.some((r) => r?.token === token);
    if (!room) return send(ws, { type: "error", reason: missing(code) });
    if (!returning && !liveRoom(room))
      return send(ws, { type: "error", reason: "room-not-found" });
    if (personalPairing(room) && !pairing && !returning)
      return send(ws, { type: "error", reason: "pairing-required" });
    const limit = personalPairing(room) ? 1 : MAX_CONTROLLERS;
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
    if (
      isSolo(room.game) &&
      room.game.phase !== "lobby" &&
      reserved !== room.game.soloSlot
    )
      return send(ws, { type: "error", reason: "room-full" });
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
    if (reserved < 0)
      room.players[slot]!.profile = uniqueProfile(
        room,
        slot,
        profile ?? defaultProfile(slot),
      );
    room.players[slot]!.disconnected = false;
    room.controllers[slot] = ws;
    room.players[slot]!.connected = true;
    room.modeSelectorSlot ??= slot;
    if (
      isSolo(room.game) &&
      room.game.phase === "lobby" &&
      room.players.every((p) => p.connected)
    )
      setMode(room.game, "local2");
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

  function handle(ws: RoomSocket, msg: ClientMessage) {
    const seat = seats.get(ws);
    switch (msg.type) {
      case "watch-rooms":
        watchers.add(ws);
        directory();
        return;
      case "lookup-room": {
        const code = msg.code.trim().toUpperCase();
        const target = isPairCode(code) ? findPairCode(code) : rooms.get(code);
        if (!target) return send(ws, { type: "error", reason: missing(code) });
        if (!liveRoom(target))
          return send(ws, { type: "error", reason: "room-not-found" });
        if (personalPairing(target) && !isPairCode(code))
          return send(ws, { type: "error", reason: "pairing-required" });
        return send(ws, {
          type: "room-preview",
          code,
          name: (target.parent ?? target).settings?.name ?? "Motion Arcade",
        });
      }
      case "pair-controller": {
        const code = msg.code.trim().toUpperCase();
        const target = findPairCode(code);
        if (!target) return send(ws, { type: "error", reason: missing(code) });
        return join(ws, target.code, 0, msg.token, msg.profile, true);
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
          seat.room.players[seat.slot]!.disconnected = false;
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
        if (room.host.readyState === OPEN && room.host !== ws)
          return send(ws, { type: "error", reason: "session-in-use" });
        leave(ws);
        seats.delete(room.host);
        room.host = ws;
        room.expiresAt = undefined;
        seats.set(ws, { room, slot: "host" });
        send(ws, {
          type: "room-created",
          code: room.code,
          roomName: (room.parent ?? room).settings?.name,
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
        const code = newCode();
        const design =
          CHARACTER_DESIGNS[code.charCodeAt(0) % CHARACTER_DESIGNS.length]!;
        const room: Room = {
          code,
          createdAt: Date.now(),
          settings: msg.settings && {
            ...msg.settings,
            name: msg.settings.name || `Sân ${design.name} · ${code}`,
          },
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

        rooms.set(room.code, room);
        seats.set(ws, { room, slot: "host" });
        send(ws, {
          type: "room-created",
          code: room.code,
          roomName: (room.parent ?? room).settings?.name,
          ...(room.pairCode ? { pairCode: room.pairCode } : {}),
        });
        if (room.settings?.mode === "local2")
          newGame(
            [room],
            room.settings.play === "ai" ? "ai" : "local2",
            room.settings.play === "ai" ? "normal" : undefined,
          );
        if (room.settings?.mode === "online") room.accepting = true;
        return broadcast(room);
      }
      case "join-room":
        return join(ws, msg.code, msg.slot, msg.token, msg.profile);
      case "controller-status": {
        if (!seat || seat.slot === "host") break;
        const p = seat.room.players[seat.slot]!;
        p.profile = uniqueProfile(seat.room, seat.slot, msg.profile);
        if (
          msg.status.characterChosen &&
          p.profile.character !== msg.profile.character
        ) {
          p.status = { ...idleController(), characterChosen: false };
          send(ws, { type: "error", reason: "character-taken" });
        } else {
          p.status = msg.status;
          if (msg.modeId !== undefined && msg.modeId !== seat.room.game?.modeId)
            p.status.ready = false;
        }
        refreshGame(seat.room);
        return;
      }
      case "select-mode": {
        if (seat && waitingOwner(seat.room) && msg.kind !== "local2") {
          const room = seat.room;
          if (seat.slot !== "host" || room.opponent) break;
          if (room.game && (!isSolo(room.game) || room.game.phase !== "lobby"))
            break;
          if (!soloAvailable(room.players))
            return send(ws, { type: "error", reason: "solo-unavailable" });
          const level = msg.kind === "ai" ? (msg.level ?? "normal") : undefined;
          if (room.game) setMode(room.game, msg.kind, level);
          else newGame([room], msg.kind, level);
          room.accepting = true;
          refreshGame(room);
          return;
        }
        if (
          !seat ||
          seat.room.settings?.mode !== "local2" ||
          seat.room.game?.phase !== "lobby"
        )
          break;
        if (seat.slot !== "host" && seat.slot !== modeSelector(seat.room))
          break;
        if (msg.kind !== "local2" && !soloAvailable(seat.room.players))
          return send(ws, { type: "error", reason: "solo-unavailable" });
        setMode(
          seat.room.game,
          msg.kind,
          msg.kind === "ai" ? (msg.level ?? "normal") : undefined,
        );
        refreshGame(seat.room);
        return;
      }
      case "set-visibility": {
        if (seat?.slot !== "host" || !waitingOwner(seat.room)) break;
        seat.room.settings!.visibility = msg.visibility;
        broadcast(seat.room);
        return;
      }
      case "pause-game": {
        const g = seat?.room.game;
        if (!seat || !g || g.phase !== "playing") return;
        if (
          seat.slot !== "host" &&
          !requiredPlayers(g, seat.room).includes(seat.room.players[seat.slot]!)
        )
          return;
        g.manualPause = true;
        g.freezePending = true;
        g.phase = "paused";
        g.revision++;
        g.waitUntil = 0;
        g.rooms.forEach(broadcast);
        return;
      }
      case "resume-game": {
        const g = seat?.room.game;
        if (!seat || !g?.manualPause) return;
        g.manualPause = false;
        g.resumeAfterFreeze = true;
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
        if (waitingOwner(seat.room) && isSolo(seat.room.game)) {
          const room = seat.room;
          endGame(room);
          if (room.opponent) newGame([room, room.opponent], "online");
          else {
            room.accepting = true;
            broadcast(room);
          }
          return;
        }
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
        const wanted = msg.code.trim().toUpperCase();
        const theirs = rooms.get(wanted);
        if (!theirs && missing(wanted) === "room-ended")
          return send(ws, { type: "error", reason: "room-ended" });
        if (!theirs || theirs === mine || theirs.host.readyState !== OPEN)
          return send(ws, { type: "error", reason: "match-not-found" });
        if (theirs.opponent)
          return send(ws, { type: "error", reason: "match-full" });
        if (theirs.token && !theirs.accepting)
          return send(ws, { type: "error", reason: "match-not-found" });
        if (mine.game || (theirs.game && !isSolo(theirs.game)))
          return send(ws, { type: "error", reason: "match-full" });
        if (isSolo(theirs.game) && theirs.game.phase === "lobby") {
          // Nobody has started playing the computer yet: the friend comes first.
          endGame(theirs);
          theirs.accepting = true;
        }
        unlink(mine);
        if (theirs.settings) {
          mine.parent = theirs;
          mine.pairCode = randomUUID()
            .replaceAll("-", "")
            .slice(0, PAIR_CODE_LENGTH)
            .toUpperCase();
          send(ws, {
            type: "room-created",
            code: mine.code,
            pairCode: mine.pairCode,
            roomName: theirs.settings.name,
          });
        }
        mine.opponent = theirs;
        theirs.opponent = mine;
        if (mine.players[0]!.connected)
          mine.players[0]!.profile = uniqueProfile(
            mine,
            0,
            mine.players[0]!.profile,
          );
        send(ws, { type: "match-joined", code: theirs.code });
        send(theirs.host, { type: "opponent-joined" });
        if (mine.token && theirs.token && !theirs.game)
          newGame([theirs, mine], "online");
        else {
          broadcast(theirs);
          broadcast(mine);
        }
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

  let expiry: ReturnType<typeof setTimeout> | undefined;
  function scheduleExpiry() {
    if (
      expiry !== undefined ||
      ![...rooms.values()].some((room) => room.expiresAt !== undefined)
    )
      return;
    expiry = setTimeout(() => {
      expiry = undefined;
      expireRooms();
      scheduleExpiry();
    }, 1000);
    expiry.unref?.();
  }

  function expireRooms() {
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
        forget(room);
        room.controllers.forEach((c, slot) => {
          if (c) {
            seats.delete(c);
            send(c, { type: "peer-left", slot });
          }
        });
      }
    });
  }

  return {
    receive(ws: RoomSocket, raw: string) {
      const msg = parse(raw);
      if (msg) handle(ws, msg);
      else send(ws, { type: "error", reason: "bad-message" });
    },
    disconnect(ws: RoomSocket) {
      watchers.delete(ws);
      leave(ws);
    },
    dispose() {
      clearTimeout(expiry);
      rooms.forEach((room) => clearTimeout(room.game?.timer));
    },
  };
}
