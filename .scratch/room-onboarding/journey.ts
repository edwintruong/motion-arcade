// Walks the two real journeys as a person would, with sensor phones, logging what each screen says.
// Needs the built app on :3333. Run: npx tsx .scratch/room-onboarding/journey.ts [outDir]
import { chromium, type Page } from "playwright";
const BASE = "http://localhost:3333";
const OUT = process.argv[2] ?? ".scratch/room-onboarding/journey";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let n = 0;
const log = async (p: Page, who: string, what: string) => {
  const name = `${String(++n).padStart(2, "0")}-${who}-${what}`;
  await p.screenshot({ path: `${OUT}/${name}.png` });
  const text = await p.evaluate(`(() => {
    const pick = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent).map((e) => e.innerText.replace(/\\s+/g, " ").trim()).filter(Boolean);
    return [...pick(".room-steps li"), ...pick(".readiness, .you-are, .why, .status, .seat-status strong, .countdown, .paused h2, .banner, .friend-banner, .room-error")].join(" | ");
  })()`);
  console.log(`${name}: ${text}`);
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function computer() {
  return (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
}
async function phone() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await ctx.grantPermissions(["accelerometer", "gyroscope", "magnetometer"]);
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    const w = window as any;
    w.simAngles = [0, 0, 0];
    setInterval(() => {
      const [alpha, beta, gamma] = w.simAngles;
      dispatchEvent(Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }));
      if (!w.simSwing) dispatchEvent(Object.assign(new Event("devicemotion"), { rotationRate: { alpha: 0, beta: 0, gamma: 0 }, interval: 16 }));
    }, 32);
  });
  return p;
}
async function swing(p: Page) {
  await p.evaluate(`(async () => {
    const w = window; w.simSwing = true;
    for (let t = 0; t <= 300; t += 16) {
      const u = (t - 150) / 50;
      dispatchEvent(Object.assign(new Event("devicemotion"), { rotationRate: { beta: 0, gamma: 0, alpha: 900 * Math.exp(-0.5 * u * u) }, interval: 16 }));
      await new Promise((r) => setTimeout(r, 16));
    }
    w.simSwing = false;
  })()`);
  await wait(500);
}
const qr = async (pc: Page) => (await pc.getAttribute(".pairing a", "href"))!.replace(/^https?:\/\/[^/]+/, BASE);

// ---- A. Practising alone -------------------------------------------------
console.log("\n=== A. Tự tập ===");
const pc = await computer();
await pc.goto(BASE);
await pc.click("[data-play=ai]");
await pc.waitForSelector(".pair-card img");
await wait(800);
await log(pc, "pc", "room-opened");
const ph = await phone();
await ph.goto(await qr(pc));
await ph.waitForSelector(".you-are:visible");
await log(ph, "phone", "joined");
await log(pc, "pc", "phone-joined");
await ph.click("[data-act=enable]");
await ph.waitForSelector("[data-screen=play]:visible");
await log(ph, "phone", "sensors-on");
// A person who wants practice picks it on the phone before swinging.
await ph.click("[data-solo=practice]");
await wait(600);
await log(ph, "phone", "picked-practice");
await log(pc, "pc", "practice-picked");
await swing(ph);
await log(ph, "phone", "swung");
await wait(3500);
await log(pc, "pc", "practice-started");
// Back in the room, they switch to the computer on the screen and swing again.
await pc.click("[data-act=pause]");
pc.once("dialog", (d) => d.accept());
await pc.click("[data-act=menu]");
await pc.waitForSelector(".lobby:visible");
await pc.click("[data-mode=ai]:not([data-level])");
await wait(600);
await log(pc, "pc", "back-picked-computer");
await log(ph, "phone", "back-in-room");
await swing(ph);
await wait(3500);
await log(pc, "pc", "computer-started");

await pc.context().close();
await ph.context().close();

// ---- B. Two people far apart ---------------------------------------------
console.log("\n=== B. Hai người ở xa ===");
const owner = await computer();
await owner.goto(BASE);
await owner.click("[data-play=online]");
await owner.waitForSelector(".invite-code b", { state: "attached" });
await wait(800);
await log(owner, "owner", "room-opened");
const code = (await owner.textContent(".invite-code b"))!;
const pa = await phone();
await pa.goto(await qr(owner));
await pa.waitForSelector(".you-are:visible");
await pa.click("[data-act=enable]");
await pa.waitForSelector("[data-screen=play]:visible");
await swing(pa);
await log(pa, "phoneA", "ready");
await log(owner, "owner", "phone-ready");
const friend = await computer();
await friend.goto(`${BASE}/?join=${code}`);
await friend.waitForSelector(".pair-card img");
await wait(800);
await log(friend, "friend", "opened-link");
await log(owner, "owner", "friend-in");
const pb = await phone();
await pb.goto(await qr(friend));
await pb.waitForSelector(".you-are:visible");
await log(pb, "phoneB", "joined");
await log(friend, "friend", "phone-joined");
await pb.click("[data-act=enable]");
await pb.waitForSelector("[data-screen=play]:visible");
await swing(pb);
await wait(800);
await log(pb, "phoneB", "swung");
await log(owner, "owner", "both-ready");
await wait(3500);
await log(owner, "owner", "after-countdown");
await log(friend, "friend", "after-countdown");
await log(pa, "phoneA", "in-match");
await b.close();
