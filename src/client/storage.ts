/** Browser storage may be disabled, malformed or left over from an older build. */
export function readStored(key: string, persistent = false): unknown {
  try {
    return JSON.parse(
      (persistent ? localStorage : sessionStorage).getItem(key) ?? "null",
    );
  } catch {
    return null;
  }
}
export function saveStored(key: string, value: unknown, persistent = false) {
  try {
    (persistent ? localStorage : sessionStorage).setItem(
      key,
      JSON.stringify(value),
    );
  } catch {}
}
