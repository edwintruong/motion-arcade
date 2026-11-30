import { expect, test } from "vitest";
import {
  defaultProfile,
  idleController,
  type LobbyPlayer,
  type LobbyState,
} from "../shared/multiplayer";
import { phoneHint, roomSteps } from "./room-steps";

function player(
  slot: number,
  step: "away" | "joined" | "ready" = "joined",
  name = `Người chơi ${slot + 1}`,
): LobbyPlayer {
  return {
    slot,
    connected: step !== "away",
    profile: { ...defaultProfile(slot), name },
    status: { ...idleController(), ready: step === "ready" },
  };
}
const lobby = (state: Partial<LobbyState>): LobbyState => ({
  players: [player(0, "away"), player(1, "away")],
  accepting: false,
  ...state,
});
const marks = (state: LobbyState) =>
  roomSteps(state)
    .map((s) => (s.done ? "✓" : s.current ? "●" : "○"))
    .join("");

test("an online owner starts on scanning their own phone", () => {
  const steps = roomSteps(lobby({ opponentScreen: "waiting" }));
  expect(steps.map((s) => s.text)).toEqual([
    "Quét QR bằng điện thoại của bạn",
    "Gửi link cho bạn",
    "Bạn mở link trên máy tính, rồi quét QR của họ",
    "Cả hai vung thử → bắt đầu",
  ]);
  expect(marks(lobby({ opponentScreen: "waiting" }))).toBe("●○○○");
});

test("an online owner moves to inviting once their phone is in", () => {
  const state = lobby({
    opponentScreen: "waiting",
    players: [player(0), player(1, "away")],
  });
  expect(marks(state)).toBe("✓●○○");
  expect(roomSteps(state)[1]!.action).toBe("copy-invite");
});

test("an online owner waits on the friend's phone", () => {
  const state = lobby({
    opponentScreen: "connected",
    players: [player(0, "ready"), player(1, "away")],
  });
  expect(marks(state)).toBe("✓✓●○");
  expect(phoneHint(state, 0)).toBe(
    "Chờ bạn của bạn quét QR trên máy tính của họ.",
  );
});

test("an online owner's steps all tick once both players are ready", () => {
  const state = lobby({
    opponentScreen: "connected",
    players: [player(0, "ready"), player(1, "away")],
    opponent: player(0, "ready", "Bình"),
  });
  expect(marks(state)).toBe("✓✓✓✓");
});

test("an online owner's step unticks when their phone drops", () => {
  const state = lobby({
    opponentScreen: "connected",
    players: [player(0, "away"), player(1, "away")],
    opponent: player(0, "joined", "Bình"),
  });
  expect(marks(state)).toBe("●✓✓○");
});

test("a guest screen waits on the owner by name", () => {
  const state = lobby({
    guest: true,
    opponentScreen: "connected",
    players: [player(0, "ready"), player(1, "away")],
    opponent: player(0, "joined", "An"),
  });
  expect(roomSteps(state).map((s) => s.text)).toEqual([
    "Quét QR bằng điện thoại của bạn",
    "Vung thử trên điện thoại để sẵn sàng",
    "Chờ An sẵn sàng → bắt đầu",
  ]);
  expect(marks(state)).toBe("✓✓●");
  expect(phoneHint(state, 0)).toBe("Chờ An sẵn sàng.");
});

test("a guest screen says when the owner is busy playing the computer", () => {
  const state = lobby({
    guest: true,
    opponentScreen: "connected",
    opponentBusy: true,
    players: [player(0, "ready"), player(1, "away")],
  });
  expect(roomSteps(state)[2]!.text).toBe(
    "Chủ phòng đang đánh với máy · chờ chút",
  );
  expect(phoneHint(state, 0)).toBe("Chủ phòng đang đánh với máy · chờ chút.");
});

test("a computer game needs one phone and one swing", () => {
  const game = {
    id: "g",
    kind: "ai" as const,
    level: "normal" as const,
    side: 0 as const,
    phase: "lobby" as const,
    revision: 0,
    countdownMs: 0,
    waitMs: 0,
  };
  expect(roomSteps(lobby({ game })).map((s) => s.text)).toEqual([
    "Quét QR bằng điện thoại",
    "Vung thử trên điện thoại để sẵn sàng → bắt đầu",
  ]);
  expect(marks(lobby({ game, players: [player(0), player(1, "away")] }))).toBe(
    "✓●",
  );
});

test("side by side waits for the second phone on the same code", () => {
  const game = {
    id: "g",
    kind: "local2" as const,
    side: 0 as const,
    phase: "lobby" as const,
    revision: 0,
    countdownMs: 0,
    waitMs: 0,
  };
  const state = lobby({
    game,
    players: [player(0, "ready"), player(1, "away")],
  });
  expect(roomSteps(state).map((s) => s.text)).toEqual([
    "Người chơi 1 quét QR",
    "Người chơi 2 quét cùng QR",
    "Cả hai vung thử → bắt đầu",
  ]);
  expect(marks(state)).toBe("✓●○");
  expect(phoneHint(state, 0)).toBe("Chờ người chơi 2 quét QR.");
  const both = lobby({
    game,
    players: [player(0, "ready"), player(1, "joined", "Bình")],
  });
  expect(marks(both)).toBe("✓✓●");
  expect(phoneHint(both, 0)).toBe("Chờ Bình sẵn sàng.");
});

test("a player who typed no name is called by their character", () => {
  const state = lobby({
    guest: true,
    opponentScreen: "connected",
    players: [player(0, "ready"), player(1, "away")],
    opponent: {
      ...player(0, "joined"),
      profile: { ...defaultProfile(0), character: "kuma" },
    },
  });
  expect(phoneHint(state, 0)).toBe("Chờ Kuma sẵn sàng.");
});
