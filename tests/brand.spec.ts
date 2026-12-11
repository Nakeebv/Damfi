import { test, expect } from "@playwright/test";

const ROUTES = ["/", "/app", "/app/wallet", "/app/receive", "/app/send", "/app/swap", "/app/bills", "/app/activity", "/app/settings", "/design", "/docs"];

test.describe("DamFi identity", () => {
  test("homepage presents the official brand and messaging", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("DamFi — Your money. Your world.");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your money.");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your world.");
    await expect(page.locator("body")).not.toContainText(/DamcoFlow/i);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /DamFi/);
    await expect(page.locator('meta[name="application-name"]')).toHaveAttribute("content", "DamFi");
  });

  test("PWA manifest names DamFi and serves every icon", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const manifest = await response.json();
    expect(manifest.name).toContain("DamFi");
    expect(manifest.short_name).toBe("DamFi");
    expect(manifest.start_url).toBe("/app");
    for (const icon of manifest.icons) {
      const asset = await request.get(icon.src);
      expect(asset.status(), icon.src).toBe(200);
      expect(asset.headers()["content-type"]).toContain("image/png");
    }
  });

  test("every customer route is branded DamFi with no legacy name", async ({ page }) => {
    for (const route of ROUTES) {
      await page.goto(route);
      await expect(page.locator("body"), route).not.toContainText(/DamcoFlow/i);
      await expect(page.locator("body"), route).toContainText(/DamFi|Damcospace/);
      await expect(page).toHaveTitle(/DamFi/);
    }
  });

  test("brand assets are reachable", async ({ request }) => {
    for (const asset of ["/favicon.svg", "/brand/mark.svg", "/brand/mark-inverse.svg", "/brand/og.png", "/brand/apple-touch-icon.png"]) {
      const response = await request.get(asset);
      expect(response.status(), asset).toBe(200);
    }
  });
});

test.describe("authentication pages (signed out)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("login and signup identify DamFi", async ({ page }) => {
    for (const route of ["/login", "/signup"]) {
      await page.goto(route);
      await expect(page).toHaveTitle(/DamFi/);
      await expect(page.locator("body")).not.toContainText(/DamcoFlow/i);
      await expect(page.locator("body")).toContainText("Damcospace");
    }
  });
});
