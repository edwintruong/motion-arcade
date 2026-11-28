import { afterAll, afterEach, expect, test } from "vitest";
import {
  closeBrowser,
  closePages,
  openHost,
  openPhone,
  point,
} from "./helpers";
afterEach(closePages);
afterAll(closeBrowser);
test("orientation alone is not a working racket; user can explicitly choose buttons", async () => {
  const host = await openHost();
  const phone = await openPhone(host.code, { sensors: false });
  await phone.page.click("[data-act=enable]");
  await point(phone.page, 0, 0, 0);
  await phone.page.waitForSelector("[data-act=buttons]:visible");
  expect(await phone.page.isVisible("[data-screen=play]")).toBe(false);
  await phone.page.click("[data-act=buttons]");
  await phone.page.waitForSelector("[data-swing=forehand]:visible");
});
