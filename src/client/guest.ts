import {
  defaultProfile,
  parseProfile,
  type PlayerProfile,
} from "../shared/multiplayer";
import { readStored, saveStored } from "./storage";
export function guestProfile(): PlayerProfile {
  const profile =
    parseProfile(readStored("controller-profile", true)) ?? defaultProfile(0);
  const name = readStored("guest-name", true);
  return {
    ...profile,
    name: typeof name === "string" && name.trim() ? name : profile.name,
  };
}
export function rememberName(name: string) {
  saveStored("guest-name", name.trim().slice(0, 24), true);
}
export function returnToLobby(reason = "left") {
  saveStored("host-session", null);
  saveStored("seat", null);
  location.href = `/?notice=${encodeURIComponent(reason)}`;
}
