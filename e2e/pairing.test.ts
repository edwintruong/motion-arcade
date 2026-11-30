import { BASE } from "./server";
import { afterAll, afterEach, expect, test } from "vitest";
import {
  closeBrowser,
  closePages,
  launch,
  newContext,
  openHost,
  openPhone,
  point,
  shot,
  swing,
} from "./helpers";

afterEach(closePages);
afterAll(closeBrowser);

test("a phone pairs with the room code and the computer shows it connected", async () => {
  const host = await openHost();
  await host.page
    .locator(".room-steps .current")
    .getByText("Người chơi 1 quét QR")
    .waitFor();
  const phone = await openPhone(host.code, { sensors: false });
  await host.page.locator(".seat-status").getByText("✓ Đã vào").waitFor();
  expect(await phone.page.locator(".identity").textContent()).toContain(
    host.code,
  );
  expect(host.errors).toEqual([]);
});

test("a wrong room code shows an error and lets the player try again", async () => {
  const host = await openHost();
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(host.page.url().replace("role=host", "role=controller"));
  await page.fill("input[name=code]", host.code === "ZZZZ" ? "YYYY" : "ZZZZ");
  await page.click("form button");
  await page.getByRole("heading", { name: "Không tìm thấy phòng" }).waitFor();
  await page.getByRole("button", { name: "Nhập mã khác" }).click();
  await page.fill("input[name=code]", host.code.toLowerCase());
  await page.click("form button");
  await page.waitForSelector(`text=Đã kết nối phòng ${host.code}`);
});

test("the computer shows the phone's delay and data rate, and follows its orientation", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code);
  await point(phone.page, 40, 30, 10, 2200);
  await host.page.click("[data-act=settings]");
  const stats = await host.page.textContent(".phone .stats");
  const [, latency, rate] = stats!.match(/~(\d+) ms · (\d+) mẫu/)!;
  expect(Number(latency)).toBeLessThan(100);
  expect(Number(rate)).toBeGreaterThan(15);
  await shot(host.page, "03-lobby-paddle");
  expect(host.errors).toEqual([]);
});

test("swinging the phone shows one swing with its power on the computer", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code);
  await host.page.click("[data-act=settings]");
  await swing(phone.page, "left", 1100);
  await host.page.waitForSelector("text=/Thuận tay · lực \\d+%/");
  const hard = Number(
    (await host.page.textContent(".phone .swing"))!.match(/(\d+)%/)![1],
  );
  await swing(phone.page, "right", 500);
  await host.page.waitForSelector("text=/Trái tay · lực \\d+%/");
  const gentle = Number(
    (await host.page.textContent(".phone .swing"))!.match(/(\d+)%/)![1],
  );
  expect(hard).toBeGreaterThan(gentle + 30);
  expect(await phone.page.textContent(".readiness")).toContain(
    "Chờ người chơi 2",
  );
  await shot(host.page, "04-swing");
});

test("a device whose motion sensors cannot be used gets guidance and tap buttons instead of a blank screen", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { sensors: false });
  await phone.page.click("[data-act=enable]");
  await phone.page.locator(".why").getByText("nên đang dùng nút bấm").waitFor();
  await phone.page.click("[data-swing=lob]");
  await phone.page.getByRole("button", { name: "Đã sẵn sàng · hủy" }).waitFor();
  await host.page.click("[data-act=settings]");
  await host.page.waitForSelector("text=/Lốp · lực 60%/");
});

test("a first QR visit goes straight in with a numbered name, even on a slow connection; a name typed later is remembered", async () => {
  const host = await openHost("&roomName=Sân+An");
  const context = await (
    await launch()
  ).newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const phone = await context.newPage();
    const link = new URL(
      (await host.page.locator(".pair-card a").getAttribute("href"))!,
    );
    await phone.addInitScript(() => {
      window.WebSocket = class extends WebSocket {
        override set onopen(listener: WebSocket["onopen"]) {
          super.onopen =
            listener &&
            ((event) => {
              setTimeout(() => listener.call(this, event), 800);
            });
        }
      };
    });
    await phone.goto(link.href);
    await phone.getByText("Đang vào phòng…").waitFor();
    expect(await phone.isVisible("form")).toBe(false);
    await phone.locator(".you-are").waitFor();
    expect(await phone.locator(".identity").textContent()).toContain(
      "Người chơi 1",
    );
    expect(await phone.locator("dialog[open]").count()).toBe(0);
    await phone.locator(".profile-options summary").click();
    await phone.getByLabel("Tên người chơi").fill("Thảo");
    await phone.getByLabel("Tên người chơi").press("Enter");
    await phone.getByLabel("Tên người chơi").blur();
    await phone.locator(".identity").getByText("Thảo").waitFor();
    phone.once("dialog", (dialog) => dialog.accept());
    await phone.click("[data-act=leave-room]");
    await phone.waitForSelector(".directory");
    await phone.goto(link.href);
    await phone.locator(".you-are").waitFor();
    await phone.locator(".identity").getByText("Thảo").waitFor();
  } finally {
    await context.close();
  }
});

test("a fresh QR visitor gets a route back when the room is gone or needs a personal code", async () => {
  const host = await openHost("&mode=online&roomName=Sân+riêng");
  const context = await (
    await launch()
  ).newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto(`${BASE}/?role=controller&code=${host.code}`);
    await page
      .getByText("Quét QR trên máy tính của bạn", { exact: false })
      .waitFor();
    expect(
      await page.getByRole("link", { name: "Về trang chính" }).isVisible(),
    ).toBe(true);
    await page.goto(`${BASE}/?role=controller&pair=${host.pair}`);
    await page.locator(".you-are").waitFor();
    await host.page.click("[data-act=leave-room]");
    await host.page.waitForSelector(".directory");
    await page.reload();
    await page.getByRole("heading", { name: "Phòng đã đóng" }).waitFor();
    await page.getByRole("link", { name: "Về trang chính" }).click();
    await page.waitForSelector(".directory");
  } finally {
    await context.close();
  }
});
