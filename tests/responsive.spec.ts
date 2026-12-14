import { test, expect } from "@playwright/test";

const WIDTHS = [1920, 1440, 1280, 1024, 768, 430, 390, 375, 360, 320];
const ROUTES = ["/", "/login", "/app", "/app/wallet", "/app/receive", "/app/send", "/app/send/onchain", "/app/send/bank", "/app/swap", "/app/bills", "/app/activity", "/app/settings", "/app/statements", "/design", "/docs", "/admin", "/admin/circle/providers", "/admin/circle/tracking", "/admin/noah", "/admin/readiness", "/admin/statements", "/admin/receipts", "/admin/control-plane", "/admin/roles", "/admin/customer-balances"];

test.describe("responsive integrity", () => {
  for (const width of WIDTHS) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
      for (const route of ROUTES) {
        await page.goto(route);
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(metrics.scrollWidth, `${route} at ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 1);
      }
    });
  }
});

test.describe("authentication pages responsive (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const width of WIDTHS) {
    test(`no horizontal overflow on auth pages at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 1000 });
      for (const route of ["/login", "/signup"]) {
        await page.goto(route);
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(metrics.scrollWidth, `${route} at ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 1);
      }
    });
  }
});
