// Screenshots the landing coach for each way to play. Needs the built app on :3333.
import { chromium } from "playwright";
const OUT = process.argv[2] ?? ".scratch/room-onboarding/after";
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await p.goto("http://localhost:3333");
await p.locator(".landing-coach canvas").waitFor();
const coach = p.locator(".landing-coach");
for (const choice of ["online", "ai", "local2"]) {
  await p.focus(`[data-play=${choice}]`);
  await p.waitForTimeout(300);
  if ((await coach.locator(".coach-pause").textContent()) === "Tạm dừng") await coach.locator(".coach-pause").click();
  const steps = await coach.locator(".coach-dot").count();
  await coach.screenshot({ path: `${OUT}/coach-${choice}-list.png` });
  for (let i = 1; i <= steps; i++) {
    await coach.getByRole("button", { name: `Bước ${i}:` }).click();
    await p.waitForTimeout(400);
    await coach.screenshot({ path: `${OUT}/coach-${choice}-${i}.png` });
  }
}
await b.close();
console.log("ok");
