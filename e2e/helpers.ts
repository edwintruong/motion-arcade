import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright";
import { BASE } from "./server";

let browser: Browser | undefined;

export async function launch() {
  const hardware = process.env.E2E_HARDWARE_GL === "1";
  browser ??= await chromium.launch({
    headless: !hardware,
    args: hardware
      ? [
          "--use-gl=angle",
          "--use-angle=gl",
          "--ignore-gpu-blocklist",
          "--enable-gpu",
          "--disable-software-rasterizer",
        ]
      : [
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
          "--ignore-gpu-blocklist",
        ],
  });
  return browser;
}

const contexts: BrowserContext[] = [];

/** A fresh browser profile, closed again by `closePages`. */
export async function newContext(
  options: Parameters<Browser["newContext"]>[0] = {},
) {
  const context = await (await launch()).newContext(options);
  await context.addInitScript(() => {
    if (new URLSearchParams(location.search).has("role")) {
      if (!localStorage.getItem("guest-name"))
        localStorage.setItem("guest-name", JSON.stringify("Người chơi"));
      localStorage.setItem("guide-seen-controller", "true");
      localStorage.setItem("guide-seen-host", "true");
    }
  });
  contexts.push(context);
  return context;
}

/** Every open page runs a 3D render loop; leaving them open starves later tests. */
export async function closePages() {
  await Promise.all(contexts.splice(0).map((c) => c.close()));
}

export async function closeBrowser() {
  await browser?.close();
  browser = undefined;
}

/** A computer showing the game. Resolves once it has a room code. */
export async function openHost(query = "") {
  const context = await newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?role=host${query}`);
  const owner = query.includes("mode=online");
  const online = owner || query.includes("join=");
  await page.waitForSelector(owner ? ".invite-code b" : ".code", {
    state: "attached",
  });
  const pair = (await page.textContent(".code"))!;
  const code = owner
    ? (await page.textContent(".invite-code b"))!
    : online
      ? query.match(/join=(\w{4})/)![1]!
      : pair;
  return { page, code, pair, errors, context };
}

/** A phone: joins the room and turns on its (simulated) motion sensors. */
export async function openPhone(
  code: string,
  options: { sensors?: boolean; ready?: boolean; name?: string } = {},
) {
  const context = await newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/?role=controller`);
  if (options.name) await page.fill("input[name=guest]", options.name);
  await page.fill("input[name=code]", code);
  await page.click("form button");
  await page.waitForSelector("[data-act=enable]:visible");
  if (options.sensors ?? true) {
    await context.grantPermissions([
      "accelerometer",
      "gyroscope",
      "magnetometer",
    ]);
    await page.click("[data-act=enable]");
    await page.evaluate(() => {
      const sim = window as typeof window & {
        simAngles?: number[];
        simSwing?: boolean;
      };
      sim.simAngles = [0, 0, 0];
      setInterval(() => {
        const [alpha, beta, gamma] = sim.simAngles!;
        dispatchEvent(
          Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }),
        );
        if (!sim.simSwing)
          dispatchEvent(
            Object.assign(new Event("devicemotion"), {
              rotationRate: { alpha: 0, beta: 0, gamma: 0 },
              interval: 16,
            }),
          );
      }, 32);
    });
    // A real phone starts streaming orientation as soon as it is allowed to.
    await point(page, 0, 0, 0);
    await page.locator("[data-screen=play]").waitFor();
    if (options.ready ?? true) {
      await readySensors(page);
    }
  }
  return { page, context };
}

/** Holds the phone at the given device-orientation angles. */
export async function point(
  page: Page,
  alpha: number,
  beta: number,
  gamma: number,
  ms = 300,
) {
  await page.evaluate(
    async ([alpha, beta, gamma, ms]) => {
      (window as typeof window & { simAngles?: number[] }).simAngles = [
        alpha,
        beta,
        gamma,
      ];
      const end = performance.now() + ms;
      while (performance.now() < end) {
        dispatchEvent(
          Object.assign(new Event("deviceorientation"), { alpha, beta, gamma }),
        );
        await new Promise((r) => setTimeout(r, 16));
      }
    },
    [alpha, beta, gamma, ms],
  );
}

export type Axis = "left" | "right" | "up" | "down";

/**
 * Swings the phone: a bell curve of gyroscope readings, like a real
 * swing, with the phone held flat and pointing at the screen.
 * "left" moves the tip right-to-left (a right-hander's forehand).
 */
export async function swing(page: Page, direction: Axis = "left", peak = 900) {
  // Device axes with the phone flat: z is up, x is to the right.
  const axis = {
    left: [0, 0, 1],
    right: [0, 0, -1],
    up: [1, 0, 0],
    down: [-1, 0, 0],
  }[direction];
  await page.evaluate(
    async ([axis, peak]) => {
      const sim = window as typeof window & { simSwing?: boolean };
      sim.simSwing = true;
      const [x, y, z] = axis as number[];
      for (let t = 0; t <= 300; t += 16) {
        const u = (t - 150) / 50;
        const speed = (peak as number) * Math.exp(-0.5 * u * u);
        dispatchEvent(
          Object.assign(new Event("devicemotion"), {
            rotationRate: {
              beta: x * speed,
              gamma: y * speed,
              alpha: z * speed,
            },
            interval: 16,
          }),
        );
        await new Promise((r) => setTimeout(r, 16));
      }
      // The arm comes to rest before the next swing.
      for (let i = 0; i < 20; i++) {
        dispatchEvent(
          Object.assign(new Event("devicemotion"), {
            rotationRate: { alpha: 0, beta: 0, gamma: 0 },
            interval: 16,
          }),
        );
        await new Promise((r) => setTimeout(r, 16));
      }
      sim.simSwing = false;
    },
    [axis, peak] as const,
  );
}

export const SHOTS = process.env.E2E_SHOTS;
export async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** The first swing aims the phone and makes it ready; a cancelled one is confirmed again. */
export async function readySensors(page: Page) {
  await swing(page);
  const ready = page.locator("[data-act=ready]");
  await ready.waitFor();
  if ((await ready.textContent()) === "Sẵn sàng") await ready.click();
  await page.getByRole("button", { name: "Đã sẵn sàng · hủy" }).waitFor();
}

/** Opens the character grid and picks the first free character. */
export async function chooseCharacter(page: Page) {
  if (!(await page.isVisible(".character-grid")))
    await page.click("[data-act=change-character]");
  await page.locator("[data-character]:enabled").first().click();
}

export async function returnToRoom(page: Page) {
  await page.waitForSelector(".paused", { state: "hidden" });
  await page.click("[data-act=pause]");
  page.once("dialog", (dialog) => dialog.accept());
  await page.click("[data-act=menu]");
  await page.waitForSelector(".lobby:visible");
}

export async function readyButtons(page: Page) {
  if (await page.isVisible(".character-grid")) await chooseCharacter(page);
  if (await page.isVisible("[data-act=buttons]"))
    await page.click("[data-act=buttons]");
  if (await page.isVisible("[data-swing=forehand]"))
    await page.click("[data-swing=forehand]");
  if ((await page.textContent("[data-act=ready]")) === "Sẵn sàng")
    await page.click("[data-act=ready]");
  await page.getByRole("button", { name: "Đã sẵn sàng · hủy" }).waitFor();
}
