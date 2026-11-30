import { expect, test } from "vitest";
import { advance, duration, sample, seek } from "../../client/coach/timeline";
import { coachFor, pickleballCoach, rallyBall } from "./coach-script";

test("the pickleball demo introduces four steps in a short loop", () => {
  expect(duration(pickleballCoach)).toBeGreaterThanOrEqual(12);
  expect(duration(pickleballCoach)).toBeLessThanOrEqual(15);
  expect(pickleballCoach.map((scene) => scene.caption)).toEqual([
    "Mở trang trên máy tính.",
    "Quét QR bằng điện thoại.",
    "Cầm điện thoại như cầm vợt.",
    "Vung tay để đánh.",
  ]);
});

test("scanning joins the room at the moment the QR is read", () => {
  const scan = pickleballCoach[1]!;
  const moment = scan.events.find(({ event }) => event.kind === "scan")!.at;
  const start = seek(pickleballCoach, 1);
  expect(sample(pickleballCoach, start + moment - 0.01).phone).toBe("scan");
  const result = advance(
    pickleballCoach,
    { time: start + moment - 0.01, paused: false },
    0.02,
  );
  expect(result.events).toEqual([{ kind: "scan" }]);
  expect(result.frame.phone).toBe("joined");
});

test("the two racket contacts reverse the rally immediately and the lob climbs higher", () => {
  const swing = pickleballCoach[3];
  const hits = swing.events.filter(({ event }) => event.kind === "hit");
  expect(hits.map(({ event }) => event)).toEqual([
    { kind: "hit", stroke: "forehand" },
    { kind: "hit", stroke: "lob" },
  ]);
  for (const { at } of hits) {
    const time = seek(pickleballCoach, 3) + at;
    const contact = sample(pickleballCoach, time);
    const before = sample(pickleballCoach, time - 0.08);
    const after = advance(
      pickleballCoach,
      { time: time - 0.001, paused: false },
      0.002,
    );
    expect(Math.abs(contact.pose.elbowX)).toBeLessThan(
      Math.abs(before.pose.elbowX),
    );
    expect(Math.abs(contact.pose.elbowX)).toBeLessThan(
      Math.abs(sample(pickleballCoach, time + 0.08).pose.elbowX),
    );
    expect(after.events).toHaveLength(1);
    expect(rallyBall(after.frame.at).direction).toBe(1);
    expect(rallyBall(at - 0.001).direction).toBe(-1);
    expect(rallyBall(at).direction).toBe(1);
  }
  const reply = swing.events.find(({ event }) => event.kind === "return")!.at;
  expect(rallyBall(reply - 0.001).direction).toBe(1);
  expect(rallyBall(reply).direction).toBe(-1);
  expect(rallyBall(hits[1]!.at + 0.5).height).toBeGreaterThan(
    rallyBall(hits[0]!.at + 0.5).height + 0.18,
  );
  expect(swing.phone).toEqual([{ at: 0, state: "dark" }]);
});

test("each way to play retells the lesson, and playing with a friend far away adds sending the invite", () => {
  const captions = (choice?: Parameters<typeof coachFor>[0]) =>
    coachFor(choice).map((scene) => scene.caption);
  expect(coachFor()).toBe(pickleballCoach);
  expect(captions("online")).toEqual([
    "Chọn Chơi với bạn ở xa trên máy tính.",
    "Gửi link mời cho bạn ở nơi khác.",
    "Mỗi người quét QR trên máy tính của mình.",
    "Cầm điện thoại như cầm vợt.",
    "Hai bạn đánh với nhau qua mạng.",
  ]);
  expect(sample(coachFor("online"), seek(coachFor("online"), 1)).computer).toBe(
    "invite",
  );
  expect(captions("ai")[0]).toBe("Chọn Chơi với máy trên máy tính.");
  expect(captions("local2")[1]).toBe("Hai người quét cùng một QR.");
});
