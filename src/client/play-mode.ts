import type { ClientMessage } from "../shared/protocol";
import {
  soloAvailable,
  type GameInfo,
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
