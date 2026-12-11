# DamFi — Brand Replacement and Rebranding Report

**Decision (authoritative):** the product is **DamFi**. The parent company is **Damcospace**. DamFi is a global fintech and digital financial wallet. The previous working name (DamcoFlow) is retired from the active application.

Primary tagline: **Your money. Your world.**
Supporting line: **Receive globally. Spend locally.**
Ownership line: **DamFi is a product of Damcospace.**

---

## 1. Messaging hierarchy

| Level | Text | Where it appears |
| --- | --- | --- |
| Product name | DamFi | Logo, titles, metadata, PWA, navigation, copy |
| Parent | Damcospace | Lockup micro-label, legal, footer, docs |
| Primary line | Your money. Your world. | Homepage H1, auth H1, OG image, PWA name |
| Supporting line | Receive globally. Spend locally. | Homepage subhead, auth subhead, OG subhead |
| Attribution | DamFi is a product of Damcospace. | Footer, docs, legal notes, README |
| Campaign CTA | Open one account. Move like a local. | Homepage closing CTA only |

No other tagline variants are used in customer-facing surfaces.

## 2. The new identity

### Symbol — "the D/F ligature"

The mark is a single geometric construction on a 48-unit grid:

- one vertical stem shared by both letters;
- a D bowl drawn as a continuous stroke from the top of the stem;
- an F top arm extending left from the top of the stem;
- an F middle arm in **cobalt** extending left at mid-height.

It is not the previous mark recoloured. The cobalt arm is the only colour in the symbol and acts as the brand's "current". The mark is legible at 48 px, 24 px and 16 px; the favicon uses the reversed app-tile version.

### Wordmark

**DamFi** in IBM Plex Sans SemiBold, tracking −0.034em, closed by a small cobalt square. The square is a settlement mark, not punctuation, and is marked `aria-hidden`.

### Lockups

- Primary horizontal lockup: symbol + wordmark + optional DAMCOSPACE micro-label.
- Compact: app tile + wordmark.
- Reverse: paper glyph and light cobalt on ink.
- Monochrome: single-colour glyph and arm.

## 3. Asset inventory

| Asset | Path | Notes |
| --- | --- | --- |
| Symbol | `public/brand/mark.svg` | Ink + cobalt on transparent |
| Symbol, inverse | `public/brand/mark-inverse.svg` | Paper + light cobalt |
| Symbol, mono | `public/brand/mark-mono.svg` | Single colour |
| App tile | `public/brand/app-icon.svg` | Ink tile, paper glyph |
| Favicon | `public/favicon.svg` | Tile version |
| PWA 192 / 512 | `public/brand/icon-192.png`, `icon-512.png` | Rounded tile |
| PWA maskable | `public/brand/icon-maskable-512.png` | Full-bleed, safe zone |
| Apple touch | `public/brand/apple-touch-icon.png` | 180 px, opaque |
| Open Graph | `public/brand/og.png` | 1200×630, tagline |
| Lockups | `public/brand/lockup-light.png`, `lockup-dark.png` | 760×190 |
| 1024 master | `public/brand/icon-1024.png` | Store artwork source |

All raster assets are generated from one geometry source by `scripts/generate-brand-assets.mjs` (`npm run brand:assets`).

## 4. Centralised configuration

`src/lib/brand.ts` is the single source of truth:

- `product`, `wordmark`, `parent`, `parentLegal`
- `tagline`, `subTagline`, `proposition`, `description`
- `attribution`, `disclaimer`
- `supportEmail`, `legalEmail` (overridable with `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_LEGAL_EMAIL`)
- `url` (`NEXT_PUBLIC_APP_URL`), colours, navigation

Components consume `BRAND`; no page hardcodes the product name except the historical note in this report.

## 5. Rename scope

Updated across: layout metadata, manifest, PWA icons, favicon, OG/Twitter metadata, landing page, auth pages, dashboard, wallet, receive, send, convert, bills, activity, settings, public pay page, design system page, developer docs, API error copy, QR labels, README, `.env.example`, cache name and package name.

Technical identifiers that were **not** renamed blindly:

| Identifier | Decision |
| --- | --- |
| Session cookie `damfi_session` | Already DamFi; kept (renaming would sign every customer out). |
| `CIRCLE_*` environment keys | Provider-owned names; documented in `.env.example`. |
| `DAMFI_*` app keys | Renamed from the old `DAMCO_*` prefix where they are ours. |
| Database | Copied to `damfi` with data intact; the old `damcoflow` database is retained, not dropped, as history. Row counts verified (users 2, transactions 5, balances 5 before and after). |
| Historical test rows | Retained; not displayed in the application. New QA accounts use `@damfi.test`. |
| Provider reference names | Kept; they are contract fields, not branding. |

## 6. Validation

| Check | Result | Evidence |
| --- | --- | --- |
| Old brand in active source | **PASS** — 0 occurrences | `grep -rniE "damcoflow" src public scripts README.md .env.example package.json drizzle.config.ts` |
| Old brand in built server output | **PASS** — 0 files | `grep -rl "DamcoFlow" .next/server` |
| Browser titles | **PASS** | `DamFi — Your money. Your world.`, `Overview · DamFi`, `Receive · DamFi`, etc. |
| Metadata / OG / Twitter | **PASS** | og:title, og:description, og:site_name, apple title, application-name all DamFi |
| PWA manifest | **PASS** | name, short_name, icons 200 `image/png` |
| Logo and assets | **PASS** | New SVG/PNG set rendered in light and dark |
| Light / dark branding | **PASS** | Mark uses ink/paper + cobalt tokens; dark screenshot captured |
| Mobile navigation | **PASS** | Bottom tabs + More sheet; no overflow at 390/360 |
| TypeScript | **PASS** | `npx tsc --noEmit` clean |
| Production build | **PASS** | `next build` succeeds, 38 routes emitted |
| Responsive sweep | **PASS** | No horizontal overflow at 1440, 1280, 768, 390, 360 across 12 routes |
| Console errors | **PASS** | 0 in production browser run |
| Accessibility | **PASS** | axe-core: 0 violation groups across 24 page/viewport combinations |
| Auth pages (logged out) | **PASS** | Sign in / Sign up titles and visible brand correct |
| Public pay page | **PASS** | `/pay/[tag]` renders DamFi, no index |

### Screenshots

`docs/screenshots/` contains the verified production captures:

- `landing-1440.png`, `overview-1440.png`, `wallet-1440.png`, `receive-1440.png`, `send-1440.png`, `activity-1440.png`, `settings-1440.png`
- `login-1440.png`, `overview-dark-1440.png`, `design-1440.png`
- `overview-768.png`, `overview-390.png`, `landing-390.png`, `send-390.png`

Machine-readable results: `docs/qa-report.json`.

## 7. Remaining limitations

- **Social handles and a DamFi-owned domain** are not configured. Default contact addresses intentionally use the parent domain (`support@damcospace.com`, `legal@damcospace.com`) and can be overridden by environment variables. No unowned domain is invented.
- **Email templates** do not exist in this repository (no transactional email provider), so there was nothing to rebrand. Password recovery remains unavailable for the same reason.
- **Developer HMR** in this environment fails its WebSocket handshake behind the local proxy, so browser verification used the production build. This is environmental, not a product defect.
- Store listing artwork beyond the 1024 icon, and social profile images, still need to be exported from the master lockups.
