import { expect, test, vi } from "vitest";
import { disposeCharacter, makeCharacter } from "./characters";

test("the default racket stays at the existing hand joint", () => {
  const character = makeCharacter("ren");
  expect(character.hand.children).toEqual([character.paddle]);
  expect(character.hand.parent).toBe(character.elbow);
  expect(character.face.parent).toBe(character.torso);
  expect(character.paddle.scale.x).toBe(1.5);
  disposeCharacter(character);
});

test("a phone has a separate screen and can stay in hand as a racket is added", () => {
  const character = makeCharacter("mimi", { heldItem: "phone" });
  expect(character.hand.children).toHaveLength(1);
  const screen = character.phoneScreen!;
  expect(screen.isMesh).toBe(true);
  expect(screen.parent?.parent).toBe(character.hand);
  character.setHeldItem("phone", { overlayPaddle: true });
  expect(character.hand.children).toContain(character.paddle);
  expect(screen.parent?.parent).toBe(character.hand);
  const disposeGeometry = vi.spyOn(screen.geometry, "dispose");
  const disposeMaterial = vi.spyOn(screen.material, "dispose");
  character.setHeldItem("none");
  expect(character.hand.children).toHaveLength(0);
  disposeCharacter(character);
  expect(disposeGeometry).toHaveBeenCalledOnce();
  expect(disposeMaterial).toHaveBeenCalledOnce();
});

test("an empty hand has no prop", () => {
  const character = makeCharacter("aiko", { heldItem: "none" });
  expect(character.hand.children).toHaveLength(0);
  disposeCharacter(character);
});
