import { expect, test } from "@playwright/test";

/**
 * Admin readiness surfaces. These pages evaluate local configuration and
 * database facts only; they must never call Circle.
 */
test.describe("Circle admin readiness", () => {
  test("overview shows local readiness and activation blockers", async ({ page }) => {
    const response = await page.goto("/admin/circle");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByText("Pre-API readiness", { exact: false })).toBeVisible();
    await expect(page.getByText("Readiness states", { exact: false })).toBeVisible();
    await expect(page.getByText("Activation blockers", { exact: false })).toBeVisible();
    await expect(page.getByText("External verification", { exact: false }).first()).toBeVisible();
  });

  test("configuration page separates presence from capability", async ({ page }) => {
    const response = await page.goto("/admin/circle/configuration");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByRole("heading", { name: "Configuration" })).toBeVisible();
    await expect(page.getByText("Circle Wallets", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Supported assets and networks", { exact: false })).toBeVisible();
    await expect(page.getByText("Ledger scale", { exact: false })).toBeVisible();
    await expect(page.getByText("Operational safeguards", { exact: false })).toBeVisible();
  });

  test("capability matrix lists implementation, configuration and approval separately", async ({ page }) => {
    const response = await page.goto("/admin/circle/capabilities");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByRole("heading", { name: "Capability matrix" })).toBeVisible();
    await expect(page.getByText("wallets.wallet_sets", { exact: false })).toBeVisible();
    await expect(page.getByText("REQUIRES CIRCLE APPROVAL", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("External verification is not attempted", { exact: false })).toBeVisible();
  });

  test("security page shows credential presence and production safeguards", async ({ page }) => {
    const response = await page.goto("/admin/circle/security");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByRole("heading", { name: "Security and credentials" })).toBeVisible();
    await expect(page.getByText("Entity secret recovery", { exact: false })).toBeVisible();
    await expect(page.getByText("Production safeguards", { exact: false })).toBeVisible();
    await expect(page.getByText("Emergency controls", { exact: false })).toBeVisible();
  });
});
