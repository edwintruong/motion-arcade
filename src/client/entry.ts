import { PAIR_CODE_LENGTH, ROOM_CODE_LENGTH } from "../shared/protocol";

export type Entry = { kind: "room" | "pair"; code: string };

/** What someone typed or pasted into "Có link hoặc mã?": a code or an invite link. */
export function readEntry(text: string): Entry | null {
  let code = text.trim();
  if (/[/?=]/.test(code)) {
    const query = code.slice(code.indexOf("?") + 1);
    const params = new URLSearchParams(code.includes("?") ? query : "");
    code = params.get("join") ?? params.get("pair") ?? params.get("code") ?? "";
  }
  code = code.trim().toUpperCase();
  if (code.length === ROOM_CODE_LENGTH) return { kind: "room", code };
  if (code.length === PAIR_CODE_LENGTH) return { kind: "pair", code };
  return null;
}
