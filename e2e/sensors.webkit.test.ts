import { afterAll, afterEach, expect, test } from "vitest";
import { webkit, type Browser } from "playwright";
import { BASE } from "./server";
import {
  chooseCharacter,
  closeBrowser,
  closePages,
  openHost,
  swing,
} from "./helpers";
let safari: Browser | undefined;
afterEach(async () => {
  await closePages();
  for (const c of safari?.contexts() ?? []) await c.close();
});
afterAll(async () => {
  await closeBrowser();
  await safari?.close();
});

test("WebKit phone: denied permission can use buttons, then retry sensors and confirm readiness", async () => {
  const host = await openHost();
  safari ??= await webkit.launch({
    executablePath: process.env.WEBKIT_EXECUTABLE_PATH,
  });
  const context = await safari.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await context.newPage();
  const errors: string[] = [];
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.addInitScript(() => {
    const sim = window as typeof window & {
      sensorPermission: string;
      permissionCalls: string[];
      simSwing?: boolean;
    };
    sim.sensorPermission = "denied";
    sim.permissionCalls = [];
    for (const [api, name] of [
      [DeviceMotionEvent, "motion"],
      [DeviceOrientationEvent, "orientation"],
    ] as const)
      Object.defineProperty(api, "requestPermission", {
        configurable: true,
        value: () => {
          sim.permissionCalls.push(name);
          return Promise.resolve(sim.sensorPermission);
        },
      });
    setInterval(() => {
      dispatchEvent(
        Object.assign(new Event("deviceorientation"), {
          alpha: 0,
          beta: 0,
          gamma: 0,
        }),
      );
      if (!sim.simSwing)
        dispatchEvent(
          Object.assign(new Event("devicemotion"), {
            rotationRate: { alpha: 0, beta: 0, gamma: 0 },
            interval: 32,
          }),
        );
    }, 32);
  });
  await phone.addInitScript(() => {
    localStorage.setItem("guest-name", JSON.stringify("An"));
    localStorage.setItem("guide-seen-controller", "true");
  });
  await phone.goto(`${BASE}/?role=controller&code=${host.code}&slot=0`);
  await chooseCharacter(phone);
  await phone.click("[data-act=enable]");
  await phone.waitForSelector("text=Chưa được cấp quyền");
  expect(await phone.evaluate(() => (window as any).permissionCalls)).toEqual([
    "motion",
    "orientation",
  ]);
  await phone.click("[data-act=buttons]");
  await phone.click("[data-swing=forehand]");
  await phone.click("[data-act=ready]");
  await host.page.waitForFunction(() =>
    document.querySelector(".seat-status")?.textContent?.includes("✓ Sẵn sàng"),
  );
  await phone.locator(".profile-options summary").click();
  await phone.click("[data-act=input-settings]");
  await phone.evaluate(() => ((window as any).sensorPermission = "granted"));
  await phone.click("[data-act=enable]");
  await phone.waitForSelector("[data-act=calibrate]:visible");
  await phone.click("[data-act=calibrate]");
  await swing(phone);
  await phone.click("[data-act=ready]");
  await host.page.waitForFunction(() =>
    document.querySelector(".seat-status")?.textContent?.includes("✓ Sẵn sàng"),
  );
  expect(errors).toEqual([]);
});
