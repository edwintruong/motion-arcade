// Walks the new room journey and screenshots each step.
// Run: PORT=3333 npm start (after npm run build), then npx tsx .scratch/room-onboarding/walk.ts [outDir]
import { chromium, type Page } from "playwright";
const BASE = "http://localhost:3333";
const OUT = process.argv[2] ?? ".scratch/room-onboarding/after";
const shot = (p: Page, n: string) => p.screenshot({ path: `${OUT}/${n}.png` });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const desktop = async (width = 1280, height = 720) =>
  (await browser.newContext({ viewport: { width, height } })).newPage();
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  return ctx.newPage();
};

// Landing at three sizes, and the coach retelling for "far apart".
for (const [w, h] of [[1280, 720], [1024, 600], [1920, 1080]] as const) {
  const p = await desktop(w, h);
  await p.goto(BASE);
  await wait(1200);
  await shot(p, `01-landing-${w}`);
  if (w === 1280) {
    await p.hover("[data-play=online]");
    await wait(1500);
    await shot(p, "02-landing-hover-online");
  }
  await p.context().close();
}
const pl = await phone();
await pl.goto(BASE);
await wait(600);
await shot(pl, "03-phone-landing");

// Far apart: owner, phone, friend via invite link.
const owner = await desktop();
await owner.goto(BASE);
await owner.click("[data-play=online]");
await owner.waitForSelector(".invite-code b");
await wait(800);
await shot(owner, "04-owner-empty");
const code = (await owner.textContent(".invite-code b"))!;
const ownerQr = (await owner.getAttribute(".pairing a", "href"))!;
const p1 = await phone();
await p1.goto(ownerQr.replace(/^https?:\/\/[^/]+/, BASE));
await p1.waitForSelector(".you-are:visible");
await wait(300);
await shot(p1, "05-phone-joined");
await p1.click("[data-act=buttons]");
await wait(300);
await shot(p1, "06-phone-buttons");
await p1.click("[data-swing=forehand]");
await wait(400);
await shot(p1, "07-phone-ready");
await shot(owner, "08-owner-phone-ready");
const friend = await desktop();
await friend.goto(`${BASE}/?join=${code}`);
await friend.waitForSelector(".pairing img");
await wait(800);
await shot(friend, "09-friend");
await shot(owner, "10-owner-friend-in");
const p2 = await phone();
await p2.goto((await friend.getAttribute(".pairing a", "href"))!.replace(/^https?:\/\/[^/]+/, BASE));
await p2.waitForSelector(".you-are:visible");
await wait(400);
await shot(owner, "11-owner-friend-phone");
await shot(p1, "12-phone-waiting-friend");
for (const p of [owner, friend, p1, p2]) await p.context().close();

// Computer while waiting.
const o2 = await desktop();
await o2.goto(`${BASE}/?role=host&mode=online`);
await o2.waitForSelector(".invite-code b");
const q2 = (await o2.getAttribute(".pairing a", "href"))!;
const p3 = await phone();
await p3.goto(q2.replace(/^https?:\/\/[^/]+/, BASE));
await p3.waitForSelector(".you-are:visible");
await wait(400);
await shot(o2, "13-owner-offer-ai");
await o2.click("[data-act=play-ai]");
await wait(400);
await shot(o2, "14-owner-solo-waiting");
await p3.click("[data-act=buttons]");
await p3.click("[data-swing=forehand]");
await o2.waitForSelector(".game:visible");
const f2 = await desktop();
await f2.goto(`${BASE}/?join=${(await o2.evaluate(() => JSON.parse(sessionStorage.getItem("host-session")!).code))}`);
await wait(4500);
await shot(o2, "15-owner-banner");
await shot(f2, "16-friend-busy");
for (const p of [o2, f2, p3]) await p.context().close();

// Playing the computer, and side by side.
for (const [play, name] of [["ai", "17-ai"], ["local2", "18-together"]] as const) {
  const h = await desktop();
  await h.goto(BASE);
  await h.click(`[data-play=${play}]`);
  await h.waitForSelector(".code");
  await wait(800);
  await shot(h, `${name}-empty`);
  const p = await phone();
  await p.goto((await h.getAttribute(".pairing a", "href"))!.replace(/^https?:\/\/[^/]+/, BASE));
  await p.waitForSelector(".you-are:visible");
  await wait(400);
  await shot(h, `${name}-one-phone`);
  await h.context().close();
  await p.context().close();
}
for (const [w, hgt] of [[1024, 600], [1920, 1080]] as const) {
  const h = await desktop(w, hgt);
  await h.goto(`${BASE}/?role=host&mode=online`);
  await h.waitForSelector(".invite-code b");
  await wait(800);
  await shot(h, `19-owner-${w}`);
  await h.context().close();
}
// Errors.
const pe = await phone();
await pe.goto(`${BASE}/?role=controller&code=ZZZZ`);
await pe.waitForSelector(".room-error:visible");
await shot(pe, "20-phone-not-found");
await pe.goto(`${BASE}/?join=ZZZZ`);
await wait(500);
await shot(pe, "21-phone-invite");
await browser.close();
console.log("done");
