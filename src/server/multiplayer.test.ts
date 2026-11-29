import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { attachRooms } from "./rooms";
import { defaultProfile } from "../shared/multiplayer";
import type { ClientMessage, ServerMessage } from "../shared/protocol";
let server: ReturnType<typeof createServer>, url: string;
const sockets: WebSocket[] = [];
beforeEach(async () => {
  server = createServer();
  attachRooms(server);
  await new Promise<void>((r) => server.listen(0, r));
  url = `ws://localhost:${(server.address() as AddressInfo).port}/ws`;
});
afterEach(async () => {
  vi.restoreAllMocks();
  sockets.splice(0).forEach((s) => s.terminate());
  await new Promise<void>((r) => server.close(() => r()));
});
async function client() {
  const ws = new WebSocket(url);
  sockets.push(ws);
  const inbox: ServerMessage[] = [];
  ws.on("message", (raw) => inbox.push(JSON.parse(String(raw))));
  await new Promise((r) => ws.once("open", r));
  return {
    send: (m: ClientMessage) => ws.send(JSON.stringify(m)),
    close: () => ws.close(),
    async next(type: ServerMessage["type"]) {
      for (let i = 0; i < 200; i++) {
        const n = inbox.findIndex((m) => m.type === type);
        if (n >= 0) return inbox.splice(n, 1)[0]!;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw Error(`No ${type}`);
    },
  };
}
async function room() {
  const host = await client();
  host.send({ type: "create-room", token: "host-secret-123456789" });
  const reply = await host.next("room-created");
  if (reply.type !== "room-created") throw Error();
  return { host, code: reply.code };
}
test("a reserved phone seat cannot be stolen during reconnect", async () => {
  const { host, code } = await room();
  const phone = await client();
  phone.send({
    type: "join-room",
    code,
    slot: 0,
    token: "phone-secret-123456789",
  });
  await phone.next("room-joined");
  phone.close();
  await host.next("peer-left");
  const stranger = await client();
  stranger.send({
    type: "join-room",
    code,
    slot: 0,
    token: "another-secret-123456",
  });
  expect(await stranger.next("error")).toEqual({
    type: "error",
    reason: "seat-taken",
  });
  const back = await client();
  back.send({
    type: "join-room",
    code,
    slot: 0,
    token: "phone-secret-123456789",
  });
  expect(await back.next("room-joined")).toMatchObject({ slot: 0, code });
});
async function stateWith(
  host: Awaited<ReturnType<typeof client>>,
  phase: string,
) {
  for (let i = 0; i < 30; i++) {
    const m = await host.next("lobby-state");
    if (m.type === "lobby-state" && m.state.game?.phase === phase)
      return m.state;
  }
  throw Error(`No phase ${phase}`);
}
test("both tested controllers must confirm ready, losing one cancels countdown", async () => {
  const { host, code } = await room();
  const phones = [];
  for (let slot = 0; slot < 2; slot++) {
    const p = await client();
    p.send({
      type: "join-room",
      code,
      slot,
      token: `phone-${slot}-secret-123456`,
    });
    await p.next("room-joined");
    phones.push(p);
  }
  host.send({ type: "prepare-game", kind: "local2" });
  expect((await stateWith(host, "lobby")).game?.phase).toBe("lobby");
  phones[0]!.send({
    type: "controller-status",
    profile: defaultProfile(0),
    status: { input: "buttons", calibrated: false, tested: true, ready: true },
  });
  phones[1]!.send({
    type: "controller-status",
    profile: defaultProfile(1),
    status: { input: "sensors", calibrated: false, tested: true, ready: true },
  });
  const rejected = await stateWith(host, "lobby");
  expect(rejected.game?.phase).toBe("lobby");
  phones[1]!.send({
    type: "controller-status",
    profile: defaultProfile(1),
    status: { input: "buttons", calibrated: false, tested: true, ready: true },
  });
  expect(
    (await stateWith(host, "countdown")).game?.countdownMs,
  ).toBeGreaterThan(0);
  phones[1]!.close();
  expect((await stateWith(host, "paused")).game?.waitMs).toBeGreaterThan(0);
});
test("host reload retains its room and phones; a live duplicate cannot take over", async () => {
  const { host, code } = await room();
  const phone = await client();
  phone.send({
    type: "join-room",
    code,
    slot: 0,
    token: "phone-secret-123456789",
  });
  await phone.next("room-joined");
  const duplicate = await client();
  duplicate.send({ type: "resume-room", code, token: "host-secret-123456789" });
  expect(await duplicate.next("error")).toEqual({
    type: "error",
    reason: "session-in-use",
  });
  host.close();
  await phone.next("host-away");
  const wrong = await client();
  wrong.send({ type: "resume-room", code, token: "wrong-secret-123456789" });
  expect(await wrong.next("error")).toEqual({
    type: "error",
    reason: "session-expired",
  });
  const back = await client();
  back.send({ type: "resume-room", code, token: "host-secret-123456789" });
  expect(await back.next("room-created")).toMatchObject({ code });
  const state = await back.next("lobby-state");
  expect(
    state.type === "lobby-state" && state.state.players[0]?.connected,
  ).toBe(true);
});
test("two computers share countdown, pause and the same recovery checkpoint", async () => {
  const a = await room(),
    b = await room();
  const phones = [];
  for (const r of [a, b]) {
    const p = await client();
    p.send({
      type: "join-room",
      code: r.code,
      slot: 0,
      token: `phone-${r.code}-123456789`,
    });
    await p.next("room-joined");
    p.send({
      type: "controller-status",
      profile: defaultProfile(0),
      status: {
        input: "buttons",
        tested: true,
        calibrated: false,
        ready: true,
      },
    });
    phones.push(p);
  }
  a.host.send({ type: "prepare-game", kind: "online" });
  await a.host.next("lobby-state");
  b.host.send({ type: "join-match", code: a.code });
  await b.host.next("match-joined");
  const ga = await stateWith(a.host, "countdown"),
    gb = await stateWith(b.host, "countdown");
  expect(ga.game?.id).toBe(gb.game?.id);
  expect(gb.game?.side).toBe(1);
  await new Promise((r) => setTimeout(r, 3100));
  await stateWith(a.host, "playing");
  await stateWith(b.host, "playing");
  a.host.send({
    type: "checkpoint",
    gameId: ga.game!.id,
    snapshot: { marker: "saved rally" },
  });
  // A relayed acknowledgement establishes the checkpoint arrived before disconnect.
  a.host.send({ type: "to-opponent", data: { ack: true } });
  await b.host.next("from-opponent");
  phones[1]!.close();
  const pausedA = await stateWith(a.host, "paused"),
    pausedB = await stateWith(b.host, "paused");
  expect(pausedA.game?.needsCheckpoint).toBe(true);
  expect(pausedB.game?.snapshot).toBeUndefined();
  // A pre-pause periodic packet arrives late, ahead of the actual freeze reply.
  a.host.send({
    type: "checkpoint",
    gameId: ga.game!.id,
    snapshot: { marker: "stale periodic packet" },
  });
  const frozenReply = {
    type: "checkpoint" as const,
    gameId: ga.game!.id,
    snapshot: { marker: "live frozen rally" },
    pauseRevision: pausedA.game!.revision,
  };
  a.host.send(frozenReply);
  const frozenA = await stateWith(a.host, "paused"),
    frozenB = await stateWith(b.host, "paused");
  expect(frozenA.game?.snapshot).toEqual({ marker: "live frozen rally" });
  expect(frozenB.game?.snapshot).toEqual(frozenA.game?.snapshot);
});

test("choosing more waiting time extends the missing computer session too", async () => {
  const a = await room(),
    b = await room();
  for (const r of [a, b]) {
    const p = await client();
    p.send({
      type: "join-room",
      code: r.code,
      slot: 0,
      token: `phone-${r.code}-123456789`,
    });
    await p.next("room-joined");
    p.send({
      type: "controller-status",
      profile: defaultProfile(0),
      status: {
        input: "buttons",
        tested: true,
        calibrated: false,
        ready: true,
      },
    });
  }
  a.host.send({ type: "prepare-game", kind: "online" });
  await a.host.next("lobby-state");
  b.host.send({ type: "join-match", code: a.code });
  await stateWith(a.host, "countdown");
  b.host.close();
  await stateWith(a.host, "paused");
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now + 59_000);
  a.host.send({ type: "continue-wait" });
  await a.host.next("lobby-state");
  vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
  const back = await client();
  back.send({
    type: "resume-room",
    code: b.code,
    token: "host-secret-123456789",
  });
  expect(await back.next("room-created")).toMatchObject({ code: b.code });
});

