import { expect, test } from "vitest";
import { readEntry } from "./entry";

test("a typed room code is read in any case and spacing", () => {
  expect(readEntry(" sb8u ")).toEqual({ kind: "room", code: "SB8U" });
});

test("a typed personal pairing code is told apart from a room code", () => {
  expect(readEntry("0945a24f")).toEqual({ kind: "pair", code: "0945A24F" });
});

test("a pasted invite link gives its room code", () => {
  expect(readEntry("https://arcade.example/?join=SB8U")).toEqual({
    kind: "room",
    code: "SB8U",
  });
  expect(readEntry("arcade.example/?role=host&join=sb8u")).toEqual({
    kind: "room",
    code: "SB8U",
  });
});

test("a pasted phone link gives its room or pairing code", () => {
  expect(readEntry("https://a.example/?role=controller&code=JZK8")).toEqual({
    kind: "room",
    code: "JZK8",
  });
  expect(readEntry("https://a.example/?role=controller&pair=0945A24F")).toEqual(
    { kind: "pair", code: "0945A24F" },
  );
});

test("anything else is not an entry", () => {
  expect(readEntry("")).toBeNull();
  expect(readEntry("ABC")).toBeNull();
  expect(readEntry("https://a.example/")).toBeNull();
});
