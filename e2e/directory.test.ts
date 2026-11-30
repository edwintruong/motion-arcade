import { afterAll, afterEach, expect, test } from "vitest";
import { BASE } from "./server";
import {
  newContext,
  closePages,
  closeBrowser,
  returnToRoom,
  chooseCharacter,
  openHost,
  readyButtons,
  shot,
} from "./helpers";
afterEach(closePages);
afterAll(closeBrowser);
test("a guest creates a named shared-screen room with one common phone link", async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByText("Tùy chọn").click();
  await page.getByLabel("Tên phòng").fill("Vườn cuối tuần");
  await page
    .getByRole("button", { name: "Chơi trên màn hình này", exact: true })
    .click();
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
  const code = (await owner.locator(".friend-code").textContent())!.slice(-4);
  await guest.goto(`${BASE}/?role=host&join=${code}`);
  await guest.waitForSelector('.pairing a[href*="pair="]');
  expect(await owner.locator(".seat-status strong").allTextContents()).toEqual([
    "Đang chờ người chơi…",
    "Máy bạn đã vào · chờ điện thoại",
  ]);
  expect(await guest.locator(".code").textContent()).not.toBe(
    await owner.locator(".code").textContent(),
  );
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
    await ctx.addInitScript(
      (name) => localStorage.setItem("guest-name", JSON.stringify(name)),
      host === owner ? "An" : "Bình",
    );
    await phone.goto((await host.locator(".pairing a").getAttribute("href"))!);
    await chooseCharacter(phone);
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
  await returnToRoom(owner);
  await owner.waitForSelector(".lobby:visible");
  await guest.waitForSelector(".lobby:visible");
  for (const phone of phones)
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
  await owner.waitForSelector(".game:visible");
  await guest.waitForSelector(".game:visible");
  await returnToRoom(owner);
  await owner.click("[data-act=leave-room]");
  await guest.waitForSelector(".directory");
  expect(await guest.locator(".notice").textContent()).toContain("đóng phòng");
  await phones[1]!.waitForSelector(".room-error:visible");
});

test("help opens on request and support stays optional", async () => {
  const context = await newContext(),
    page = await context.newPage();
  await page.goto(BASE);
  expect(await page.locator("dialog[open]").count()).toBe(0);
  await page.getByRole("button", { name: "Cách chơi", exact: true }).click();
  expect(await page.locator("dialog").textContent()).toContain("iPhone");
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Góp ý và mời cà phê" }).click();
  expect(await page.locator("dialog").textContent()).toContain("102877795196");
  expect(await page.locator("dialog").textContent()).toContain(
    "lời góp ý trong nội dung chuyển khoản",
  );
  expect(await page.locator("dialog").textContent()).toContain(
    "mời nhà phát triển một ly cà phê",
  );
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
  phone.page.once("dialog", (dialog) => dialog.accept());
  await phone.page.click("[data-act=leave-room]");
  await phone.page.waitForSelector(".directory");
  await phone.page.goto(`${BASE}/?role=controller&code=${second.code}`);
  await phone.page.waitForSelector(".controller-settings:visible");
  expect(await phone.page.locator(".identity").textContent()).toContain(
    second.code,
  );
});

test("a public room disappears when the host goes away and returns when it reconnects", async () => {
  const host = await openHost();
  const other = await openHost();
  const context = await newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 780 },
  });
  const phone = await context.newPage();
  await phone.goto(BASE);
  const listing = phone.locator(".room-card").filter({ hasText: host.code });
  await listing.waitFor();
  const secondListing = phone
    .locator(".room-card")
    .filter({ hasText: other.code });
  await secondListing.waitFor();
  expect(await listing.locator("h3").textContent()).not.toEqual(
    await secondListing.locator("h3").textContent(),
  );
  expect(await listing.textContent()).toContain("Vừa tạo");
  expect(await phone.locator(".create-room").count()).toBe(0);
  expect(
    (await listing.boundingBox())!.y + (await listing.boundingBox())!.height,
  ).toBeLessThan(780);
  await host.page.goto("about:blank");
  await listing.waitFor({ state: "detached", timeout: 4000 });
  await host.page.goBack();
  await listing.waitFor();
});

