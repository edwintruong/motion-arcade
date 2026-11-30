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
  await host.page.waitForSelector("text=Quét QR để kết nối điện thoại");
  const phone = await openPhone(host.code, { sensors: false });
  await host.page.waitForFunction(() =>
    document
      .querySelector(".status")
      ?.textContent?.includes("đang chọn cách điều khiển"),
  );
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
  await page.waitForSelector("text=Phòng đã đóng");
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
  await phone.page.waitForFunction(() =>
    /Chưa nhận đủ|Chưa được cấp quyền/.test(
      document.querySelector(".sensor-help")?.textContent ?? "",
    ),
  );
  await phone.page.click("[data-act=buttons]");
  await phone.page.click("[data-swing=lob]");
  await phone.page.waitForSelector("text=Tốt lắm!");
  await host.page.click("[data-act=settings]");
  await host.page.waitForSelector("text=/Lốp · lực 60%/");
});

test("a first QR visit verifies the room before asking for a name; a returning player joins directly", async () => {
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
    link.searchParams.delete("roomName");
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
    const name = phone.getByRole("textbox", { name: "Tên của bạn" });
    expect(await name.evaluate((el) => document.activeElement === el)).toBe(
      true,
    );
    expect(await phone.isVisible("[name=code]")).toBe(false);
    expect(await phone.isVisible("[data-act=leave-room]")).toBe(false);
    expect(await phone.locator("dialog[open]").count()).toBe(0);
    await name.fill("Thảo");
    await phone.getByRole("heading", { name: "Sân An" }).waitFor();
    await phone.getByRole("button", { name: "Vào phòng" }).click();
    await phone.waitForSelector(".character-grid");
    phone.once("dialog", (dialog) => dialog.accept());
    await phone.click("[data-act=leave-room]");
    await phone.waitForSelector(".directory");
    await phone.goto(link.href);
    await phone.waitForSelector(".character-grid");
    expect(await phone.locator(".identity").textContent()).toContain("Thảo");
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
    await page.getByText("Dùng mã ghép cá nhân", { exact: false }).waitFor();
    expect(await page.getByRole("link", { name: "Về sảnh" }).isVisible()).toBe(
      true,
    );
    await page.goto(`${BASE}/?role=controller&pair=${host.pair}`);
    await page.getByRole("heading", { name: "Sân riêng" }).waitFor();
    await host.page.click("[data-act=leave-room]");
    await host.page.waitForSelector(".directory");
    await page.reload();
    await page.getByText("Phòng đã đóng.", { exact: false }).waitFor();
    await page.getByRole("link", { name: "Về sảnh" }).click();
    await page.waitForSelector(".directory");
  } finally {
    await context.close();
  }
});
