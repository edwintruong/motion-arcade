import { afterAll, afterEach, expect, test } from "vitest";
import { BASE } from "./server";
import {
  closeBrowser,
  closePages,
  newContext,
  chooseCharacter,
  openHost,
  openPhone,
  shot,
  swing,
  readyButtons,
  readySensors,
} from "./helpers";

afterEach(closePages);
afterAll(closeBrowser);

test("the phone explains how to hold and swing it before play", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { sensors: false });
  await phone.page.click(".holding-guide summary");
  await phone.page.waitForSelector("text=Cầm điện thoại như cán vợt");
  await phone.page.waitForSelector("text=Cách cầm và căn chỉnh");
});

test("losing the phone pauses the game; it rejoins its room by itself and play resumes", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { ready: false });
  await host.page.click("[data-mode=ai]:not([data-level])");
  await host.page.click("[data-mode=ai][data-level=easy]");
  await phone.page
    .locator(".current-mode")
    .getByText("Đấu với máy (Dễ)", { exact: false })
    .waitFor();
  await readySensors(phone.page);
  await host.page.waitForSelector("text=Bạn giao bóng");

  await phone.page.goto("about:blank"); // the phone drops off
  await host.page.waitForSelector(".paused:visible");
  await host.page.waitForSelector("text=Đang giữ điểm và vị trí");
  await shot(host.page, "09-paused");

  await phone.page.goto(`${BASE}/?role=controller`); // it comes back: no code typed
  await chooseCharacter(phone.page);
  await readyButtons(phone.page);
  await host.page.waitForSelector(".paused", { state: "hidden" });
  expect(await host.page.isVisible(".scoreboard")).toBe(true);
});

test("the phone asks to keep its screen awake while playing", async () => {
  const host = await openHost();
  const context = await newContext({ hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    (window as any).wakeLockRequests = 0;
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => (
          (window as any).wakeLockRequests++,
          { release: async () => {} }
        ),
      },
    });
  });
  await page.goto(`${BASE}/?role=controller`);
  await page.fill("input[name=code]", host.code);
  await page.click("form button");
  await chooseCharacter(page);
  await page.click("[data-act=buttons]");
  await page.waitForFunction(() => (window as any).wakeLockRequests > 0);
});

test("two players, one screen: each phone plays its own side of a scored match", async () => {
  const host = await openHost();
  const one = await openPhone(host.code, { name: "An" });
  expect(await host.page.isEnabled("[data-mode=local2]")).toBe(true); // Setup may open before both phones join.
  const two = await openPhone(host.code, { name: "Bình" });
  expect(await one.page.getAttribute(".identity", "data-slot")).toBe("0");
  expect(await two.page.getAttribute(".identity", "data-slot")).toBe("1");
  await one.page.waitForSelector("text=Vung để giao bóng");
  await two.page.waitForSelector("text=Chuẩn bị đỡ bóng");

  // Player 2 swinging does nothing on player 1's serve...
  await swing(two.page);
  await host.page.waitForTimeout(300);
  expect(await host.page.textContent(".banner")).toContain("An giao bóng");
  // ...player 1 serves, player 2 never returns it: player 1 scores.
  for (
    let i = 0;
    i < 10 && (await host.page.textContent(".banner"))!.includes("giao bóng");
    i++
  )
    await swing(one.page);
  await host.page.waitForSelector("text=Bình không đỡ được bóng");
  expect(await host.page.textContent("[data-points='0']")).toBe("1");
  await shot(host.page, "10-two-players");
});

test("a third phone is turned away, and a missing player pauses a two-player match", async () => {
  const host = await openHost();
  const one = await openPhone(host.code);
  const two = await openPhone(host.code);
  const context = await newContext();
  const third = await context.newPage();
  await third.goto(`${BASE}/?role=controller`);
  await third.fill("input[name=code]", host.code);
  await third.click("form button");
  await third.waitForSelector("text=Phòng này đã đủ điện thoại");

  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  await two.page.goto("about:blank");
  await host.page.waitForSelector(".paused:visible");
  await two.page.goto(`${BASE}/?role=controller`);
  await chooseCharacter(two.page);
  await one.page.click("[data-act=ready]");
  await readyButtons(two.page);
  await host.page.waitForSelector(".paused", { state: "hidden" });
});
