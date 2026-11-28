import { BASE } from "./server";
import { afterAll, afterEach, expect, test } from "vitest";
import {
  closeBrowser,
  closePages,
  openHost,
  openPhone,
  readyButtons,
  newContext,
} from "./helpers";
afterEach(closePages);
afterAll(closeBrowser);

test("shared court defaults to two behind-player views and can switch without restarting", async () => {
  const host = await openHost();
  await openPhone(host.code);
  await openPhone(host.code);
  await host.page.click("[data-mode=local2]");
  await host.page.waitForSelector(".game:visible");
  expect(
    await host.page.locator("canvas").first().getAttribute("data-view"),
  ).toBe("split");
  const score = await host.page.locator(".scoreboard").textContent();
  await host.page.selectOption('[aria-label="Góc nhìn"]', "side");
  expect(
    await host.page.locator("canvas").first().getAttribute("data-view"),
  ).toBe("side");
  expect(await host.page.locator(".scoreboard").textContent()).toBe(score);
  await host.page.selectOption('[aria-label="Góc nhìn"]', "split");
  await host.page.setViewportSize({ width: 1000, height: 700 });
  expect(await host.page.locator(".view-label").count()).toBe(2);
  expect(host.errors).toEqual([]);
});

test("pairing links assign seats and button readiness starts a shared match", async () => {
  const host = await openHost();
  const one = await openPhone(host.code, { sensors: false });
  const two = await openPhone(host.code, { sensors: false });
  await host.page.click("[data-mode=local2]");
  expect(await host.page.isVisible(".game")).toBe(false);
  for (const [phone, name] of [
    [one, "An"],
    [two, "Bình"],
  ] as const) {
    await phone.page.fill('[aria-label="Tên người chơi"]', name);
    await phone.page.click("[data-act=buttons]");
    await phone.page.click("[data-swing=forehand]");
    await phone.page.click("[data-act=ready]");
  }
  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  expect(await host.page.textContent(".view-labels")).toContain("An");
  expect(await host.page.textContent(".view-labels")).toContain("Bình");
});

test("QR seat links assign the requested player and reject a second claimant", async () => {
  const host = await openHost();
  const link = await host.page
    .locator('.pair-card[data-slot="1"] a')
    .getAttribute("href");
  expect(link).toContain("slot=1");
  const context = await newContext();
  const phone = await context.newPage();
  await phone.goto(link!);
  await phone.waitForSelector("text=Bạn là Người chơi 2", {
    state: "attached",
  });
  const otherContext = await newContext();
  const other = await otherContext.newPage();
  await other.goto(link!);
  await other.waitForSelector("text=Vị trí này đã có người");
  expect(
    await host.page
      .locator('.pair-card[data-slot="1"] img')
      .getAttribute("src"),
  ).toMatch(/^data:image/);
});

test("reload restores the same shared match and score, then requires readiness again", async () => {
  const host = await openHost();
  const one = await openPhone(host.code, { sensors: false });
  const two = await openPhone(host.code, { sensors: false });
  await readyButtons(one.page);
  await readyButtons(two.page);
  await host.page.click("[data-mode=local2]");
  await host.page.waitForSelector(".game:visible");
  await host.page.waitForSelector(".paused", { state: "hidden" });
  await host.page.waitForSelector(".hit-cue.ready");
  await one.page.click("[data-swing=forehand]");
  await host.page.waitForFunction(
    () => document.querySelector('[data-points="0"]')?.textContent === "1",
  );
  await host.page.waitForTimeout(300);
  await host.page.reload();
  await host.page.waitForSelector(".paused:visible");
  expect(await host.page.textContent(".code")).toBe(host.code);
  expect(await host.page.textContent('[data-points="0"]')).toBe("1");
  await readyButtons(one.page);
  await readyButtons(two.page);
  await host.page.waitForSelector(".paused", { state: "hidden" });
  expect(await host.page.textContent('[data-points="0"]')).toBe("1");
  expect(host.errors).toEqual([]);
});

test("two computers stop together when one phone reloads and resume with matching scores", async () => {
  const a = await openHost(),
    b = await openHost();
  const pa = await openPhone(a.code, { sensors: false }),
    pb = await openPhone(b.code, { sensors: false });
  await readyButtons(pa.page);
  await readyButtons(pb.page);
  await a.page.click("[data-mode=online-create]");
  await b.page.fill(".match-code", a.code);
  await b.page.click("[data-mode=online-join]");
  for (const h of [a, b]) {
    await h.page.waitForSelector(".game:visible");
    await h.page.waitForSelector(".paused", { state: "hidden" });
  }
  await pb.page.goto("about:blank");
  for (const h of [a, b]) await h.page.waitForSelector(".paused:visible");
  const score = await a.page.textContent(".scoreboard");
  await a.page.waitForTimeout(500);
  expect(await a.page.textContent(".scoreboard")).toBe(score);
  await pb.page.goto(`${BASE}/?role=controller`);
  await pb.page.waitForSelector("[data-act=buttons]:visible");
  await readyButtons(pa.page);
  await readyButtons(pb.page);
  for (const h of [a, b])
    await h.page.waitForSelector(".paused", { state: "hidden" });
  expect(await b.page.textContent(".scoreboard")).toBe(
    await a.page.textContent(".scoreboard"),
  );
  expect([...a.errors, ...b.errors]).toEqual([]);
});
