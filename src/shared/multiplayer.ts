import {
  DEFAULT_CHARACTERS,
  characterDesign,
  isCharacterId,
} from "./characters";

export interface PlayerProfile {
  name: string;
  character: string;
  leftHanded: boolean;
  sensitivity: number;
}
export interface ControllerStatus {
  characterChosen?: boolean;
  input: "none" | "sensors" | "buttons";
  calibrated: boolean;
  tested: boolean;
  ready: boolean;
}
export interface LobbyPlayer {
  slot: number;
  connected: boolean;
  disconnected?: boolean;
  profile: PlayerProfile;
  status: ControllerStatus;
}
/**
 * Playing alone can be chosen until a second phone is in: before the first
 * phone arrives too, so the choice is made before anyone swings to start.
 */
export function soloAvailable(players: LobbyPlayer[]) {
  return players.filter((player) => player.connected).length <= 1;
}
export type GamePhase = "lobby" | "countdown" | "playing" | "paused";
export interface GameInfo {
  id: string;
  modeId?: string;
  kind: "local2" | "online" | "ai" | "practice";
  level?: "easy" | "normal" | "hard";
  manualPause?: boolean;
  soloSlot?: number;
  side: 0 | 1;
  phase: GamePhase;
  revision: number;
  countdownMs: number;
  waitMs: number;
  snapshot?: unknown;
  needsCheckpoint?: boolean;
}
export interface LobbyState {
  roomName?: string;
  players: LobbyPlayer[];
  opponent?: LobbyPlayer;
  opponentScreen?: "waiting" | "connected" | "disconnected";
  visibility?: "public" | "private";
  /** This screen joined someone else's online room by invite. */
  guest?: boolean;
  /** The other screen is playing the computer while it waits. */
  opponentBusy?: boolean;
  hostWaitMs?: number;
  modeSelector?: number;
  game?: GameInfo;
  accepting: boolean;
}
export const idleController = (): ControllerStatus => ({
  input: "none",
  calibrated: false,
  tested: false,
  ready: false,
});
/** The name a phone sends when its player has not typed one; the room numbers it. */
export const GENERIC_NAME = "Người chơi";
/** The name a seat goes by until its player types one. */
export const seatName = (number: number) => `${GENERIC_NAME} ${number}`;
/**
 * What to call a player on screen: the name they typed, or their character's
 * name, which is easier to tell apart than "Người chơi 1" on two screens.
 */
export function displayName(profile: PlayerProfile) {
  return /^Người chơi( \d+)?( \(\d+\))?$/.test(profile.name)
    ? characterDesign(profile.character).name
    : profile.name;
}
export const defaultProfile = (slot: number): PlayerProfile => ({
  name: seatName(slot + 1),
  character: DEFAULT_CHARACTERS[slot === 1 ? 1 : 0],
  leftHanded: false,
  sensitivity: 1,
});
export function parseProfile(value: unknown): PlayerProfile | null {
  if (!value || typeof value !== "object") return null;
  const p = value as Record<string, unknown>;
  if (
    typeof p.name !== "string" ||
    !isCharacterId(p.character) ||
    typeof p.leftHanded !== "boolean" ||
    typeof p.sensitivity !== "number" ||
    !Number.isFinite(p.sensitivity)
  )
    return null;
  return {
    name: p.name.trim().slice(0, 24) || "Người chơi",
    character: p.character,
    leftHanded: p.leftHanded,
    sensitivity: Math.max(0.6, Math.min(1.6, p.sensitivity)),
  };
}
export function canReady(status: ControllerStatus): boolean {
  return (
    status.characterChosen !== false &&
    status.tested &&
    (status.input === "buttons" ||
      (status.input === "sensors" && status.calibrated))
  );
}
export function parseStatus(value: unknown): ControllerStatus | null {
  if (!value || typeof value !== "object") return null;
  const s = value as Record<string, unknown>;
  if (
    !["none", "sensors", "buttons"].includes(String(s.input)) ||
    (s.characterChosen !== undefined &&
      typeof s.characterChosen !== "boolean") ||
    ["calibrated", "tested", "ready"].some((key) => typeof s[key] !== "boolean")
  )
    return null;
  const status = s as unknown as ControllerStatus;
  return {
    ...status,
    ready: status.ready && canReady(status),
  };
}
