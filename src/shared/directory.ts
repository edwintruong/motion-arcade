export interface RoomSettings {
  name: string;
  visibility: "public" | "private";
  mode: "local2" | "online";
}
export interface RoomListing extends RoomSettings {
  code: string;
  createdAt: number;
  occupancy: number;
  joinable: boolean;
  phase: "waiting" | "playing";
}
export function parseRoomSettings(value: unknown): RoomSettings | undefined {
  if (!value || typeof value !== "object") return;
  const s = value as Record<string, unknown>;
  if (
    typeof s.name !== "string" ||
    !s.name.trim() ||
    (s.visibility !== "public" && s.visibility !== "private") ||
    (s.mode !== "local2" && s.mode !== "online")
  )
    return;
  return {
    name: s.name.trim().slice(0, 40),
    visibility: s.visibility,
    mode: s.mode,
  };
}
