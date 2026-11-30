import { afterEach, afterAll, expect, test } from "vitest";
import {
  closePages,
  closeBrowser,
  newContext,
  openHost,
  readyButtons,
} from "./helpers";

afterEach(closePages);
afterAll(closeBrowser);

for (const online of [false, true]) {
  test(`phone character reservations follow players onto the ${online ? "online" : "shared"} court`, async () => {
    const owner = await openHost(online ? "&mode=online" : "");
    const guest = online ? await openHost(`&join=${owner.code}`) : owner;
    const phones = [];
    for (const [index, screen] of [owner, guest].entries()) {
      const context = await newContext({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 780 },
      });
      await context.addInitScript(() =>
        localStorage.setItem(
          "controller-profile",
          JSON.stringify({
            character: "bao",
            name: "An",
            leftHanded: false,
            sensitivity: 1,
          }),
        ),
      );
      const phone = await context.newPage();
      await phone.goto(
        (await screen.page.locator(".pair-card a").getAttribute("href"))!,
      );
      // The remembered character is given when free; another one otherwise.
      await phone.locator(".you-are").waitFor();
      const given = await phone.locator(".you-are b").textContent();
      if (index === 0) expect(given).toBe("Bảo");
      else expect(given).not.toBe("Bảo");
      await phone.click("[data-act=change-character]");
      await phone.waitForSelector(".character-grid:visible");
      expect(await phone.locator(".character-grid img").count()).toBe(6);
      expect(await phone.locator("[data-character=bao]").isDisabled()).toBe(
        index === 1,
      );
      expect(
        await phone
          .locator("[data-character=bao]")
          .getAttribute("aria-pressed"),
      ).toBe(String(index === 0));
      await phone.click(
        index === 0 ? "[data-character=bao]" : "[data-character=yuki]",
      );
      phones.push(phone);
    }
    for (const phone of phones) await readyButtons(phone);
    for (const host of new Set([owner, guest])) {
      await host.page.waitForSelector(
        ".game[data-near-character=bao][data-far-character=yuki]:visible",
      );
      expect(host.errors).toEqual([]);
    }
  });
}