test("guest names are disambiguated and token resumes the automatically assigned seat", async () => {
  const { host, code } = await room();
  const first = await client(),
    second = await client();
  first.send({
    type: "join-room",
    code,
    token: "guest-first-123456",
    profile: { ...defaultProfile(0), name: "An" },
  });
  expect(await first.next("room-joined")).toMatchObject({
    slot: 0,
    profile: { name: "An" },
  });
  second.send({
    type: "join-room",
    code,
    token: "guest-second-123456",
    profile: { ...defaultProfile(0), name: "An" },
  });
  expect(await second.next("room-joined")).toMatchObject({
    slot: 1,
    profile: { name: "An (2)" },
  });
  second.close();
  await host.next("peer-left");
  const back = await client();
  back.send({ type: "join-room", code, token: "guest-second-123456" });
  expect(await back.next("room-joined")).toMatchObject({
    slot: 1,
    profile: { name: "An (2)" },
  });
});

test("public directory hides private rooms and personal pairing binds the correct computer", async () => {
  const watcher = await client();
  watcher.send({ type: "watch-rooms" });
  expect(await watcher.next("room-directory")).toMatchObject({ rooms: [] });
  const owner = await client();
  owner.send({
    type: "create-room",
    token: "owner-public-123456",
    settings: { name: "Vườn An", visibility: "public", mode: "online" },
    profile: { ...defaultProfile(0), name: "An" },
  });
  const created = await owner.next("room-created");
  if (created.type !== "room-created") throw Error();
  expect(await watcher.next("room-directory")).toMatchObject({
    rooms: [{ name: "Vườn An", owner: "An", occupancy: 1 }],
  });
  const phone = await client();
  phone.send({
    type: "join-room",
    code: created.code,
    token: "phone-public-123456",
  });
  expect(await phone.next("error")).toMatchObject({
    reason: "pairing-required",
  });
  phone.send({
    type: "pair-controller",
    code: created.pairCode!,
    token: "phone-public-123456",
  });
  expect(await phone.next("room-joined")).toMatchObject({
    profile: { name: "An" },
  });
  const privateHost = await client();
  privateHost.send({
    type: "create-room",
    token: "owner-private-123456",
    settings: { name: "Bí mật", visibility: "private", mode: "local2" },
    profile: defaultProfile(0),
  });
  await privateHost.next("room-created");
  watcher.send({ type: "watch-rooms" });
  let directory = await watcher.next("room-directory");
  expect(
    directory.type === "room-directory" &&
      directory.rooms.every((r) => r.name !== "Bí mật"),
  ).toBe(true);
});

