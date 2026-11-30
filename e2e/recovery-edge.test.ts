import { afterAll, afterEach, expect, test } from "vitest";
import {
  chooseCharacter,
  closeBrowser,
  closePages,
  newContext,
  openHost,
  openPhone,
  readyButtons,
} from "./helpers";
afterEach(closePages);
afterAll(closeBrowser);

test("a surviving host keeps a freshly awarded point even if its last stored checkpoint is older", async () => {
  const host = await openHost();
  let phase = "lobby",
    initialCheckpoint = false;
  await host.page.routeWebSocket("**/ws", (route) => {
    const server = route.connectToServer();
    server.onMessage((message) => {
      const m = JSON.parse(String(message));
      if (m.type === "lobby-state") phase = m.state.game?.phase ?? "lobby";
      route.send(message);
    });
    route.onMessage((message) => {
      const m = JSON.parse(String(message));
      if (m.type === "checkpoint" && phase === "playing") {
        if (initialCheckpoint) return;
        initialCheckpoint = true;
      }
      server.send(message);
    });
  });
  await host.page.reload();
  await host.page.waitForSelector(".pair-card img[src]");
  const one = await openPhone(host.code, { sensors: false }),
    two = await openPhone(host.code, { sensors: false });
  await readyButtons(one.page);
  await readyButtons(two.page);
  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  await host.page.waitForSelector(".hit-cue.ready");
  await one.page.click("[data-swing=forehand]");
  await host.page.waitForFunction(
    () => document.querySelector('[data-points="0"]')?.textContent === "1",
  );
  await two.page.goto("about:blank");
  await host.page.waitForSelector(".paused:visible");
  await host.page.waitForTimeout(300);
  expect(await host.page.textContent('[data-points="0"]')).toBe("1");
});

test("position two can still control a solo AI match", async () => {
  const host = await openHost();
  const ctx = await newContext();
  const phone = await ctx.newPage();
  await phone.goto(
    (await host.page.locator(".pair-card a").getAttribute("href"))! + "&slot=1",
  );
  await chooseCharacter(phone);
  await host.page.click("[data-mode=ai]:not([data-level])");
  await host.page.click("[data-mode=ai][data-level=easy]");
  await readyButtons(phone);
  await host.page.waitForSelector(".hit-cue.ready");
  await phone.click("[data-swing=forehand]");
  await phone.waitForFunction(
    () =>
      document
        .querySelector("[data-screen=fallback] .say")
        ?.textContent?.startsWith("Đánh trúng"),
    {},
    { timeout: 3000 },
  );
});

test("a stalled sensor stream offers a way to switch to buttons without reloading", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code);
  await phone.page.evaluate(() => {
    const sim = window as typeof window & {
      simAngles: number[];
      simSwing: boolean;
    };
    sim.simAngles = [NaN, NaN, NaN];
    sim.simSwing = true;
  });
  await phone.page.waitForSelector("[data-act=buttons]:visible", {
    timeout: 5000,
  });
  await readyButtons(phone.page);
  await host.page.waitForFunction(() =>
    document.querySelector(".seat-status")?.textContent?.includes("✓ Sẵn sàng"),
  );
});

test("phone pause freezes the host, resumes, and confirms leaving a solo match", async () => {
  const host = await openHost();
  const { page } = await openPhone(host.code, { sensors: false });
  await host.page.click("[data-mode=ai]:not([data-level])");
  await host.page.click("[data-mode=ai][data-level=easy]");
  await readyButtons(page);
  await page.click("[data-act=pause]");
  await host.page.waitForSelector(".paused:visible");
  await page.getByRole("heading", { name: "Đang tạm dừng" }).waitFor();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.click("[data-act=exit]");
  expect(await page.isVisible("[data-act=resume]")).toBe(true);
  await page.click("[data-act=resume]");
  await page.waitForSelector("[data-swing=forehand]:visible");
  expect(await page.isVisible("[data-act=ready]")).toBe(false);
  expect(await page.isVisible(".profile-options")).toBe(false);
  expect(await page.isVisible("[data-act=leave-room]")).toBe(false);
  await page.click("[data-act=pause]");
  page.once("dialog", (dialog) => dialog.accept());
  await page.click("[data-act=exit]");
  await page.waitForSelector(".directory");
  await host.page.waitForSelector(".lobby:visible");
});
