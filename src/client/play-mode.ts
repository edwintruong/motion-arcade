import type { ClientMessage } from "../shared/protocol";
import {
  soloAvailable,
  type GameInfo,
  type LobbyPlayer,
  type LobbyState,
} from "../shared/multiplayer";

type ModeSelection = Extract<ClientMessage, { type: "select-mode" }>;
const modes = [
  { kind: "local2", text: "Hai người" },
  { kind: "ai", level: "easy", text: "Dễ" },
  { kind: "ai", level: "normal", text: "Vừa" },
  { kind: "ai", level: "hard", text: "Khó" },
  { kind: "practice", text: "Tự tập" },
] as const;

export const modeOptions = modes
  .map(
    (mode, index) =>
      `${index === 1 ? "<span data-solo>Đấu với máy</span>" : ""}<button type="button" data-mode="${mode.kind}"${"level" in mode ? ` data-level="${mode.level}"` : ""}>${mode.text}</button>`,
  )
  .join("");

export function modeLabel(game?: GameInfo) {
  if (game?.kind === "online" || !game) return "Hai màn hình";
  if (game.kind === "ai") {
    const level = modes.find(
      (mode) => "level" in mode && mode.level === game.level,
    );
    return `Đấu với máy (${level?.text ?? "Vừa"})`;
  }
  return game.kind === "practice" ? "Tự tập" : "Hai người";
}

export function selectMode(button: HTMLElement): ModeSelection | undefined {
  const mode = modes.find(
    (mode) =>
      mode.kind === button.dataset.mode &&
      ("level" in mode ? mode.level : undefined) === button.dataset.level,
  );
  if (mode)
    return {
      type: "select-mode",
      kind: mode.kind,
      level: "level" in mode ? mode.level : undefined,
    };
}

export function updateModeOptions(
  area: HTMLElement,
  state: LobbyState | undefined,
  enabled: boolean,
) {
  const allowSolo = state && soloAvailable(state.players);
  area.querySelector<HTMLElement>("[data-solo]")!.hidden = !allowSolo;
  for (const button of area.querySelectorAll<HTMLButtonElement>(
    "[data-mode]",
  )) {
    const mode = selectMode(button);
    button.hidden = mode?.kind !== "local2" && !allowSolo;
    button.disabled = !enabled;
    button.setAttribute(
      "aria-pressed",
      String(
        enabled &&
          mode?.kind === state?.game?.kind &&
          mode?.level === state?.game?.level,
      ),
    );
  }
}

function playerTask(player: LobbyPlayer, waiting: boolean) {
  const { status, profile } = player;
  if (waiting) return `Chờ ${profile.name} sẵn sàng`;
  if (!status.characterChosen) return `${profile.name} đang chọn nhân vật…`;
  if (status.input === "none")
    return `${profile.name} đang chọn cách điều khiển…`;
  if (status.input === "sensors" && !status.calibrated)
    return `${profile.name} đang căn chỉnh…`;
  return status.tested
    ? `Chờ ${profile.name} bấm Sẵn sàng`
    : `${profile.name} đang thử tay cầm…`;
}

export function waitingMessage(
  state: LobbyState | undefined,
  ownSlot?: number,
) {
  if (!state) return "Đang kết nối phòng…";
  const { game, opponentScreen, opponent } = state;
  const players = state.players.filter((player) => player.connected);
  if (!players.length) return "Quét QR để kết nối điện thoại.";
  if (opponentScreen === "waiting") return "Chờ máy tính bạn bè nhập mã phòng.";
  if (opponentScreen === "disconnected")
    return "Chờ máy tính đối thủ kết nối lại.";
  if (opponentScreen === "connected" && !opponent?.connected)
    return opponent?.disconnected
      ? `Chờ ${opponent.profile.name} kết nối lại.`
      : "Chờ người chơi 2 kết nối điện thoại.";
  if (game?.kind === "local2" && players.length < 2) {
    const away = state.players.find((player) => player.disconnected);
    if (away) {
      return `Chờ ${away.profile.name} kết nối lại${players[0]?.status.ready ? " · hoặc chọn Đấu với máy." : "."}`;
    }
  }
  if (game?.kind === "local2" && players.length < 2 && players[0]?.status.ready)
    return ownSlot === undefined
      ? `Chờ người chơi 2 · ${players[0].profile.name} có thể chọn Đấu với máy.`
      : "Chờ người chơi 2 quét QR · hoặc chơi với máy.";
  const pending = [
    ...players.filter((player) => player.slot !== ownSlot),
    ...(opponent ? [opponent] : []),
  ].find((player) => !player.status.ready);
  if (pending) return playerTask(pending, ownSlot !== undefined);
  return game?.kind === "local2" && players.length < 2
    ? "Chờ người chơi 2 quét QR."
    : "Đang chuẩn bị bắt đầu…";
}
