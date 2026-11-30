import {
  neutralPose,
  type CoachScript,
  type Pose,
} from "../../client/coach/timeline";

export type ComputerScreen = "code" | "invite" | "lobby" | "court";
export type PhoneScreen = "dark" | "scan" | "joined" | "ready";
export type CoachEvent =
  { kind: "scan" | "return" } | { kind: "hit"; stroke: "forehand" | "lob" };

const hold = (at: number, pose: Partial<Pose> = {}) => ({
  at,
  pose: { ...neutralPose, ...pose },
});

const rest = {
  headX: 0.13,
  headY: -0.1,
  shoulderX: -0.96,
  shoulderZ: 0.11,
  elbowX: 0.12,
  wristX: 0.77,
};
const aim = {
  ...rest,
  headY: -0.2,
  shoulderX: 0.36,
  shoulderY: -0.14,
  elbowX: 0.44,
  wristX: -0.48,
};
export const scanAt = 1.6;
const grip = {
  ...rest,
  rootY: -0.05,
  torsoX: 0.09,
  shoulderX: -0.18,
  shoulderY: -0.16,
  elbowX: 0.44,
  wristX: -0.2,
  wristY: 0.68,
  wristZ: -0.02,
  leftLegX: -0.27,
  rightLegX: 0.15,
  leftKneeX: 0.53,
  rightKneeX: 0.37,
  paddleOpacity: 0.48,
};

export const rallyTiming = { forehand: 1, reply: 2.1, lob: 3.3 } as const;
const { forehand: forehandAt, reply: returnAt, lob: lobAt } = rallyTiming;
const rallyEvents = [
  { at: forehandAt, event: { kind: "hit", stroke: "forehand" } },
  { at: returnAt, event: { kind: "return" } },
  { at: lobAt, event: { kind: "hit", stroke: "lob" } },
] as const;

const ballContacts = [
  { at: 0, x: 0.57, depth: 0.87, height: 0.23, peak: 0.12 },
  { at: forehandAt, x: 0.39, depth: 0.15, height: 0.27, peak: 0.09 },
  { at: returnAt, x: 0.73, depth: 0.86, height: 0.21, peak: 0.14 },
  { at: lobAt, x: 0.57, depth: 0.16, height: 0.27, peak: 0.41 },
  { at: 5, x: 0.35, depth: 0.91, height: 0.21, peak: 0 },
];

export function rallyBall(time: number) {
  const at = Math.max(0, Math.min(5, time));
  const nextIndex = ballContacts.findIndex((contact) => contact.at > at);
  const index = nextIndex === -1 ? ballContacts.length - 1 : nextIndex;
  const from = ballContacts[index - 1]!;
  const to = ballContacts[index]!;
  const fraction = (at - from.at) / (to.at - from.at);
  return {
    x: from.x + (to.x - from.x) * fraction,
    depth: from.depth + (to.depth - from.depth) * fraction,
    height:
      from.height +
      (to.height - from.height) * fraction +
      Math.sin(Math.PI * fraction) * from.peak,
    direction: Math.sign(to.depth - from.depth),
  };
}

export const pickleballCoach: CoachScript<
  ComputerScreen,
  PhoneScreen,
  CoachEvent
