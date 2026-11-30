import { expect, test } from "vitest";
import {
  advance,
  neutralPose,
  sample,
  seek,
  type CoachScript,
} from "./timeline";

const script = [
  {
    id: "setup",
    caption: "Mở trang.",
    duration: 2,
    representative: 1,
    keyframes: [
      { at: 0, pose: neutralPose },
      { at: 2, pose: { ...neutralPose, elbowX: 2 } },
    ],
    computer: [{ at: 0, state: "code" }],
    phone: [{ at: 0, state: "dark" }],
    events: [{ at: 0.5, event: "start" }],
  },
  {
    id: "serve",
    caption: "Vung tay.",
    duration: 3,
    representative: 2,
    keyframes: [{ at: 0, pose: neutralPose }],
    computer: [{ at: 0, state: "court" }],
    phone: [{ at: 0, state: "ready" }],
    events: [{ at: 2.5, event: "hit" }],
  },
] satisfies CoachScript<string, string, string>;

test("samples scenes and interpolates poses across the loop", () => {
  expect(sample(script, 0)).toMatchObject({
    index: 0,
    caption: "Mở trang.",
    progress: 0,
  });
  expect(sample(script, 1).pose.elbowX).toBe(1);
  expect(sample(script, 1.999).pose.elbowX).toBeCloseTo(2);
  expect(sample(script, 2)).toMatchObject({
    index: 1,
    caption: "Vung tay.",
    computer: "court",
    phone: "ready",
  });
  expect(sample(script, 6).pose.elbowX).toBe(1);
});

test("seeks scenes, holds time when paused, and delivers crossed events including wraps", () => {
  const time = seek(script, 1);
  expect(time).toBe(2);
  expect(seek(script, 1, true)).toBe(4);
  expect(advance(script, { time, paused: true }, 2.5)).toMatchObject({
    time: 2,
    events: [],
  });
  expect(advance(script, { time, paused: false }, 2.5)).toMatchObject({
    time: 4.5,
    events: ["hit"],
  });
  expect(advance(script, { time: 4.4, paused: false }, 1.2)).toMatchObject({
    events: ["hit", "start"],
  });
});
