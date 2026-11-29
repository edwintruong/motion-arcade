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
