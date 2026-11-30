import { afterAll, afterEach, expect, test } from "vitest";
import type { Page } from "playwright";
import { BASE } from "./server";
import {
  closeBrowser,
  closePages,
  newContext,
  openHost,
  openPhone,
  readyButtons,
  returnToRoom,
} from "./helpers";

afterEach(closePages);
afterAll(closeBrowser);

/** The checklist as marks: ✓ done, ● current, ○ to do. */
async function marks(page: Page) {
  return (await page.locator(".room-steps .mark").allTextContents()).join("");
}
async function waitMarks(page: Page, expected: string) {
  for (let i = 0; i < 100; i++) {
    if ((await marks(page)) === expected) return;
    await page.waitForTimeout(100);
  }
  expect(await marks(page)).toBe(expected);
}

async function pairPhone(host: Page, name: string) {
  const context = await newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  await context.addInitScript(
    (n) => localStorage.setItem("guest-name", JSON.stringify(n)),
    name,
  );
  const page = await context.newPage();
  await page.goto((await host.locator(".pairing a").getAttribute("href"))!);
  await page.waitForSelector("[data-act=buttons]:visible");
  return page;
}

test("an invite link copied on one computer brings a friend's computer straight into the room", async () => {
  const context = await newContext({ viewport: { width: 1280, height: 720 } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const owner = await context.newPage();
  await owner.goto(BASE);
  await owner.getByRole("button", { name: /^Chơi với bạn ở xa/ }).click();
  const invite = owner.getByRole("region", { name: "Mời bạn" });
  await invite.waitFor();
  expect(await owner.locator(".manual-code .code").isVisible()).toBe(false);
  expect(await owner.locator(".pairing img").isVisible()).toBe(true);
  await owner.getByText("Không quét được? Nhập mã").click();
  expect(await owner.locator(".manual-code .code").textContent()).toMatch(
    /^\w{8}$/,
  );
  await invite.getByRole("button", { name: "Sao chép link mời" }).click();
  await invite.getByText("Đã sao chép").waitFor();
  const link = await owner.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\?join=\w{4}$/);

  const friend = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await friend.goto(link);
  await friend.waitForSelector('.pairing a[href*="pair="]', {
    state: "attached",
  });
  expect(await friend.getByRole("region", { name: "Mời bạn" }).count()).toBe(0);

  const phones = [
    await pairPhone(owner, "An"),
    await pairPhone(friend, "Bình"),
  ];
  for (const phone of phones) await readyButtons(phone);
  await owner.waitForSelector(".game:visible");
  await friend.waitForSelector(".game:visible");
});

test("an invite opened on a phone says to open it on a computer", async () => {
  const owner = await openHost("&mode=online");
  const page = await (
    await newContext({
      viewport: { width: 390, height: 780 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage();
  await page.goto(`${BASE}/?join=${owner.code}`);
  await page
    .getByRole("heading", { name: "Mở link này trên máy tính" })
    .waitFor();
  await page.getByRole("link", { name: "Về trang chính" }).waitFor();
});

test("an invite to a closed room says only that it has closed", async () => {
  const owner = await openHost("&mode=online");
  await owner.page.click("[data-act=leave-room]");
  await owner.page.waitForSelector(".directory");
  const friend = await (await newContext()).newPage();
  await friend.goto(`${BASE}/?join=${owner.code}`);
  await friend.waitForSelector(".directory");
  expect(await friend.locator(".notice").textContent()).toBe(
    "Phòng này đã đóng. Hãy xin bạn link mới, hoặc tự tạo phòng.",
  );
  const phone = await (
    await newContext({
      viewport: { width: 390, height: 780 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage();
  await phone.goto(`${BASE}/?role=controller&code=${owner.code}`);
  const error = phone.locator(".room-error");
  await error.waitFor();
  expect(await error.locator("h2").textContent()).toBe("Phòng đã đóng");
  expect(await error.locator("p").textContent()).not.toContain("mã không đúng");
});

test("the owner plays the computer while waiting; a friend arriving mid-match plays after it", async () => {
  const owner = await openHost("&mode=online");
  const phone = await pairPhone(owner.page, "An");
  await owner.page
    .getByRole("button", { name: "Chưa thấy bạn? Đánh với máy trong lúc chờ" })
    .click();
  await owner.page.locator(".solo-waiting").waitFor();
  await readyButtons(phone);
  await owner.page.waitForSelector(".game:visible");

  const friend = await openHost(`&join=${owner.code}`);
  await friend.page
    .locator(".seat-status strong")
    .getByText("Đang đánh với máy · chờ chút")
    .waitFor();
  await friend.page
    .locator(".room-steps")
    .getByText("Chủ phòng đang đánh với máy · chờ chút")
    .waitFor();
  const banner = owner.page.locator(".friend-banner");
  await banner.waitFor();
  expect(await banner.textContent()).toContain("sau trận này");
  expect(await owner.page.isVisible(".game")).toBe(true);
  await banner.getByRole("button", { name: /^Dừng để đấu với/ }).click();
  await owner.page.waitForSelector(".lobby:visible");
  await waitMarks(owner.page, "✓✓●○");
  await friend.page
    .locator(".room-steps")
    .getByText("Chờ An sẵn sàng → bắt đầu")
    .waitFor();
});

test("each way to play ticks its own checklist as the room fills", async () => {
  // Playing the computer.
  const solo = await openHost("&play=ai");
  await waitMarks(solo.page, "●○");
  const soloPhone = await openPhone(solo.code, { sensors: false });
  await waitMarks(solo.page, "✓●");
  await readyButtons(soloPhone.page);
  await solo.page.waitForSelector(".game:visible");
  await solo.page.context().close();

  // Side by side.
  const together = await openHost();
  await waitMarks(together.page, "●○○");
  const first = await openPhone(together.code, { sensors: false });
  await waitMarks(together.page, "✓●○");
  await readyButtons(first.page);
  await first.page
    .locator(".readiness")
    .getByText("Chờ người chơi 2 quét QR.")
    .waitFor();
  const second = await openPhone(together.code, { sensors: false });
  await waitMarks(together.page, "✓✓●");
  await second.context.close();
  await waitMarks(together.page, "✓●○");
  await together.page.context().close();

  // Far apart: owner and invited screen.
  const owner = await openHost("&mode=online");
  await waitMarks(owner.page, "●○○○");
  const ownPhone = await pairPhone(owner.page, "An");
  await waitMarks(owner.page, "✓●○○");
  expect(
    await owner.page
      .locator(".room-steps .current")
      .getByRole("button", { name: "Sao chép link" })
      .count(),
  ).toBe(1);
  const friend = await openHost(`&join=${owner.code}`);
  await waitMarks(owner.page, "✓✓●○");
  await waitMarks(friend.page, "●○○");
  const friendPhone = await pairPhone(friend.page, "Bình");
  await waitMarks(owner.page, "✓✓✓●");
  await waitMarks(friend.page, "✓●○");
  await readyButtons(ownPhone);
  await ownPhone
    .locator(".readiness")
    .getByText("Chờ Bình sẵn sàng.")
    .waitFor();
  await waitMarks(friend.page, "✓●○");
  await readyButtons(friendPhone);
  await owner.page.waitForSelector(".game:visible");
});

test("the landing lesson shows the whole script beside the picture, marking the scene playing", async () => {
  const page = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  const coach = page.getByRole("region", {
    name: "Hướng dẫn chơi bằng hình ảnh",
  });
  await coach.locator("canvas").waitFor();
  const lines = coach.locator(".coach-dot");
  expect(await lines.allInnerTexts()).toEqual([
    "1\nMở trang trên máy tính.",
    "2\nQuét QR bằng điện thoại.",
    "3\nCầm điện thoại như cầm vợt.",
    "4\nVung tay để đánh.",
  ]);
  for (const line of await lines.all())
    expect(await line.isVisible()).toBe(true);
  const picture = (await coach.locator("canvas").boundingBox())!;
  const script = (await lines.first().boundingBox())!;
  expect(script.x).toBeGreaterThanOrEqual(picture.x + picture.width - 1);
  await coach.getByRole("button", { name: "Bước 3:" }).click();
  expect(await lines.nth(2).getAttribute("aria-current")).toBe("step");
});

test("inside a room the lesson stays beside the QR until play starts", async () => {
  const host = await openHost("&play=ai");
  const coach = host.page.locator(".room-coach");
  await coach.locator("canvas").waitFor();
  expect(await coach.locator(".coach-dot").allInnerTexts()).toEqual([
    "1\nQuét QR bằng điện thoại.",
    "2\nCầm điện thoại như cầm vợt.",
    "3\nVung tay để đánh với máy.",
  ]);
  const qr = host.page.locator(".pairing img");
  const before = (await qr.boundingBox())!.width;
  const phone = await openPhone(host.code, { sensors: false });
  await host.page.locator(".lobby.phone-in").waitFor();
  expect((await qr.boundingBox())!.width).toBeLessThan(before);
  expect(await coach.isVisible()).toBe(true);
  const box = (await coach.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(720);
  await readyButtons(phone.page);
  await host.page.waitForSelector(".game:visible");
  expect(await coach.isVisible()).toBe(false);
});

test("practising alone: pick it on the phone before swinging, and a swing readies again after switching", async () => {
  const host = await openHost("&play=ai");
  expect(await host.page.isDisabled("[data-mode=practice]")).toBe(false);
  const phone = await openPhone(host.code, { sensors: false });
  await phone.page.click("[data-act=buttons]");
  await phone.page.click("[data-solo=practice]");
  await phone.page
    .locator(".current-mode")
    .getByText("Tự tập", { exact: false })
    .waitFor();
  expect(
    await host.page
      .locator("[data-mode=practice]")
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await phone.page.click("[data-swing=forehand]");
  await host.page.waitForSelector(".game:visible");
  await returnToRoom(host.page);
  await host.page.click("[data-mode=ai]:not([data-level])");
  await phone.page
    .locator(".current-mode")
    .getByText("Đấu với máy", { exact: false })
    .waitFor();
  await phone.page.click("[data-swing=forehand]");
  await host.page.waitForSelector(".game:visible");
});
