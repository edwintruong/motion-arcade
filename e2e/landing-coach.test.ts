import { afterAll, afterEach, expect, test } from "vitest";
import { closeBrowser, closePages, newContext } from "./helpers";
import { BASE, PROD_BASE } from "./server";

afterEach(closePages);
afterAll(closeBrowser);

test("desktop coach displays four steps and can jump, pause and resume", async () => {
  const page = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  const coach = page.getByRole("region", {
    name: "Hướng dẫn chơi bằng hình ảnh",
  });
  await coach.locator("canvas").waitFor();
  expect(await coach.getByRole("button", { name: /^Bước / }).count()).toBe(4);
  const caption = coach.locator('[aria-live="polite"]');
  await coach.getByRole("button", { name: "Bước 3" }).click();
  expect(await caption.textContent()).toBe("Cầm điện thoại như cầm vợt.");
  expect(
    await coach
      .getByRole("button", { name: "Bước 3" })
      .getAttribute("aria-current"),
  ).toBe("step");
  await coach.getByRole("button", { name: "Tạm dừng" }).click();
  await page.waitForTimeout(3400);
  expect(await caption.textContent()).toBe("Cầm điện thoại như cầm vợt.");
  await coach.getByRole("button", { name: "Chạy tiếp" }).click();
  await coach.getByRole("button", { name: "Tạm dừng" }).waitFor();
  await caption.getByText("Vung tay để đánh.").waitFor();
});

test("touch landing has no coach and does not request its 3D bundle", async () => {
  const context = await newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const modules: string[] = [];
  page.on("request", (request) => {
    if (/\/assets\/(landing-coach|characters|host)-/.test(request.url()))
      modules.push(request.url());
  });
  await page.goto(PROD_BASE);
  await page.getByLabel("Mã để vào").waitFor();
  await page.getByText("Quét QR trên màn hình máy tính").waitFor();
  expect(await page.locator("canvas").count()).toBe(0);
  expect(await page.getByRole("button", { name: /^Bước / }).count()).toBe(0);
  expect(modules).toEqual([]);
});

test("a narrow desktop keeps the room form ahead of the coach", async () => {
  const page = await (
    await newContext({ viewport: { width: 860, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  const create = page.locator("[data-play]").last();
  await create.waitFor();
  const viewport = page.locator(".coach-viewport");
  await viewport.waitFor();
  const first = (await create.boundingBox())!;
  const second = (await viewport.boundingBox())!;
  expect(second.y).toBeGreaterThan(first.y + first.height);
});

test("landing actions stay usable when WebGL is unavailable", async () => {
  const page = await (await newContext()).newPage();
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: unknown,
    ) {
      if (type.startsWith("webgl")) return null;
      return original.call(this, type, options);
    } as typeof original;
  });
  await page.goto(BASE);
  await page.locator(".landing-coach").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /^Ngồi cạnh nhau/ }).click();
  await page.locator(".pair-card").waitFor();
});

test("reduced motion shows still steps and reacts to preference changes", async () => {
  const context = await newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.goto(BASE);
  const coach = page.locator(".landing-coach");
  await coach.locator("canvas").waitFor();
  await coach.getByRole("button", { name: "Bước 1" }).waitFor();
  expect(await coach.locator(".coach-pause").isVisible()).toBe(false);
  await page.waitForTimeout(3500);
  expect(await coach.locator(".coach-caption").textContent()).toBe(
    "Mở trang trên máy tính.",
  );
  await coach.getByRole("button", { name: "Bước 4" }).click();
  expect(await coach.locator(".coach-caption").textContent()).toBe(
    "Vung tay để đánh.",
  );
  expect(
    await coach
      .getByRole("button", { name: "Bước 4" })
      .getAttribute("aria-current"),
  ).toBe("step");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await coach.getByRole("button", { name: "Tạm dừng" }).waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await coach.locator(".coach-pause").waitFor({ state: "hidden" });
});

test("an offscreen coach resumes where it stopped and releases its canvas on room entry", async () => {
  const page = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  const coach = page.locator(".landing-coach");
  await coach.locator("canvas").waitFor();
  const caption = coach.locator(".coach-caption");
  await coach.getByRole("button", { name: "Bước 1" }).click();
  await page.locator(".directory").evaluate((el) => {
    const spacer = document.createElement("div");
    spacer.style.height = "1100px";
    el.append(spacer);
    el.scrollTop = el.scrollHeight;
  });
  await page.waitForTimeout(3400);
  expect(await caption.textContent()).toBe("Mở trang trên máy tính.");
  await page.locator(".directory").evaluate((el) => {
    el.scrollTop = 0;
  });
  await caption.getByText("Quét QR bằng điện thoại.").waitFor();
  let allowNavigation!: () => void;
  const gate = new Promise<void>((resolve) => {
    allowNavigation = resolve;
  });
  await page.route(
    (url) => url.searchParams.get("role") === "host",
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  let canvasReleased = false;
  await page.exposeFunction("reportCoachCanvasReleased", () => {
    canvasReleased = true;
  });
  await coach.locator("canvas").evaluate((canvas) => {
    const observer = new MutationObserver(() => {
      if (canvas.isConnected || !document.querySelector(".directory")) return;
      observer.disconnect();
      void (
        window as Window & { reportCoachCanvasReleased?: () => Promise<void> }
      ).reportCoachCanvasReleased?.();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  try {
    await page
      .getByRole("button", { name: /^Ngồi cạnh nhau/ })
      .evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(() => canvasReleased, { timeout: 10000 }).toBe(true);
  } finally {
    allowNavigation();
  }
  await page.locator(".pair-card").waitFor();
});

test("looking at a way to play retells the lesson for it", async () => {
  const page = await (
    await newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  await page.goto(BASE);
  const coach = page.getByRole("region", {
    name: "Hướng dẫn chơi bằng hình ảnh",
  });
  await coach.locator("canvas").waitFor();
  const caption = coach.locator('[aria-live="polite"]');
  await page.getByRole("button", { name: /^Chơi với bạn ở xa/ }).hover();
  await caption.getByText("Chọn Chơi với bạn ở xa trên máy tính.").waitFor();
  expect(await coach.getByRole("button", { name: /^Bước / }).count()).toBe(5);
  await coach.getByRole("button", { name: "Bước 2" }).click();
  expect(await caption.textContent()).toBe("Gửi link mời cho bạn ở nơi khác.");
  await page.getByRole("button", { name: /^Ngồi cạnh nhau/ }).focus();
  await caption.getByText("Chọn Ngồi cạnh nhau trên máy tính.").waitFor();
  expect(await coach.getByRole("button", { name: /^Bước / }).count()).toBe(4);
  await coach.getByRole("button", { name: "Tạm dừng" }).waitFor();
});
