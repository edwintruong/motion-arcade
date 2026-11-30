import type { ClientMessage } from "../shared/protocol";
import {
  soloAvailable,
  type GameInfo,
  type LobbyState,
} from "../shared/multiplayer";

type ModeSelection = Extract<ClientMessage, { type: "select-mode" }>;
/** The ways to play on one screen; the computer's levels are a second choice. */
const kinds = [
  { kind: "local2", text: "Hai người" },
  { kind: "ai", text: "Đấu với máy" },
  { kind: "practice", text: "Tự tập" },
] as const;
const levels = [
  { level: "easy", text: "Dễ" },
  { level: "normal", text: "Vừa" },
  { level: "hard", text: "Khó" },
] as const;

const button = (kind: string, text: string, level?: string) =>
  `<button type="button" data-mode="${kind}"${level ? ` data-level="${level}"` : ""}>${text}</button>`;

export const modeOptions = `<div class="mode-group" role="group" aria-label="Kiểu chơi"><span class="mode-label">Kiểu chơi</span>${kinds
  .map((k) => button(k.kind, k.text))
  .join(
    "",
  )}</div><div class="mode-group mode-levels" role="group" aria-label="Mức máy"><span class="mode-label">Mức máy</span>${levels
  .map((l) => button("ai", l.text, l.level))
  .join("")}</div>`;

export function modeLabel(game?: GameInfo) {
  if (game?.kind === "online" || !game) return "Chơi với bạn ở xa";
  if (game.kind === "ai") {
    const level = levels.find((l) => l.level === game.level);
    return `Đấu với máy (${level?.text ?? "Vừa"})`;
  }
  return game.kind === "practice" ? "Tự tập" : "Hai người";
}

export function selectMode(button: HTMLElement): ModeSelection | undefined {
  const kind = kinds.find((k) => k.kind === button.dataset.mode)?.kind;
  if (!kind) return;
  const level = levels.find((l) => l.level === button.dataset.level)?.level;
  return {
    type: "select-mode",
    kind,
    // Choosing "Đấu với máy" itself starts at the middle level.
    level: kind === "ai" ? (level ?? "normal") : undefined,
  };
}

/**
 * Marks the way of playing in use even while the buttons are locked, so the
 * screen always says what will be played; levels only show for the computer.
 */
export function updateModeOptions(
  area: HTMLElement,
  state: LobbyState | undefined,
  enabled: boolean,
) {
  const allowSolo = !state || soloAvailable(state.players);
  const game = state?.game;
  area.querySelector<HTMLElement>(".mode-levels")!.hidden =
    game?.kind !== "ai" || !allowSolo;
  for (const button of area.querySelectorAll<HTMLButtonElement>(
    "[data-mode]",
  )) {
    const kind = button.dataset.mode;
    const level = button.dataset.level;
    button.hidden = kind !== "local2" && !allowSolo;
    button.disabled = !enabled;
    const chosen =
      kind === game?.kind && (level === undefined || level === game?.level);
    button.setAttribute("aria-pressed", String(chosen));
  }
}
