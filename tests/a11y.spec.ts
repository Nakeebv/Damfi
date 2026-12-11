import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const ROUTES = ["/", "/app", "/app/wallet", "/app/receive", "/app/send", "/app/swap", "/app/bills", "/app/activity", "/app/settings", "/design", "/docs"];
const DARK_ROUTES = ["/", "/app", "/app/wallet", "/app/receive", "/app/send", "/app/settings", "/design", "/docs"];

test.describe("accessibility", () => {
  for (const route of ROUTES) {
    test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
        `violations on ${route}`,
      ).toEqual([]);
    });
  }
});

test.describe("dark theme accessibility", () => {
  for (const route of DARK_ROUTES) {
    test(`${route} has no WCAG A/AA violations in dark`, async ({ page }) => {
      await page.addInitScript(() => window.localStorage.setItem("theme", "dark"));
      await page.goto(route);
      await expect(page.locator("html")).toHaveClass(/dark/);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
        `violations on ${route} in dark`,
      ).toEqual([]);
    });
  }
});

test.describe("authentication accessibility (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of ["/login", "/signup"]) {
    test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
        `violations on ${route}`,
      ).toEqual([]);
    });
  }
});
