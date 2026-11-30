import type { RoomSettings, RoomListing } from "./directory";
import type {
  PlayerProfile,
  ControllerStatus,
  LobbyState,
} from "./multiplayer";
/**
 * Every message exchanged between a browser and the room server.
 * The server only pairs devices and relays `data`; it knows nothing
 * about any particular game.
 */

export const ROOM_CODE_LENGTH = 4;
export const PAIR_CODE_LENGTH = 8;
export const isPairCode = (code: string) =>
  code.trim().length === PAIR_CODE_LENGTH;
/** No 0/O or 1/I, so a code read off a screen cannot be mistyped. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Phones per room. */
export const MAX_CONTROLLERS = 2;

export type ClientMessage =
  | { type: "watch-rooms" }
  | { type: "lookup-room"; code: string }
  | { type: "leave-room" }
  | { type: "close-room" }
  | {
      type: "pair-controller";
      code: string;
      token: string;
      profile?: PlayerProfile;
    }
  | { type: "resume-room"; code: string; token: string }
  | {
      type: "controller-status";
      profile: PlayerProfile;
      status: ControllerStatus;
      modeId?: string;
    }
  | { type: "prepare-game"; kind: "local2" | "online" }
  | {
      type: "checkpoint";
      gameId: string;
      snapshot: unknown;
      pauseRevision?: number;
    }
  | {
      type: "select-mode";
      kind: "local2" | "ai" | "practice";
      level?: "easy" | "normal" | "hard";
    }
  | { type: "pause-game" | "resume-game" }
  /** An online room's owner lets strangers find it, or hides it again. */
  | { type: "set-visibility"; visibility: "public" | "private" }
  | { type: "continue-wait" }
  | { type: "end-game" }
  | {
      type: "create-room";
      token?: string;
      settings?: RoomSettings;
      profile?: PlayerProfile;
    }
  /** `slot` asks for the seat this phone held before a reconnect. */
  | {
      type: "join-room";
      code: string;
      slot?: number;
      token?: string;
      profile?: PlayerProfile;
    }
  | { type: "to-host"; data: unknown }
  /** Without `slot`, goes to every phone in the room. */
  | { type: "to-controller"; slot?: number; data: unknown }
  /** A computer asks to play against the computer whose room has this code. */
  | { type: "join-match"; code: string }
  | { type: "leave-match" }
  | { type: "to-opponent"; data: unknown };

export type ErrorReason =
  | "character-taken"
  | "solo-unavailable"
  | "pairing-required"
  | "already-in-room"
  | "room-not-found"
  /** The code belonged to a room that has since closed. */
  | "room-ended"
  | "room-full"
  | "seat-taken"
  | "session-expired"
  | "session-in-use"
  | "bad-message"
  | "match-not-found"
  | "match-full";

export type ServerMessage =
  | { type: "room-directory"; rooms: RoomListing[] }
  | { type: "room-preview"; code: string; name: string }
  | { type: "room-closed"; reason: "owner-left" | "owner-timeout" | "left" }
  | { type: "lobby-state"; state: LobbyState }
  | { type: "host-away" }
  | { type: "room-created"; code: string; pairCode?: string; roomName?: string }
  | { type: "room-joined"; code: string; slot: number; profile?: PlayerProfile }
  | { type: "peer-joined"; slot: number }
  | { type: "peer-left"; slot: number }
  | { type: "from-controller"; slot: number; data: unknown }
  | { type: "from-host"; data: unknown }
  /** To the computer that asked: it is now playing the room with this code. */
  | { type: "match-joined"; code: string }
  /** To the computer whose code was used: someone has come to play. */
  | { type: "opponent-joined" }
  | { type: "opponent-left" }
  | { type: "from-opponent"; data: unknown }
  | { type: "error"; reason: ErrorReason };
