import { afterEach, afterAll, expect, test } from "vitest";
import {
  closePages,
  closeBrowser,
  newContext,
  openHost,
  openPhone,
  readyButtons,
  returnToRoom,
} from "./helpers";
import { BASE } from "./server";

afterEach(closePages);
afterAll(closeBrowser);

test("an online match shows real phones, disconnects and a shared score", async () => {
  const owner = await openHost("&mode=online");
  const opponent = owner.page.locator(".seat-status").last();
  await opponent.getByText("Chờ máy tính bạn bè…").waitFor();
  const guest = await openHost(`&join=${owner.code}`);
  await opponent.getByText("Máy bạn đã vào · chờ điện thoại").waitFor();
  await guest.page.goto("about:blank");
  await opponent.getByText("Mất kết nối").waitFor();
  await guest.page.goBack();
  await opponent.getByText("Máy bạn đã vào · chờ điện thoại").waitFor();
  const one = await openPhone(owner.pair, { name: "An", sensors: false });
  const two = await openPhone(guest.pair, { name: "Bình", sensors: false });
  await opponent.getByText(/Bình/).waitFor();
  await two.page.goto("about:blank");
  await opponent.getByText("Mất kết nối").waitFor();
  await two.page.goBack();
  await opponent.getByText(/Bình/).waitFor();
  await readyButtons(one.page);
  await readyButtons(two.page);
  for (const value of [3, 2]) {
    await Promise.all([
      ...[owner, guest].map(({ page }) =>
        page.getByRole("heading", { name: `Bắt đầu trong ${value}` }).waitFor(),
      ),
      ...[one, two].map(({ page }) =>
        page
          .getByText(String(value), { exact: true })
          .and(page.locator(".countdown"))
          .waitFor(),
      ),
    ]);
  }
  await two.page.click("[data-act=ready]");
  await Promise.all(
    [owner, guest].map(({ page }) => page.locator(".lobby").waitFor()),
  );
  await readyButtons(two.page);
  await Promise.all(
    [one, two].map(({ page }) =>
      page
        .getByText("1", { exact: true })
        .and(page.locator(".countdown"))
        .waitFor(),
    ),
  );
  await owner.page.waitForSelector(".hit-cue.ready");
  await one.page.click("[data-swing=forehand]");
  for (const screen of [owner, guest])
    await screen.page.waitForFunction(
      () => document.querySelector('[data-points="0"]')?.textContent === "1",
    );
  await returnToRoom(owner.page);
  await guest.page.waitForSelector(".lobby:visible");
  expect([...owner.errors, ...guest.errors]).toEqual([]);
});

test("joining an unavailable screen through the directory explains that the room closed", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByLabel("Mã để vào").fill("0000");
  await page.locator(".join-code button").click();
  await page.locator(".notice").getByText("Phòng đã đóng.").waitFor();
});
