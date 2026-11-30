export const neutralPose = {
  rootX: 0,
  rootY: 0,
  torsoX: 0,
  torsoY: 0,
  headX: 0,
  headY: 0,
  shoulderX: 0,
  shoulderY: 0,
  shoulderZ: 0,
  elbowX: 0,
  wristX: 0,
  wristY: 0,
  wristZ: 0,
  freeArmX: 0,
  leftLegX: 0,
  rightLegX: 0,
  leftKneeX: 0,
  rightKneeX: 0,
  paddleOpacity: 0,
};

export type Pose = typeof neutralPose;
const joints = Object.keys(neutralPose) as (keyof Pose)[];

interface Timed {
  at: number;
}

export interface CoachScene<Computer, Phone, Event> {
  id: string;
  caption: string;
  duration: number;
  representative: number;
  keyframes: readonly (Timed & { pose: Pose })[];
  computer: readonly (Timed & { state: Computer })[];
  phone: readonly (Timed & { state: Phone })[];
  events: readonly (Timed & { event: Event })[];
}

export type CoachScript<Computer, Phone, Event> = readonly CoachScene<
  Computer,
  Phone,
  Event
>[];

export interface Playback {
  time: number;
  paused: boolean;
}

export function duration<C, P, E>(script: CoachScript<C, P, E>) {
  return script.reduce((total, scene) => total + scene.duration, 0);
}

export function seek<C, P, E>(
  script: CoachScript<C, P, E>,
  index: number,
  representative = false,
) {
  return (
    duration(script.slice(0, index)) +
    (representative ? script[index]!.representative : 0)
  );
}

function previous<T extends Timed>(frames: readonly T[], time: number) {
  for (let index = frames.length - 1; index >= 0; index--)
    if (frames[index]!.at <= time) return index;
  return -1;
}

function interpolate(
  keyframes: CoachScene<unknown, unknown, unknown>["keyframes"],
  time: number,
) {
  const index = Math.max(0, previous(keyframes, time));
  const from = keyframes[index]!;
  const to = keyframes[index + 1];
  if (!to) return from.pose;
  const linear = (time - from.at) / (to.at - from.at);
  const weight = linear * linear * (3 - 2 * linear);
  const pose = { ...from.pose };
  for (const joint of joints)
    pose[joint] += (to.pose[joint] - from.pose[joint]) * weight;
  return pose;
}

export function sample<C, P, E>(script: CoachScript<C, P, E>, time: number) {
  let at = Math.max(0, time) % duration(script);
  let index = 0;
  while (at >= script[index]!.duration && index < script.length - 1) {
    at -= script[index]!.duration;
    index++;
  }
  const scene = script[index]!;
  return {
    index,
    id: scene.id,
    caption: scene.caption,
    at,
    progress: at / scene.duration,
    pose: interpolate(scene.keyframes, at),
    computer: scene.computer[Math.max(0, previous(scene.computer, at))]!.state,
    phone: scene.phone[Math.max(0, previous(scene.phone, at))]!.state,
  };
}

export function advance<C, P, E>(
  script: CoachScript<C, P, E>,
  playback: Playback,
  delta: number,
) {
  const time = playback.time + (playback.paused ? 0 : Math.max(0, delta));
  const events: E[] = [];
  if (time > playback.time) {
    const loop = duration(script);
    const firstLap = Math.floor(playback.time / loop);
    const lastLap = Math.floor(time / loop);
    for (let lap = firstLap; lap <= lastLap; lap++) {
      let sceneStart = lap * loop;
      for (const scene of script) {
        for (const { at, event } of scene.events) {
          const instant = sceneStart + at;
          if (instant > playback.time && instant <= time) events.push(event);
        }
        sceneStart += scene.duration;
      }
    }
  }
  return { ...playback, time, frame: sample(script, time), events };
}
