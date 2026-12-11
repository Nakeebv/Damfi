/**
 * Generates DamFi raster brand assets from one geometry source.
 * Run: npm run brand:assets
 */
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";

const root = resolve(import.meta.dirname, "..");
const out = resolve(root, "public/brand");
mkdirSync(out, { recursive: true });

const INK = "#16150f";
const PAPER = "#f4f1e8";
const COBALT = "#2444c9";
const COBALT_DARK = "#8fa6ff";

const mark = (ink, accent, width) => `
<svg width="${width}" height="${width}" viewBox="0 0 48 48" fill="none">
  <path d="M7 8h10" stroke="${ink}" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M9 21h8" stroke="${accent}" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M17 8h5c12 0 20 7.2 20 16s-8 16-20 16h-5" stroke="${ink}" stroke-width="6.4" stroke-linecap="round"/>
  <path d="M17 8v32" stroke="${ink}" stroke-width="6.4" stroke-linecap="round"/>
</svg>`;

const fontSans = "file://" + resolve(root, "src/fonts/plex-sans.woff2");
const fontSerif = "file://" + resolve(root, "src/fonts/plex-serif-400.woff2");
const fontMono = "file://" + resolve(root, "src/fonts/plex-mono-500.woff2");

const browser = await chromium.launch();
async function shot(name, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face{font-family:'Plex';src:url('${fontSans}') format('woff2');font-weight:100 700}
    @font-face{font-family:'PlexSerif';src:url('${fontSerif}') format('woff2');font-weight:400}
    @font-face{font-family:'PlexMono';src:url('${fontMono}') format('woff2');font-weight:500}
    *{margin:0;padding:0;box-sizing:border-box}
    html,body{width:${width}px;height:${height}px;overflow:hidden}
    body{font-family:'Plex',system-ui;-webkit-font-smoothing:antialiased}
  </style></head><body>${html}</body></html>`);
  await page.waitForTimeout(220);
  await page.screenshot({ path: resolve(out, name) });
  await page.close();
}

const tile = (size, radiusPct, markPct, accent = COBALT_DARK) => `
<div style="width:${size}px;height:${size}px;background:${INK};border-radius:${radiusPct}%;display:flex;align-items:center;justify-content:center;overflow:hidden">
  ${mark(PAPER, accent, size * markPct)}
</div>`;

await shot("icon-192.png", 192, 192, tile(192, 22, 0.62));
await shot("icon-512.png", 512, 512, tile(512, 22, 0.62));
await shot("icon-1024.png", 1024, 1024, tile(1024, 22, 0.62));
await shot("apple-touch-icon.png", 180, 180, tile(180, 0, 0.60));
await shot("icon-maskable-512.png", 512, 512, tile(512, 0, 0.50));

await shot("og.png", 1200, 630, `
  <div style="width:1200px;height:630px;background:${PAPER};padding:64px;display:flex;flex-direction:column;justify-content:space-between;border-top:8px solid ${COBALT}">
    <div style="display:flex;align-items:center;gap:14px">
      ${mark(INK, COBALT, 40)}
      <div>
        <div style="font-size:26px;font-weight:600;letter-spacing:-0.034em;line-height:1">DamFi<span style="display:inline-block;width:5px;height:5px;background:${COBALT};margin-left:4px;vertical-align:3px"></span></div>
        <div style="font-family:'PlexMono';font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:#6a6558;margin-top:5px">A Damcospace product</div>
      </div>
    </div>
    <div>
      <div style="font-family:'PlexMono';font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#6a6558">Global money account</div>
      <div style="font-family:'PlexSerif';font-size:82px;line-height:1.02;letter-spacing:-.032em;color:${INK};margin-top:18px">Your money.<br>Your world.</div>
      <div style="font-size:22px;line-height:1.5;color:#6a6558;margin-top:18px;max-width:780px">Receive globally. Spend locally — USD, digital assets and local payouts in one account.</div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;border-top:1px solid #dcd5c5;padding-top:20px">
      <div style="font-family:'PlexMono';font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6a6558">DamFi is a product of Damcospace</div>
      <div style="font-family:'PlexMono';font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#9a9486">Receive · Hold · Settle</div>
    </div>
  </div>`);

const lockup = (dark) => `
  <div style="width:760px;height:190px;background:${dark ? INK : PAPER};display:flex;align-items:center;padding:0 48px;gap:20px">
    ${mark(dark ? PAPER : INK, dark ? COBALT_DARK : COBALT, 74)}
    <div>
      <div style="font-size:50px;font-weight:600;letter-spacing:-.036em;line-height:1;color:${dark ? PAPER : INK}">DamFi<span style="display:inline-block;width:7px;height:7px;background:${dark ? COBALT_DARK : COBALT};margin-left:6px;vertical-align:5px"></span></div>
      <div style="font-family:'PlexMono';font-size:10px;letter-spacing:.24em;text-transform:uppercase;color:${dark ? "#9e9786" : "#6a6558"};margin-top:10px">DamFi is a product of Damcospace</div>
    </div>
  </div>`;
await shot("lockup-light.png", 760, 190, lockup(false));
await shot("lockup-dark.png", 760, 190, lockup(true));

await browser.close();
console.log("DamFi brand assets written");
