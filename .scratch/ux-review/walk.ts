// Walks the room journey and screenshots each step. Run: npx tsx .scratch/ux-review/walk.ts
import { chromium, type Page } from "playwright";
const BASE = "http://localhost:3333";
const OUT = process.argv[2] ?? ".scratch/ux-review/now";
const shot = (p: Page, n: string) => p.screenshot({ path: `${OUT}/${n}.png` });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const log: string[] = [];
const note = (s: string) => (log.push(s), console.log(s));

async function phoneCtx() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await ctx.grantPermissions(["accelerometer", "gyroscope", "magnetometer"]);
  return ctx;
}
async function sim(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.simAngles = [0, 0, 0];
    setInterval(() => {
      const [alpha, beta, gamma] = w.simAngles;
      dispatchEvent(Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }));
      if (!w.simSwing)
        dispatchEvent(Object.assign(new Event("devicemotion"), { rotationRate: { alpha: 0, beta: 0, gamma: 0 }, interval: 16 }));
    }, 32);
  });
}
async function swing(page: Page) {
  await page.evaluate(async () => {
    const w = window as any;
    w.simSwing = true;
    for (let t = 0; t <= 300; t += 16) {
      const u = (t - 150) / 50;
      const s = 900 * Math.exp(-0.5 * u * u);
      dispatchEvent(Object.assign(new Event("devicemotion"), { rotationRate: { beta: 0, gamma: 0, alpha: s }, interval: 16 }));
      await new Promise((r) => setTimeout(r, 16));
    }
    w.simSwing = false;
  });
}

// 1. Computer landing
const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const pc = await pcCtx.newPage();
await pc.goto(BASE);
await wait(800);
await shot(pc, "01-pc-landing");
await pc.click("summary");
await shot(pc, "02-pc-landing-options");
await pc.click(".create-room > button");
await pc.waitForSelector(".code");
await wait(800);
await shot(pc, "03-pc-waiting-empty");
const code = (await pc.textContent(".code"))!;
const qrHref = await pc.getAttribute(".pair-card a", "href");
note(`room code ${code}, qr ${qrHref}`);

// 2. Phone landing on /
const p0ctx = await phoneCtx();
const p0 = await p0ctx.newPage();
await p0.goto(BASE);
await wait(800);
await shot(p0, "04-phone-landing");

// 3. Phone A arrives via QR (first time, no name)
await p0.goto(qrHref!.replace(/^https?:\/\/[^/]+/, BASE));
await wait(800);
await shot(p0, "05-phone-qr-first");
await p0.fill("input[name=guest]", "An");
await p0.click("form button");
await p0.waitForSelector(".character-grid:visible");
await wait(400);
await shot(p0, "06-phone-step-character");
await shot(pc, "07-pc-one-phone");
await p0.click("[data-character]:nth-child(2)");
await wait(300);
await shot(p0, "08-phone-step-input");
await p0.click("[data-act=enable]");
await sim(p0);
await p0.waitForSelector("[data-act=calibrate]:visible");
await wait(300);
await shot(p0, "09-phone-step-calibrate");
await p0.click("[data-act=calibrate]");
await wait(300);
await shot(p0, "10-phone-after-calibrate");
await swing(p0);
await wait(400);
await shot(p0, "11-phone-step-ready");
await p0.click("[data-act=ready]");
await wait(300);
await shot(p0, "12-phone-ready");
await shot(pc, "13-pc-one-ready");

// 4. Phone B via room code typed
const p1ctx = await phoneCtx();
const p1 = await p1ctx.newPage();
await p1.goto(`${BASE}/?role=controller`);
await wait(500);
await shot(p1, "14-phone-manual-join");
await p1.fill("input[name=guest]", "Bình");
await p1.fill("input[name=code]", code);
await p1.click("form button");
await p1.waitForSelector(".character-grid:visible");
await wait(300);
await shot(p1, "15-phone-b-characters");
await p1.click("[data-character]:nth-child(3)");
await p1.click("[data-act=buttons]");
await wait(300);
await shot(p1, "16-phone-b-buttons");
await p1.click("[data-swing=forehand]");
await wait(300);
await shot(p1, "17-phone-b-ready-step");
await shot(pc, "18-pc-two-phones");

// 5. Choose mode on PC
await pc.click("[data-mode=local2]");
await wait(300);
await shot(pc, "19-pc-mode-picked");
await p1.click("[data-act=ready]");
await wait(700);
await shot(pc, "20-pc-countdown");
await shot(p0, "21-phone-countdown");
await wait(3500);
await shot(pc, "22-pc-match");
await shot(p0, "23-phone-match-sensors");
await shot(p1, "24-phone-match-buttons");

// 6. Pause from PC
await pc.click("[data-act=pause]");
await wait(500);
await shot(pc, "25-pc-paused");
await shot(p0, "26-phone-paused");

// 7. Dead QR / closed room
const p2ctx = await phoneCtx();
const p2 = await p2ctx.newPage();
await p2.goto(`${BASE}/?role=controller&code=ZZZZ`);
await wait(1000);
await shot(p2, "27-phone-bad-code");

// 8. Full room
await p2.goto(qrHref!.replace(/^https?:\/\/[^/]+/, BASE));
await p2.fill("input[name=guest]", "Chi").catch(() => {});
await p2.click("form button").catch(() => {});
await wait(1000);
await shot(p2, "28-phone-room-full");

// 9. Online mode host
const pc2ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const pc2 = await pc2ctx.newPage();
await pc2.goto(`${BASE}/?role=host&mode=online&roomName=Online%20test`);
await pc2.waitForSelector(".friend-code");
await wait(800);
await shot(pc2, "29-pc-online-host");
const friend = (await pc2.textContent(".friend-code"))!.slice(-4);
const pc3ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const pc3 = await pc3ctx.newPage();
await pc3.goto(BASE);
await wait(500);
await shot(pc3, "30-pc-lobby-with-rooms");
await pc3.fill('[aria-label="Mã để vào"]', friend);
await pc3.click(".join-code button");
await wait(1500);
await shot(pc3, "31-pc-online-guest");
await shot(pc2, "32-pc-online-host-after-guest");

// 10. Host closes -> phone
await pc.click("[data-act=resume]").catch(() => {});
await pcCtx.close();
await wait(2500);
await shot(p0, "33-phone-host-gone");

// 11. Small laptop 1366x768 and big screen
const big = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const bp = await big.newPage();
await bp.goto(`${BASE}/?role=host&roomName=S%C3%A2n%20nh%C3%A0%20Edwin`);
await bp.waitForSelector(".code");
await wait(600);
await shot(bp, "34-pc-1920-waiting");
await bp.setViewportSize({ width: 1024, height: 600 });
await wait(400);
await shot(bp, "35-pc-1024x600-waiting");

console.log(log.join("\n"));
await browser.close();
