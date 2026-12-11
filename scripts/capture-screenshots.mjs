/**
 * Capture the canonical DamFi browser evidence set.
 *
 * Requires a production server:
 *   npm run build
 *   DAMFI_INTERNAL_EMAILS=ada@damfi.test npm run start -- -p 4312
 *   node scripts/capture-screenshots.mjs
 *
 * Creates a test session through the public API. Uses no seeded financial data:
 * the account is the zero-balance test account.
 */
import { chromium, request } from "@playwright/test";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.CAPTURE_BASE_URL || "http://127.0.0.1:4312";
const OUT = process.env.CAPTURE_DIR || "docs/screenshots";
const EMAIL = process.env.TEST_EMAIL || "ada@damfi.test";
const PASSWORD = process.env.TEST_PASSWORD || "Password123!";

const CUSTOMER = [
  "/app",
  "/app/wallet",
  "/app/receive",
  "/app/send",
  "/app/swap",
  "/app/bills",
  "/app/activity",
  "/app/settings",
];
const PUBLIC = ["/login", "/signup"];
const INTERNAL = ["/design", "/docs"];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const api = await request.newContext({ baseURL: BASE });
await api.post("/api/auth/signup", {
  data: { fullName: "Ada Nwosu", email: EMAIL, password: PASSWORD, country: "NG" },
  headers: { Origin: BASE },
});
const login = await api.post("/api/auth/login", {
  data: { email: EMAIL, password: PASSWORD },
  headers: { Origin: BASE },
});
if (!login.ok()) throw new Error("Could not create a capture session: " + login.status());
const state = await api.storageState();
const wallet = await (await api.get("/api/wallet")).json();
const tag = wallet?.user?.tag;
if (!tag) throw new Error("No customer tag available for the payment link.");
await api.dispose();

const browser = await chromium.launch();

async function shot({ route, width, height, theme = "light", fullPage = false, name, authenticated = true }) {
  const context = await browser.newContext({
    viewport: { width, height },
    storageState: authenticated ? state : undefined,
    deviceScaleFactor: 1,
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  await context.addInitScript((t) => {
    window.localStorage.setItem("theme", t);
  }, theme);
  const page = await context.newPage();
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(350);
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage, caret: "hide", animations: "disabled" });
  console.log("captured", file);
  await context.close();
}

const slug = (r) => (r === "/" ? "landing" : r.replace(/^\//, "").replace(/\//g, "-"));

// Full public set at the two reference widths, light and dark.
for (const theme of ["light", "dark"]) {
  for (const route of ["/", ...PUBLIC, ...CUSTOMER, `/pay/${tag}`, ...INTERNAL]) {
    const isLanding = route === "/";
    for (const width of [1440, 390]) {
      const height = width === 390 ? 844 : 1000;
      await shot({
        route,
        width,
        height,
        theme,
        fullPage: isLanding || width === 1440,
        name: `${slug(route)}-${width}-${theme}`,
        authenticated: !PUBLIC.includes(route),
      });
    }
  }
}

// Additional responsive checks.
for (const width of [1280, 768, 360]) {
  for (const route of ["/", "/app", "/app/wallet", "/app/send"]) {
    await shot({
      route,
      width,
      height: width === 768 ? 1024 : width === 360 ? 800 : 900,
      theme: "light",
      fullPage: width !== 360,
      name: `${slug(route)}-${width}-light`,
    });
  }
}

await browser.close();
console.log("done");
