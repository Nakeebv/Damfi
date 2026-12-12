import { expect, test } from "@playwright/test";

const email = process.env.CIRCLE_E2E_EMAIL;
const password = process.env.CIRCLE_E2E_PASSWORD;

test.describe("Circle live sandbox customer flow", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test.skip(!email || !password, "CIRCLE_E2E_EMAIL/PASSWORD not supplied");

  test("creates a wallet, shows the provider address and copies it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/login");
    await page.locator("input[type=email]").fill(email!);
    await page.locator("input[type=password]").fill(password!);
    await page.locator("button[type=submit]").click();
    await page.waitForURL("**/app", { timeout: 30_000 });

    await page.goto("/app/wallet");
    await expect(page.getByText("Crypto wallets", { exact: false })).toBeVisible();
    const create = page.getByRole("button", { name: /Create wallet/i }).first();
    if (await create.count()) {
      await create.click();
    }
    const copy = page.getByRole("button", { name: /Copy .* USDC address/i }).first();
    await expect(copy).toBeVisible({ timeout: 30_000 });
    const card = copy.locator("xpath=ancestor::li[1]");
    await expect(card.getByText(/USDC · (Base|Ethereum|Polygon|Solana|Arbitrum|Optimism)/)).toBeVisible();
    await copy.click();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toMatch(/^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/);
  });

  test("receive page shows a real network address and QR", async ({ page }) => {
    await page.goto("/login");
    await page.locator("input[type=email]").fill(email!);
    await page.locator("input[type=password]").fill(password!);
    await page.locator("button[type=submit]").click();
    await page.waitForURL("**/app", { timeout: 30_000 });

    await page.goto("/app/receive");
    await page.getByRole("tab", { name: "USDC" }).click();
    await expect(page.getByText("USDC address", { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("img", { name: /QR code for .* USDC address/i })).toBeVisible();
    const address = await page.getByText(/^0x[0-9a-f]{40}$/i).first().textContent();
    expect(address).toBeTruthy();
    await expect(page.getByText(/Send only USDC on this network/i)).toBeVisible();
  });
});
