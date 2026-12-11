import { test, expect } from "@playwright/test";

test.describe("application navigation", () => {
  test("desktop sidebar moves between account sections", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/app");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Balances" }).click();
    await expect(page).toHaveURL(/\/app\/wallet$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Balances");
  });

  test("account menu exposes settings and sign out", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/app");
    await page.getByRole("button", { name: "Account menu" }).first().click();
    await expect(page.getByRole("menuitem", { name: /Settings/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /Sign out/ })).toBeVisible();
    await page.getByRole("menuitem", { name: /Settings/ }).click();
    await expect(page).toHaveURL(/\/app\/settings$/);
  });

  test("theme toggle switches the document theme", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/app");
    const toggle = page.getByRole("button", { name: "Toggle colour theme" });
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await toggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await toggle.click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test.describe("mobile", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("more sheet reaches secondary sections", async ({ page }) => {
      await page.goto("/app");
      await page.getByRole("button", { name: "More navigation" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("dialog").getByRole("link", { name: "Activity" }).click();
      await expect(page).toHaveURL(/\/app\/activity$/);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Every movement");
    });

    test("tab bar reaches receive and send", async ({ page }) => {
      await page.goto("/app");
      const tabBar = page.getByRole("navigation", { name: "Main" });
      await tabBar.getByRole("link", { name: "Receive" }).click();
      await expect(page).toHaveURL(/\/app\/receive$/);
      await tabBar.getByRole("link", { name: "Send" }).click();
      await expect(page).toHaveURL(/\/app\/send$/);
    });
  });
});
