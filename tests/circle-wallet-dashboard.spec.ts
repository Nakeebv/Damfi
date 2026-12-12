import { expect, test } from "@playwright/test";

test.describe("Circle wallet dashboard", () => {
  test("shows networks, USDC, and a gate-accurate creation state", async ({ page }) => {
    const response = await page.goto("/app/wallet");
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Crypto wallets", { exact: false })).toBeVisible();
    await expect(page.getByText("USDC · Base", { exact: false })).toBeVisible();
    await expect(page.getByText("USDC · Ethereum", { exact: false })).toBeVisible();
    const create = page.getByRole("button", { name: /create wallet/i }).first();
    const locked = page.getByText("Wallet creation is locked", { exact: false });
    if (await locked.count()) await expect(create).toBeDisabled();
    else await expect(create).toBeEnabled();
    await expect(page.getByText("No wallet exists on this network yet.", { exact: false }).first()).toBeVisible();
  });

  test("copies a provider address only when the API returns one", async ({ page, context }) => {
    const address = "0x1234567890AbcdEF1234567890aBcdef12345678";
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("**/api/circle/wallet", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          circle: { environment: "sandbox", wallets: true, deposits: false, withdrawals: false, mint: false, cpn: false, walletCreation: false, walletCreationReason: "Locked for test", readonlyVerified: false },
          walletCreation: { available: false, reason: "Locked for test", readonlyVerified: false },
          assets: [{ code: "USDC", name: "USD Coin", decimals: 6, enabled: true, ledgerCompatible: true, networks: ["Base"] }],
          routes: [{ id: "Base", label: "Base", blockchain: "BASE-SEPOLIA", addressKind: "evm", asset: "USDC" }],
          wallets: [{ network: "Base", label: "Base", blockchain: "BASE-SEPOLIA", address, state: "LIVE", asset: "USDC", providerBalances: null, balanceError: null }],
          creationRequests: [],
          deposits: [],
          withdrawals: [],
        }),
      });
    });
    await page.goto("/app/wallet");
    await expect(page.getByText(address)).toBeVisible();
    await page.getByRole("button", { name: "Copy Base USDC address" }).click();
    await expect(page.getByRole("button", { name: "Copy Base USDC address" })).toContainText("Copied");
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe(address);
  });

  test("receive page does not fabricate an address", async ({ page }) => {
    const response = await page.goto("/app/receive");
    expect(response?.status()).toBe(200);
    const unavailable = page.getByText(/not enabled|read-only Circle sandbox verification/i);
    const generate = page.getByRole("button", { name: /Generate .* address/i });
    await expect(unavailable.or(generate).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/^0x[0-9a-f]{40}$/i)).toHaveCount(0);
  });

  test("admin wallet page exposes mappings and failures without secrets", async ({ page }) => {
    const response = await page.goto("/admin/circle/wallets");
    test.skip(response?.status() === 404, "admin allowlist is not configured for the test account");
    await expect(page.getByRole("heading", { name: "Customer wallets" })).toBeVisible();
    await expect(page.getByText(/^Creation attempts \(\d+\)$/)).toBeVisible();
    await expect(page.getByText(/^Recent provider transactions \(\d+\)$/)).toBeVisible();
    await expect(page.getByText(/CIRCLE_ENTITY_SECRET|CIRCLE_API_KEY|entitySecretCiphertext/)).toHaveCount(0);
  });
});
