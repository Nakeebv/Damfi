import { test, expect } from "@playwright/test";

/**
 * Production-content guard.
 *
 * These assertions are intentionally about what a customer can read, not about
 * source code. A word may exist in an internal route, a comment or a database
 * column as long as it never reaches a customer screen.
 */
const FORBIDDEN = /\b(demo|sandbox|mock|simulated?|placeholder|preview mode|test environment|provider[- ]gated|not connected|coming soon|integration pending|under development|provider unavailable|infrastructure status)\b/i;

const CUSTOMER_ROUTES = [
  "/app",
  "/app/wallet",
  "/app/receive",
  "/app/send",
  "/app/swap",
  "/app/bills",
  "/app/activity",
  "/app/settings",
];

test.describe("customer surfaces contain no demo or implementation-status copy", () => {
  for (const route of CUSTOMER_ROUTES) {
    test(`${route} is product-only`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("body")).not.toContainText(FORBIDDEN);
      await expect(page.locator('a[href="/docs"]'), "developer docs are not customer navigation").toHaveCount(0);
      await expect(page.locator('a[href="/design"]'), "design system is not customer navigation").toHaveCount(0);
    });
  }

  test("public homepage and authentication pages are product-only", async ({ page }) => {
    for (const route of ["/", "/login", "/signup"]) {
      await page.goto(route);
      await expect(page.locator("body"), route).not.toContainText(FORBIDDEN);
      await expect(page.locator('a[href="/docs"]'), route).toHaveCount(0);
      await expect(page.locator('a[href="/design"]'), route).toHaveCount(0);
    }
  });

  test("public payment page is product-only", async ({ page }) => {
    const response = await page.request.get("/api/wallet");
    expect(response.ok()).toBeTruthy();
    const { user } = (await response.json()) as { user: { tag: string } };

    await page.goto(`/pay/${user.tag}`);
    await expect(page.locator("body")).not.toContainText(FORBIDDEN);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`@${user.tag}`);
  });
});

test.describe("homepage visual is genuine product presentation", () => {
  test("uses the branded composition, not preview captures", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("product-visual")).toBeVisible();
    await expect(page.locator('img[src*="preview-"]')).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your money.");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your world.");
    await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible();
  });

  test("former demo captures are no longer deployed", async ({ request }) => {
    for (const asset of [
      "/brand/preview-home.png",
      "/brand/preview-home-dark.png",
      "/brand/preview-wallet.png",
      "/brand/preview-wallet-dark.png",
      "/brand/preview-activity.png",
      "/brand/preview-desktop.png",
    ]) {
      const response = await request.get(asset);
      expect(response.status(), asset).toBe(404);
    }
  });
});

test.describe("customer balances contain no fabricated records", () => {
  // The test customer is created through the public API with no seed. These
  // figures were present in the former presentation captures.
  const FORMER_FIGURES = ["5,802", "5,809", "3,120.50", "€250", "480.00 USDC", "0.0182 BTC", "0.64 ETH"];

  for (const route of ["/app", "/app/wallet", "/app/activity"]) {
    test(`${route} has no former presentation balances`, async ({ page }) => {
      await page.goto(route);
      for (const figure of FORMER_FIGURES) {
        await expect(page.locator("body")).not.toContainText(figure);
      }
    });
  }
});

test.describe("internal engineering surfaces", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("are not public", async ({ request }) => {
    for (const route of ["/docs", "/design"]) {
      const response = await request.get(route, { maxRedirects: 0 });
      expect(response.status(), route).toBe(404);
    }
  });
});
