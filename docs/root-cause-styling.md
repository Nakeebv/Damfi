# Root Cause: Unstyled Production Preview

**Status:** RESOLVED
**Symptom:** `http://127.0.0.1:4311` rendered semantic HTML with browser-default Times typography, no layout and no colours.
**Affected build:** server process started 2026-12-04 04:59; production build replaced at 06:08.

## 1. Reproduction

1. Open `http://127.0.0.1:4311` in Chromium.
2. Observe the H1 in Times, zero layout, transparent body.
3. Network panel: one stylesheet request,
   `/_next/static/chunks/35av5wbg8fvw-.css`, returns **HTTP 500**.
4. Computed styles: `font-family: Times`, `font-size: 32px`, `background: transparent`.
5. `document.styleSheets` contains the failed sheet with 0 rules.

## 2. Evidence

| Check | Observed |
| --- | --- |
| Root document | HTTP 200, 106 KB HTML |
| Referenced CSS | `/_next/static/chunks/35av5wbg8fvw-.css` |
| CSS response | **500 Internal Server Error**, 21 bytes |
| CSS present on disk | Only `1f57hfgyneco4.css` (126 KB) |
| Preview process | `next-server` started 04:59 |
| Latest build | 06:08 (new CSS hash) |
| Console | `Failed to load resource: 500` for the CSS |
| Fonts | Not applied because the stylesheet never parsed |

## 3. Root cause

The preview was a **stale `next start` process**. It had loaded an in-memory route/asset manifest from the previous build. A later `next build` replaced `.next/static` with new content-hashed files (including the CSS). The running server continued serving HTML that referenced the old hash, but the old chunk no longer existed on disk. Next returned 500 for the missing static chunk, so no CSS was applied.

This was **not**:

- a missing `globals.css` import (the root layout imports it),
- a Tailwind/PostCSS failure (the current CSS file is 126 KB and valid),
- a CSP/MIME/base-path problem (the new chunk returns 200 `text/css`),
- an incorrect route or hydration failure (the DOM was the correct DamFi page).

## 4. Corrective change

1. Killed the stale preview process.
2. Started a fresh `next start -p 4311` from the current build.
3. Verified:
   - HTML references `/_next/static/chunks/1f57hfgyneco4.css`;
   - the stylesheet returns **200 text/css**, 126,287 bytes;
   - computed typography and colours match the design system;
   - fonts load;
   - zero console errors.

No CSS, inline styles or build configuration were changed to work around the failure.

## 5. Prevention

- `npm run check:preview` verifies the live preview serves its stylesheet and fonts, and fails if a CSS chunk is missing or not `text/css`.
- Operational rule: **run `next build` first, then restart the preview**. Never leave `next start` running across a rebuild; its hashed asset manifest becomes invalid.
- Documentation updated in the README and architecture report.

## 6. Before / after

| State | File |
| --- | --- |
| Before — unstyled | `docs/screenshots/before-unstyled-1440.png` |
| After — styled and redesigned | `docs/screenshots-v2/after-styled-1440.png` |