test("named room rematch keeps both phones and owner expiry closes every participant", async () => {
  const host = await client();
  host.send({
    type: "create-room",
    token: "owner-lifecycle-123456",
    settings: { name: "Chơi lại", mode: "local2", visibility: "public" },
    profile: defaultProfile(0),
  });
  const created = await host.next("room-created");
  if (created.type !== "room-created") throw Error();
  const phones = [await client(), await client()];
  for (const [i, phone] of phones.entries()) {
    phone.send({
      type: "join-room",
      code: created.code,
      token: `phone-lifecycle-${i}-123456`,
    });
    await phone.next("room-joined");
  }
  host.send({ type: "end-game" });
  const state = await stateWith(host, "lobby");
  expect(state.game?.kind).toBe("local2");
  // The room owner is the computer, not either of the two phones.
  host.close();
  await phones[0]!.next("host-away");
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
  expect(await phones[0]!.next("room-closed")).toMatchObject({
    reason: "owner-timeout",
  });
  expect(await phones[1]!.next("room-closed")).toMatchObject({
    reason: "owner-timeout",
  });
});

test("two computers keep separate controllers and owner timeout cannot be extended by the opponent", async () => {
  const owner = await client(),
    guest = await client();
  owner.send({
    type: "create-room",
    token: "owner-two-screen-1234",
    settings: { name: "Hai màn hình", mode: "online", visibility: "public" },
    profile: { ...defaultProfile(0), name: "An" },
  });
  const a = await owner.next("room-created");
  guest.send({
    type: "create-room",
    token: "guest-two-screen-1234",
    profile: { ...defaultProfile(1), name: "Bình" },
  });
  const b = await guest.next("room-created");
  if (a.type !== "room-created" || b.type !== "room-created") throw Error();
  guest.send({ type: "join-match", code: a.code });
  const pairing = await guest.next("room-created");
  if (pairing.type !== "room-created") throw Error();
  const pa = await client(),
    pb = await client();
  pa.send({
    type: "pair-controller",
    code: a.pairCode!,
    token: "phone-owner-two-1234",
  });
  pb.send({
    type: "pair-controller",
    code: pairing.pairCode!,
    token: "phone-guest-two-1234",
  });
  expect(await pa.next("room-joined")).toMatchObject({
    code: a.code,
    profile: { name: "An" },
  });
  expect(await pb.next("room-joined")).toMatchObject({
    code: b.code,
    profile: { name: "Bình" },
  });
  pb.send({ type: "to-host", data: "only Bình's computer" });
  expect(await guest.next("from-controller")).toMatchObject({
    data: "only Bình's computer",
  });
  owner.close();
  await pa.next("host-away");
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now + 61_000);
  guest.send({ type: "continue-wait" });
  expect(await guest.next("room-closed")).toMatchObject({
    reason: "owner-timeout",
  });
  expect(await pb.next("room-closed")).toMatchObject({
    reason: "owner-timeout",
  });
});

