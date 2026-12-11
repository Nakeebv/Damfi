import { defineConfig, devices } from "@playwright/test";

/**
 * Browser verification for DamFi.
 *
 * Run against a production build:
 *   npm run build
 *   npm run test:e2e
 *
 * The suite creates its own confirmed test session through the public auth API
 * (signup is idempotent here: an existing account is accepted by attempting
 * login first). No real financial data is required.
 */
const PORT = Number(process.env.PLAYWRIGHT_PORT || 4312);
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests",
  // Unit/integration tests are Vitest files, not browser specs.
  testMatch: /.*\.spec\.ts/,
  testIgnore: ["unit/**", "integration/**"],
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["json", { outputFile: "docs/playwright-report.json" }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 }, storageState: "tests/.auth/ada.json" },
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
    },
    {
      name: "mobile",
      // Chromium keeps the suite to one browser download while emulating a
      // 390px touch device. WebKit is not required for layout verification.
      use: {
        ...devices["Pixel 7"],
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        storageState: "tests/.auth/ada.json",
      },
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `npm run start -- -p ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
        env: {
          // Internal engineering routes require an explicit developer allowlist
          // in a production server.
          DAMFI_INTERNAL_EMAILS: "ada@damfi.test",
        },
      },
});