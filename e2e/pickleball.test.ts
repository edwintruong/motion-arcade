import { afterAll, afterEach, expect, test } from "vitest";
import type { Page } from "playwright";
import {
  closeBrowser,
  closePages,
  openHost,
  openPhone,
  shot,
  swing,
  readySensors,
} from "./helpers";

afterEach(closePages);
afterAll(closeBrowser);

const practiceHits = async (host: Page) =>
  Number(
    (await host.textContent(".scoreboard"))!.match(/Đánh trúng (\d+)/)![1],
  );

/** Keeps swinging, like a player flailing at every ball, until `done`. */
async function swingUntil(
  phone: Page,
  done: () => Promise<boolean>,
  tries = 60,
) {
  for (let i = 0; i < tries; i++) {
    if (await done()) return;
    await swing(phone);
  }
  throw new Error("never happened");
}

test("practice: the machine feeds balls and swinging the phone hits them back", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { ready: false });
  await host.page.click("[data-mode=practice]");
  await phone.page
    .locator(".current-mode")
    .getByText("Tự tập", { exact: false })
    .waitFor();
  await readySensors(phone.page);
  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  await host.page.waitForTimeout(1800);
  await shot(host.page, "05-practice");
  await swingUntil(
    phone.page,
    async () => (await practiceHits(host.page)) >= 2,
  );
  expect(host.errors).toEqual([]);
});

test("a match against the computer: serve by swinging, rallies are scored", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { ready: false });
  await host.page.click("[data-mode=ai]:not([data-level])");
  await host.page.click("[data-mode=ai][data-level=easy]");
  await phone.page
    .locator(".current-mode")
    .getByText("Đấu với máy (Dễ)", { exact: false })
    .waitFor();
  await readySensors(phone.page);
  await host.page.waitForSelector("text=Bạn giao bóng: vung để giao");
  await host.page.locator(".hit-cue.ready").waitFor();
  expect(
    await host.page.locator(".hit-cue").evaluate((el) => {
      const { color, backgroundColor } = getComputedStyle(el);
      return [color, backgroundColor];
    }),
  ).toEqual(["rgb(255, 255, 255)", "rgb(57, 117, 83)"]);
  await phone.page.locator(".match-identity").waitFor();
  expect(await phone.page.locator(".match-identity").textContent()).toContain(
    "Bên Cam",
  );
  expect(await phone.page.locator(".match-identity output").textContent()).toBe(
    "0 – 0",
  );
  await phone.page
    .locator("[data-screen=play] .say")
    .getByText(/(Vung|Đánh) để giao bóng/)
    .waitFor();
  expect(await host.page.textContent(".scoreboard")).toMatch(
    /Bạn\s*0.*Máy \(Dễ\)\s*0/,
  );
  // Play on until somebody has scored or the serve has changed hands.
  await swingUntil(phone.page, async () => {
    const board = await host.page.innerHTML(".scoreboard");
    return (
      /data-points="\d">[1-9]/.test(board) || !/class="serving">Bạn/.test(board)
    );
  });
  await shot(host.page, "07-match");
  expect(host.errors).toEqual([]);
});

test("Escape pauses play and returning to the waiting room requires confirmation", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { ready: false });
  await host.page.click("[data-mode=practice]");
  await phone.page
    .locator(".current-mode")
    .getByText("Tự tập", { exact: false })
    .waitFor();
  await readySensors(phone.page);
  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  await host.page.keyboard.press("Escape");
  await phone.page.waitForSelector(".phone-paused:visible");
  host.page.once("dialog", (dialog) => dialog.dismiss());
  await host.page.click("[data-act=menu]");
  expect(await host.page.isVisible(".paused")).toBe(true);
  host.page.once("dialog", (dialog) => dialog.accept());
  await host.page.click("[data-act=menu]");
  await host.page.waitForSelector(".lobby:visible");
});

test("the way to play can be chosen before any phone, but no game starts until a phone is ready", async () => {
  const host = await openHost();
  await host.page.click("[data-mode=practice]");
  await host.page.waitForSelector("[data-mode=practice][aria-pressed=true]");
  await host.page.waitForTimeout(500);
  expect(await host.page.isVisible(".game")).toBe(false);
  await openPhone(host.code);
  await host.page.waitForSelector(".game:visible");
});
