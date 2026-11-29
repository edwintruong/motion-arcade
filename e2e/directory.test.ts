import { afterAll, afterEach, expect, test } from "vitest";
import { BASE } from "./server";
import { newContext, closePages, closeBrowser } from "./helpers";
afterEach(closePages);
afterAll(closeBrowser);
test("a guest creates a named shared-screen room with one common phone link", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByLabel("Tên của bạn").fill("An");
  await page.getByRole("button", { name: "Vào vườn" }).click();
  await page.getByRole("button", { name: "Bỏ qua" }).click();
  await page.getByLabel("Tên phòng").fill("Vườn cuối tuần");
  await page.getByRole("button", { name: "Tạo phòng", exact: true }).click();
  await page.waitForSelector(".code");
  expect(await page.locator(".pairing img").count()).toBe(1);
  const link = await page.locator(".pairing a").getAttribute("href");
  expect(link).not.toContain("slot=");
  expect(await page.locator(".room-title").textContent()).toContain(
    "Vườn cuối tuần",
  );
});

test("two screens pair private controllers, return to the same room and close together", async () => {
  const ownerContext = await newContext(),
    guestContext = await newContext();
  await ownerContext.addInitScript(() =>
    localStorage.setItem("guest-name", JSON.stringify("An")),
  );
  await guestContext.addInitScript(() =>
    localStorage.setItem("guest-name", JSON.stringify("Bình")),
  );
  const owner = await ownerContext.newPage(),
    guest = await guestContext.newPage();
  await owner.goto(
    `${BASE}/?role=host&roomName=Hai+máy&mode=online&visibility=private`,
  );
  await owner.waitForSelector('.pairing a[href*="pair="]');
  const code = await owner.locator(".code").textContent();
  await guest.goto(`${BASE}/?role=host&join=${code}`);
  await guest.waitForSelector('.pairing a[href*="pair="]');
  await owner.waitForFunction(() =>
    document.querySelector(".online-status")?.textContent?.includes("Bình"),
  );
  expect(await owner.locator(".online-status").isVisible()).toBe(true);
  expect(await guest.locator(".code").textContent()).toBe(code);
  const phones = [];
  for (const host of [owner, guest]) {
    const ctx = await newContext(),
      phone = await ctx.newPage();
    await ctx.addInitScript(() =>
      localStorage.setItem(
        "controller-profile",
        JSON.stringify({
          name: "Tên cũ",
          character: "aiko",
          leftHanded: true,
          sensitivity: 1.4,
        }),
      ),
    );
    await phone.goto((await host.locator(".pairing a").getAttribute("href"))!);
    await phone.click("[data-act=buttons]");
    await phone.click("[data-swing=forehand]");
    await phone.click("[data-act=ready]");
    expect(
      await phone.evaluate(() =>
        JSON.parse(localStorage.getItem("controller-profile")!),
      ),
    ).toMatchObject({ leftHanded: true, sensitivity: 1.4 });
    phones.push(phone);
  }
  await owner.waitForSelector(".game:visible");
  await guest.waitForSelector(".game:visible");
  expect(await phones[0]!.locator(".identity").textContent()).toContain("An");
  expect(await phones[1]!.locator(".identity").textContent()).toContain("Bình");
  await owner.locator(".topbar [data-act=menu]").click();
  await owner.waitForSelector(".lobby:visible");
  await guest.waitForSelector(".lobby:visible");
  for (const phone of phones)
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
  await owner.waitForSelector(".game:visible");
  await guest.waitForSelector(".game:visible");
  await owner.locator(".topbar [data-act=menu]").click();
  await owner.click("[data-act=leave-room]");
  await guest.waitForSelector(".directory");
  expect(await guest.locator(".notice").textContent()).toContain("đóng phòng");
  await phones[1]!.waitForSelector(".directory");
});

test("help can be skipped and reopened and support stays optional", async () => {
  const context = await newContext(),
    page = await context.newPage();
  await page.goto(BASE);
  await page.getByLabel("Tên của bạn").fill("Bình");
  await page.getByText("Vào vườn", { exact: true }).click();
  await page.getByRole("button", { name: "Bỏ qua" }).click();
  await page.reload();
  expect(await page.locator("dialog[open]").count()).toBe(0);
  await page.getByRole("button", { name: "Cách chơi", exact: true }).click();
  expect(await page.locator("dialog").textContent()).toContain("iPhone");
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Ủng hộ nhà phát triển" }).click();
  expect(await page.locator("dialog").textContent()).toContain("102877795196");
  expect(await page.locator("dialog").textContent()).toContain(
    "Hoàn toàn tùy chọn",
  );
});

test("a paired phone must leave explicitly before following another room link", async () => {
  const { openHost, openPhone } = await import("./helpers");
  const first = await openHost(),
    second = await openHost();
  const phone = await openPhone(first.code, { sensors: false });
  await phone.page.goto(`${BASE}/?role=controller&code=${second.code}`);
  await phone.page.waitForSelector(".controller-settings:visible");
  expect(await phone.page.locator(".identity").textContent()).toContain(
    first.code,
  );
  await phone.page.click("[data-act=leave-room]");
  await phone.page.waitForSelector(".directory");
  await phone.page.goto(`${BASE}/?role=controller&code=${second.code}`);
  await phone.page.waitForSelector(".controller-settings:visible");
  expect(await phone.page.locator(".identity").textContent()).toContain(
    second.code,
  );
});