test("both screens can see and cancel the countdown before the first serve", async () => {
  const host = await openHost();
  const { openPhone } = await import("./helpers");
  const phone = await openPhone(host.code, { sensors: false });
  await host.page.click("[data-mode=practice]");
  await readyButtons(phone.page);
  await phone.page.locator(".countdown:visible").waitFor();
  await host.page.locator(".paused:visible").waitFor();
  await shot(phone.page, "phone-countdown");
  await shot(host.page, "host-countdown");
  await phone.page.click("[data-act=ready]");
  await host.page.waitForSelector(".lobby:visible");
  await phone.page
    .getByRole("button", { name: "Sẵn sàng", exact: true })
    .waitFor();
});

test("the first desktop screen lists rooms and creates a default court with one click", async () => {
  const existing = await openHost();
  const context = await newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.goto(BASE);
  const listing = page.locator(".room-card").filter({ hasText: existing.code });
  await listing.waitFor();
  expect(await listing.getByRole("button", { name: "Vào phòng" }).count()).toBe(
    0,
  );
  expect(await listing.textContent()).toContain(
    "Dùng điện thoại để vào phòng này.",
  );
  const box = (await listing.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(720);
  await page.getByLabel("Mã để vào").fill("12345678");
  await page.locator(".join-code button").click();
  expect(await page.locator(".notice").textContent()).toContain(
    "Mã này dành cho điện thoại",
  );
  await page.getByRole("button", { name: "Chơi trên màn hình này" }).click();
  await page.waitForSelector(".code");
  expect(await page.locator(".seat-status strong").allTextContents()).toEqual([
    "Đang chờ người chơi…",
    "Đang chờ người chơi…",
  ]);
});

test("the first phone can switch from waiting to solo, then a second phone restores shared play", async () => {
  const { openPhone } = await import("./helpers");
  const host = await openHost();
  const first = await openPhone(host.code, { sensors: false, name: "An" });
  await readyButtons(first.page);
  await host.page
    .locator(".status")
    .getByText("Chờ người chơi 2", { exact: false })
    .waitFor();
  await first.page
    .locator(".readiness")
    .getByText("Chờ người chơi 2", { exact: false })
    .waitFor();
  await first.page
    .getByRole("button", { name: "Chơi với máy", exact: true })
    .click();
  await first.page
    .locator(".current-mode")
    .getByText("Đấu với máy (Vừa)", { exact: false })
    .waitFor();
  await first.page
    .getByRole("button", { name: "Sẵn sàng", exact: true })
    .waitFor();
  expect(
    await host.page
      .locator("[data-mode=ai][data-level=normal]")
      .getAttribute("aria-pressed"),
  ).toBe("true");

  const second = await openPhone(host.code, { sensors: false, name: "Bình" });
  await first.page
    .locator(".current-mode")
    .getByText("Hai người", { exact: false })
    .waitFor();
  expect(await second.page.locator(".current-mode").textContent()).toContain(
    "Hai người",
  );
  expect(await host.page.locator("[data-mode=practice]").isVisible()).toBe(
    false,
  );
  expect(await first.page.locator("[data-mode=ai]").first().isVisible()).toBe(
    false,
  );
});

test("a ready phone shows the reconnect countdown and locks setup while its screen is away", async () => {
  const { openPhone } = await import("./helpers");
  const host = await openHost();
  const phone = await openPhone(host.code, { sensors: false });
  await readyButtons(phone.page);
  await host.page.goto("about:blank");
  const offline = phone.page.locator(".host-offline");
  await offline.waitFor();
  expect(await offline.textContent()).toMatch(
    /Máy tính mất kết nối.*Đang giữ chỗ [01]:\d\d/,
  );
  expect(await phone.page.locator("[data-act=ready]").isVisible()).toBe(false);
  await host.page.goBack();
  await offline.waitFor({ state: "hidden" });
  await phone.page
    .getByRole("button", { name: "Sẵn sàng", exact: true })
    .waitFor();
});
