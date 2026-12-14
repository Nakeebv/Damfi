import { test, expect } from "@playwright/test";

test.describe("admin control plane", () => {
  test("shows verified route, feature and action inventories", async ({ page }) => {
    await page.goto("/admin/control-plane");
    await expect(page.getByRole("heading", { name: "Control plane" })).toBeVisible();
    await expect(page.getByText("Feature availability", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Registered routes", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Action registry", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Account statements", { exact: true })).toBeVisible();
  });

  test("shows document lifecycle controls", async ({ page }) => {
    await page.goto("/admin/statements");
    await expect(page.getByRole("heading", { name: "Account statements" })).toBeVisible();
    await expect(page.getByText("Generation events")).toBeVisible();
    await expect(page.getByText("Delivery events")).toBeVisible();
    await page.goto("/admin/receipts");
    await expect(page.getByRole("heading", { name: "Receipt versions" })).toBeVisible();
  });

  test("shows administrator role catalog and active assignments", async ({ page }) => {
    await page.goto("/admin/roles");
    await expect(page.getByRole("heading", { name: "Administrator roles" })).toBeVisible();
    await expect(page.getByText("Role catalog", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Active assignments")).toBeVisible();
  });

  test("does not expose admin feature controls to a signed-out browser", async ({ page }) => {
    await page.context().clearCookies();
    const res = await page.request.post("/api/admin/features/receipts", { data: { enabled: false, maintenance: false, reason: "unauthorized test" } });
    expect(res.status()).toBe(401);
  });
});