test("a guest token must explicitly leave before entering another room", async () => {
  const a = await room(),
    b = await room();
  const first = await client(),
    duplicate = await client();
  first.send({
    type: "join-room",
    code: a.code,
    token: "one-membership-123456",
  });
  await first.next("room-joined");
  duplicate.send({
    type: "join-room",
    code: b.code,
    token: "one-membership-123456",
  });
  expect(await duplicate.next("error")).toMatchObject({
    reason: "already-in-room",
  });
  first.send({ type: "leave-room" });
  await first.next("room-closed");
  duplicate.send({
    type: "join-room",
    code: b.code,
    token: "one-membership-123456",
  });
  expect(await duplicate.next("room-joined")).toMatchObject({ code: b.code });
});

test("a live token cannot claim a second seat in the same room", async () => {
  const { code } = await room();
  const original = await client(),
    duplicate = await client();
  original.send({ type: "join-room", code, token: "same-guest-live-123456" });
  await original.next("room-joined");
  duplicate.send({ type: "join-room", code, token: "same-guest-live-123456" });
  expect(await duplicate.next("error")).toMatchObject({
    reason: "session-in-use",
  });
});

test("a disconnected second computer expires and frees its place for a replacement", async () => {
  const owner = await client(),
    guest = await client();
  owner.send({
    type: "create-room",
    token: "expiry-owner-123456",
    settings: { name: "Vườn", mode: "online", visibility: "public" },
    profile: defaultProfile(0),
  });
  const a = await owner.next("room-created");
  if (a.type !== "room-created") throw Error();
  guest.send({
    type: "create-room",
    token: "expiry-guest-123456",
    profile: defaultProfile(1),
  });
  await guest.next("room-created");
  guest.send({ type: "join-match", code: a.code });
  const b = await guest.next("room-created");
  if (b.type !== "room-created") throw Error();
  const phone = await client();
  phone.send({
    type: "pair-controller",
    code: b.pairCode!,
    token: "expiry-phone-123456",
  });
  await phone.next("room-joined");
  guest.close();
  await phone.next("host-away");
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
  expect(await phone.next("room-closed")).toMatchObject({ reason: "left" });
  const next = await client();
  next.send({ type: "create-room", token: "replacement-host-123456" });
  await next.next("room-created");
  next.send({ type: "join-match", code: a.code });
  expect(await next.next("match-joined")).toMatchObject({ code: a.code });
});

test("named rooms remain isolated when one owner closes", async () => {
  const a = await client(),
    b = await client();
  for (const [host, token] of [
    [a, "isolated-owner-a-1234"],
    [b, "isolated-owner-b-1234"],
  ] as const)
    host.send({
      type: "create-room",
      token,
      settings: { name: "Vườn", mode: "local2", visibility: "public" },
      profile: defaultProfile(0),
    });
  const ca = await a.next("room-created"),
    cb = await b.next("room-created");
  if (ca.type !== "room-created" || cb.type !== "room-created") throw Error();
  const pa = await client(),
    pb = await client();
  pa.send({ type: "join-room", code: ca.code, token: "isolated-phone-a-1234" });
  pb.send({ type: "join-room", code: cb.code, token: "isolated-phone-b-1234" });
  await pa.next("room-joined");
  await pb.next("room-joined");
  a.send({ type: "close-room" });
  await pa.next("room-closed");
  pb.send({ type: "to-host", data: { shot: "still-playing" } });
  expect(await b.next("from-controller")).toMatchObject({
    data: { shot: "still-playing" },
  });
  pb.send({
    type: "controller-status",
    profile: defaultProfile(0),
    status: { input: "buttons", calibrated: false, tested: true, ready: true },
  });
  let state = await stateWith(b, "lobby");
  while (!state.players[0]?.status.ready) state = await stateWith(b, "lobby");
  expect(state.players[0]?.connected).toBe(true);
});

test("leaving an online controller preserves the computer's player identity for re-pairing", async () => {
  const host = await client();
  host.send({
    type: "create-room",
    token: "identity-owner-12345",
    settings: { name: "Vườn", mode: "online", visibility: "private" },
    profile: { ...defaultProfile(0), name: "An", character: "aiko" },
  });
  const room = await host.next("room-created");
  if (room.type !== "room-created") throw Error();
  const phone = await client();
  phone.send({
    type: "pair-controller",
    code: room.pairCode!,
    token: "identity-phone-12345",
  });
  await phone.next("room-joined");
  phone.send({ type: "leave-room" });
  await phone.next("room-closed");
  const replacement = await client();
  replacement.send({
    type: "pair-controller",
    code: room.pairCode!,
    token: "identity-phone-new-123",
  });
  expect(await replacement.next("room-joined")).toMatchObject({
    profile: { name: "An", character: "aiko" },
  });
});
