import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { WebSocket } from "ws";
import { attachRooms } from "./rooms";
import { defaultProfile, type LobbyState } from "../shared/multiplayer";
import type { ClientMessage, ServerMessage } from "../shared/protocol";
import type { RoomSettings } from "../shared/directory";

let server: ReturnType<typeof createServer>, url: string;
const sockets: WebSocket[] = [];
beforeEach(async () => {
  server = createServer();
  attachRooms(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `ws://localhost:${(server.address() as AddressInfo).port}/ws`;
});
afterEach(async () => {
  sockets.splice(0).forEach((s) => s.terminate());
  await new Promise<void>((r) => server.close(() => r()));
});

let tokens = 0;
const token = (name: string) => `${name}-${++tokens}-secret-123456`;

async function client() {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const inbox: ServerMessage[] = [];
  ws.on("message", (raw) => inbox.push(JSON.parse(String(raw))));
  await new Promise((r) => ws.once("open", r));
  return {
    send: (m: ClientMessage) => ws.send(JSON.stringify(m)),
    close: () => ws.close(),
    async next<T extends ServerMessage["type"]>(type: T) {
      for (let i = 0; i < 500; i++) {
        const n = inbox.findIndex((m) => m.type === type);
        if (n >= 0)
          return inbox.splice(n, 1)[0] as Extract<ServerMessage, { type: T }>;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw Error(`No ${type}`);
    },
    /** Waits for a lobby state that passes the check. */
    async state(check: (s: LobbyState) => boolean) {
      for (let i = 0; i < 40; i++) {
        const m = await this.next("lobby-state");
        if (check(m.state)) return m.state;
      }
      throw Error("No matching lobby state");
    },
    /** Waits for a directory listing that passes the check. */
    async listing(check: (codes: string[]) => boolean) {
      for (let i = 0; i < 40; i++) {
        const m = await this.next("room-directory");
        const codes = m.rooms.map((r) => r.code);
        if (check(codes)) return codes;
      }
      throw Error("No matching listing");
    },
  };
}
type Client = Awaited<ReturnType<typeof client>>;

async function create(settings: Partial<RoomSettings>) {
  const host = await client();
  host.send({
    type: "create-room",
    token: token("host"),
    settings: { name: "", visibility: "private", mode: "local2", ...settings },
  });
  const created = await host.next("room-created");
  return { host, code: created.code, pairCode: created.pairCode };
}

async function phone(code: string, pair = false, name = "") {
  const p = await client();
  p.send(
    pair
      ? {
          type: "pair-controller",
          code,
          token: token("phone"),
          profile: { ...defaultProfile(0), name },
        }
      : {
          type: "join-room",
          code,
          token: token("phone"),
          profile: { ...defaultProfile(0), name },
        },
  );
  const joined = await p.next("room-joined");
  return { ...p, joined };
}

function ready(p: Client) {
  p.send({
    type: "controller-status",
    profile: defaultProfile(0),
    status: {
      characterChosen: true,
      input: "buttons",
      calibrated: false,
      tested: true,
      ready: true,
    },
  });
}

test("side-by-side rooms are never listed; an online room is listed only while its owner lets strangers in", async () => {
  const watcher = await client();
  watcher.send({ type: "watch-rooms" });
  await watcher.next("room-directory");
  const together = await create({ visibility: "public", mode: "local2" });
  const online = await create({ mode: "online" });
  await watcher.listing((codes) => codes.length === 0);
  online.host.send({ type: "set-visibility", visibility: "public" });
  expect(
    await watcher.listing((codes) => codes.includes(online.code)),
  ).not.toContain(together.code);
  expect(
    await online.host.state((s) => s.visibility === "public"),
  ).toMatchObject({ visibility: "public" });
  online.host.send({ type: "set-visibility", visibility: "private" });
  await watcher.listing((codes) => !codes.includes(online.code));
});

test("a computer-game room is ready for the computer opponent before any phone arrives", async () => {
  const { host, code } = await create({ play: "ai" });
  const state = await host.state((s) => !!s.game);
  expect(state.game).toMatchObject({ kind: "ai", level: "normal" });
  const p = await phone(code);
  ready(p);
  await host.state((s) => s.game?.phase === "countdown");
});

test("a closed room's code says it has closed; an unknown code says it was not found", async () => {
  const { host, code } = await create({});
  host.send({ type: "leave-room" });
  await host.next("room-closed");
  const p = await client();
  p.send({ type: "join-room", code, token: token("late") });
  expect(await p.next("error")).toMatchObject({ reason: "room-ended" });
  p.send({ type: "lookup-room", code });
  expect(await p.next("error")).toMatchObject({ reason: "room-ended" });
  const other = code === "ZZZZ" ? "YYYY" : "ZZZZ";
  p.send({ type: "join-room", code: other, token: token("late") });
  expect(await p.next("error")).toMatchObject({ reason: "room-not-found" });
  const friend = await client();
  friend.send({ type: "create-room", token: token("friend") });
  await friend.next("room-created");
  friend.send({ type: "join-match", code });
  expect(await friend.next("error")).toMatchObject({ reason: "room-ended" });
});

test("phones that give no name are numbered by seat, and the invited screen's player is number 2", async () => {
  const { code } = await create({});
  expect((await phone(code)).joined.profile?.name).toBe("Người chơi 1");
  expect((await phone(code)).joined.profile?.name).toBe("Người chơi 2");

  const owner = await create({ mode: "online" });
  expect((await phone(owner.pairCode!, true)).joined.profile?.name).toBe(
    "Người chơi 1",
  );
  const guest = await client();
  guest.send({ type: "create-room", token: token("guest") });
  await guest.next("room-created");
  guest.send({ type: "join-match", code: owner.code });
  const pairing = await guest.next("room-created");
  expect((await phone(pairing.pairCode!, true)).joined.profile?.name).toBe(
    "Người chơi 2",
  );
});

async function friendJoins(ownerCode: string) {
  const guest = await client();
  guest.send({ type: "create-room", token: token("guest") });
  await guest.next("room-created");
  guest.send({ type: "join-match", code: ownerCode });
  const pairing = await guest.next("room-created");
  await guest.next("match-joined");
  return { guest, pairCode: pairing.pairCode! };
}

test("an online owner plays the computer while waiting; a friend who arrives mid-match plays once it ends", async () => {
  const owner = await create({ mode: "online" });
  const own = await phone(owner.pairCode!, true);
  owner.host.send({ type: "select-mode", kind: "ai", level: "normal" });
  await owner.host.state((s) => s.game?.kind === "ai");
  ready(own);
  await owner.host.state((s) => s.game?.phase === "playing");

  const { guest } = await friendJoins(owner.code);
  expect(
    await guest.state((s) => s.opponentScreen === "connected"),
  ).toMatchObject({ guest: true, opponentBusy: true });
  const during = await owner.host.state(
    (s) => s.opponentScreen === "connected",
  );
  expect(during.game).toMatchObject({ kind: "ai", phase: "playing" });

  owner.host.send({ type: "end-game" });
  expect(
    (await owner.host.state((s) => s.game?.kind === "online")).game?.phase,
  ).toBe("lobby");
  expect(await guest.state((s) => s.game?.kind === "online")).toMatchObject({
    opponentBusy: false,
  });
});

test("a friend who arrives before the computer game starts takes its place at once", async () => {
  const owner = await create({ mode: "online" });
  await phone(owner.pairCode!, true);
  owner.host.send({ type: "select-mode", kind: "ai", level: "normal" });
  await owner.host.state((s) => s.game?.kind === "ai");
  await friendJoins(owner.code);
  await owner.host.state((s) => s.game?.kind === "online");
});

test("an online owner who stops the computer game goes back to waiting for a friend", async () => {
  const watcher = await client();
  watcher.send({ type: "watch-rooms" });
  const owner = await create({ mode: "online", visibility: "public" });
  await phone(owner.pairCode!, true);
  owner.host.send({ type: "select-mode", kind: "ai", level: "normal" });
  await owner.host.state((s) => s.game?.kind === "ai");
  owner.host.send({ type: "end-game" });
  await owner.host.state((s) => !s.game && s.accepting);
  await friendJoins(owner.code);
  await owner.host.state((s) => s.game?.kind === "online");
});