> = [
  {
    id: "open",
    caption: "Mở trang trên máy tính.",
    duration: 3,
    representative: 1,
    keyframes: [
      hold(0, rest),
      hold(0.75, { ...rest, rootY: 0.018, headX: 0.17 }),
      hold(1.5, rest),
      hold(2.25, { ...rest, rootY: 0.018, headX: 0.17 }),
      hold(3, rest),
    ],
    computer: [{ at: 0, state: "code" }],
    phone: [{ at: 0, state: "dark" }],
    events: [],
  },
  {
    id: "scan",
    caption: "Quét QR bằng điện thoại.",
    duration: 3,
    representative: 1.7,
    keyframes: [
      hold(0, rest),
      hold(0.56, aim),
      hold(scanAt, { ...aim, rootY: 0.012 }),
      hold(1.78, { ...aim, headX: 0.2 }),
      hold(2.62, rest),
      hold(3, rest),
    ],
    computer: [{ at: 0, state: "code" }],
    phone: [
      { at: 0, state: "scan" },
      { at: scanAt, state: "joined" },
    ],
    events: [{ at: scanAt, event: { kind: "scan" } }],
  },
  {
    id: "grip",
    caption: "Cầm điện thoại như cầm vợt.",
    duration: 3,
    representative: 2,
    keyframes: [
      hold(0, rest),
      hold(0.65, { ...grip, rootY: -0.026, paddleOpacity: 0 }),
      hold(1.48, { ...grip, rootY: -0.063 }),
      hold(2.2, { ...grip, rootY: -0.035 }),
      hold(3, grip),
    ],
    computer: [{ at: 0, state: "lobby" }],
    phone: [{ at: 0, state: "ready" }],
    events: [],
  },
  {
    id: "swing",
    caption: "Vung tay để đánh.",
    duration: 5,
    representative: lobAt + 0.24,
    keyframes: [
      hold(0, grip),
      hold(0.42, {
        ...grip,
        torsoY: -0.32,
        shoulderX: -0.22,
        shoulderY: -0.94,
        elbowX: 0.3,
        wristY: 0.26,
        freeArmX: -0.3,
        rightLegX: 0.45,
      }),
      hold(forehandAt, {
        ...grip,
        rootX: 0.17,
        torsoY: 0.32,
        shoulderX: 0.22,
        shoulderY: 0.88,
        elbowX: 0.02,
        wristY: 0.15,
        freeArmX: 0.18,
        leftLegX: -0.44,
        rightLegX: 0.25,
      }),
      hold(1.35, {
        ...grip,
        rootX: 0.13,
        torsoY: 0.42,
        shoulderX: 0.34,
        shoulderY: 1.08,
        elbowX: 0.32,
        leftLegX: -0.27,
      }),
      hold(1.89, { ...grip, rootX: 0.08 }),
      hold(2.28, grip),
      hold(2.78, {
        ...grip,
        rootY: -0.14,
        torsoX: 0.19,
        shoulderX: -0.85,
        shoulderY: -0.27,
        elbowX: 0.27,
        wristX: 0.49,
        rightLegX: 0.46,
        leftLegX: -0.44,
      }),
      hold(lobAt, {
        ...grip,
        rootX: 0.15,
        rootY: 0.04,
        torsoX: -0.07,
        shoulderX: 0.82,
        shoulderY: 0.2,
        elbowX: 0.02,
        wristX: 0.05,
        headX: 0.24,
        leftLegX: -0.47,
      }),
      hold(3.72, {
        ...grip,
        rootX: 0.09,
        rootY: 0.03,
        shoulderX: 1.12,
        shoulderY: -0.2,
        elbowX: 0.3,
        wristY: 0.44,
        headX: 0.23,
      }),
      hold(4.25, grip),
      hold(5, rest),
    ],
    computer: [{ at: 0, state: "court" }],
    phone: [{ at: 0, state: "dark" }],
    events: rallyEvents,
  },
];

type Script = typeof pickleballCoach;
const scene = (id: string) => pickleballCoach.find((s) => s.id === id)!;
const retell = (id: string, caption: string) => ({ ...scene(id), caption });

/**
 * The rest of the lesson once a room is open: choosing a card is already done.
 */
export function roomCoachFor(choice: "online" | "ai" | "local2"): Script {
  return coachFor(choice).slice(1);
}

/** The same lesson told for each way to play; no choice keeps the general one. */
export function coachFor(choice?: "online" | "ai" | "local2"): Script {
  if (choice === "online")
    return [
      retell("open", "Chọn Chơi với bạn ở xa trên máy tính."),
      {
        ...scene("open"),
        id: "invite",
        caption: "Gửi link mời cho bạn ở nơi khác.",
        computer: [{ at: 0, state: "invite" }],
      },
      retell("scan", "Mỗi người quét QR trên máy tính của mình."),
      scene("grip"),
      retell("swing", "Hai bạn đánh với nhau qua mạng."),
    ];
  if (choice === "ai")
    return [
      retell("open", "Chọn Chơi với máy trên máy tính."),
      scene("scan"),
      scene("grip"),
      retell("swing", "Vung tay để đánh với máy."),
    ];
  if (choice === "local2")
    return [
      retell("open", "Chọn Ngồi cạnh nhau trên máy tính."),
      retell("scan", "Hai người quét cùng một QR."),
      scene("grip"),
      retell("swing", "Màn hình chia đôi, mỗi người một bên."),
    ];
  return pickleballCoach;
}
