import { expect, test } from "@playwright/test";

test.describe("Noah fiat surfaces", () => {
  test("USD account panel shows a genuine provider state without fabricated details", async ({ page }) => {
    await page.goto("/app/receive");
    await page.getByRole("tab", { name: "USD account" }).click();
    await expect(page.getByText(/USD receiving account not created|USD fiat accounts are not enabled/i)).toBeVisible();
  });

  test("EUR eligibility restriction is shown without an account request", async ({ page }) => {
    await page.goto("/app/receive");
    await page.getByRole("tab", { name: "EUR account" }).click();
    await expect(page.getByText(/EUR receiving account not created|EUR fiat accounts are not enabled|EUR receiving accounts aren't available/i)).toBeVisible();
  });

  test("admin Noah page reflects persisted provider state without secrets", async ({ page }) => {
    const response = await page.goto("/admin/noah");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByRole("heading", { name: "Noah fiat" })).toBeVisible();
    await expect(page.getByText("Fiat accounts", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Provider configuration", { exact: false })).toBeVisible();
    await expect(page.getByText(/NOAH_API_KEY|NOAH_SIGNING_PRIVATE_KEY|apikey_sandbox_/)).toHaveCount(0);
  });
});
