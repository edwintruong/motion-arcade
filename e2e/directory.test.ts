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
test("the landing offers three ways to play, each saying what it needs, without scrolling", async () => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1024, height: 600 },
  ]) {
    const page = await (await newContext({ viewport })).newPage();
    await page.goto(BASE);
    const choices = page.locator("[data-play]");
    expect(await choices.allTextContents()).toEqual([
      "Chơi với bạn ở xaCần: mỗi người 1 máy tính + 1 điện thoại",
      "Chơi với máyCần: 1 máy tính + 1 điện thoại",
      "Ngồi cạnh nhauCần: 1 máy tính + 2 điện thoại",
    ]);
    for (const box of await Promise.all(
      (await choices.all()).map((c) => c.boundingBox()),
    ))
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
    expect(await page.getByText("Tùy chọn").count()).toBe(0);
    await page
      .getByRole("region", { name: "Hướng dẫn chơi bằng hình ảnh" })
      .locator("canvas")
      .waitFor();
    await page
      .getByRole("button", { name: "Cách chơi", exact: true })
      .waitFor();
  }
});

test("sitting side by side makes a private room with one common phone link", async () => {
  const watcher = await (await newContext()).newPage();
  await watcher.goto(BASE);
  const page = await (await newContext()).newPage();
  await page.goto(BASE);
  await page.getByRole("button", { name: /^Ngồi cạnh nhau/ }).click();
  await page.waitForSelector(".code");
  expect(await page.locator(".pairing img").count()).toBe(1);
  const link = await page.locator(".pairing a").getAttribute("href");
  expect(link).not.toContain("slot=");
  expect(await page.locator(".seat-status strong").allTextContents()).toEqual([
    "Đang chờ người chơi…",
    "Đang chờ người chơi…",
  ]);
  const code = (await page.textContent(".code"))!;
  await watcher.waitForTimeout(500);
  expect(
    await watcher.locator(".room-card").filter({ hasText: code }).count(),
  ).toBe(0);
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
  await owner.goto(BASE);
  await owner.getByRole("button", { name: /^Chơi với bạn ở xa/ }).click();
  await owner.waitForSelector('.pairing a[href*="pair="]', {
    state: "attached",
  });
  const code = (await owner.locator(".invite-code b").textContent())!;
  await guest.goto(`${BASE}/?join=${code}`);
  await guest.waitForSelector('.pairing a[href*="pair="]', {
    state: "attached",
  });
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
    await readyButtons(phone);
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
  await page.getByRole("button", { name: "Xin được nhận góp ý" }).click();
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

test("an online room is listed only while its owner lets strangers in, and only while its screen is there", async () => {
  const host = await openHost("&mode=online");
  const other = await openHost("&mode=online");
  const page = await (await newContext()).newPage();
  await page.goto(BASE);
  const listing = page.locator(".room-card").filter({ hasText: host.code });
  await page.waitForTimeout(500);
  expect(await listing.count()).toBe(0);
  expect(await page.locator(".directory-rooms").isVisible()).toBe(false);
  await host.page.getByLabel("Cho người lạ vào").check();
  await other.page.getByLabel("Cho người lạ vào").check();
  await listing.waitFor();
  const secondListing = page
    .locator(".room-card")
    .filter({ hasText: other.code });
  await secondListing.waitFor();
  expect(await listing.locator("h3").textContent()).not.toEqual(
    await secondListing.locator("h3").textContent(),
  );
  expect(await listing.textContent()).toContain("Vừa tạo");
  await host.page.goto("about:blank");
  await listing.waitFor({ state: "detached", timeout: 4000 });
  await host.page.goBack();
  await listing.waitFor();
  await host.page.getByLabel("Cho người lạ vào").uncheck();
  await listing.waitFor({ state: "detached" });
});

test("a phone's landing has only the code box: no rooms to browse, nothing to create", async () => {
  await openHost();
  const page = await (
    await newContext({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 780 },
    })
  ).newPage();
  await page.goto(BASE);
  await page.getByLabel("Mã để vào").waitFor();
  await page.getByText("Quét QR trên màn hình máy tính").waitFor();
  expect(
    await page.locator(".room-card, [data-play], .directory-rooms").count(),
  ).toBe(0);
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

test("the code box takes a pasted invite link and turns away a phone's pairing code", async () => {
  const owner = await openHost("&mode=online");
  const page = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  await page.getByLabel("Mã để vào").fill("12345678");
  await page.locator(".join-code button").click();
  expect(await page.locator(".notice").textContent()).toContain(
    "dành cho điện thoại",
  );
  await page
    .getByLabel("Mã để vào")
    .fill(`https://example.test/?join=${owner.code.toLowerCase()}`);
  await page.locator(".join-code button").click();
  await page.waitForSelector('.pairing a[href*="pair="]', {
    state: "attached",
  });
  await owner.page
    .locator(".seat-status strong")
    .getByText("Máy bạn đã vào · chờ điện thoại")
    .waitFor();
});

test("playing the computer starts with one phone, and a second phone turns it into shared play", async () => {
  const { openPhone } = await import("./helpers");
  const host = await openHost("&play=ai");
  // Before any phone the screen already shows what will be played, and it can be changed.
  expect(
    await host.page
      .locator("[data-mode=ai][data-level=normal]")
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(await host.page.isEnabled("[data-mode=practice]")).toBe(true);
  const first = await openPhone(host.code, { sensors: false, name: "An" });
  expect(await first.page.locator(".current-mode").textContent()).toContain(
    "Đấu với máy (Vừa)",
  );
  expect(await first.page.locator("[data-mode]").count()).toBe(0);
  const second = await openPhone(host.code, { sensors: false, name: "Bình" });
  await first.page
    .locator(".current-mode")
    .getByText("Hai người", { exact: false })
    .waitFor();
  expect(await second.page.locator(".current-mode").textContent()).toContain(
    "Hai người",
  );
  await second.page.context().close();
  await readyButtons(first.page);
  await first.page
    .locator(".readiness")
    .getByText("Chờ người chơi 2", { exact: false })
    .waitFor();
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
