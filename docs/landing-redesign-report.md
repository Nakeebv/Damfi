# Landing Page — Forest Ledger

**Scope:** public homepage (`/`) and public authentication pages. This document describes the current visual design; it
does not cover the customer application (see the [redesign report](redesign-and-sandbox-report.md)).

## 1. Structure

The page is deliberately short:

1. **Header:** mark + wordmark lockup, Product and The ledger anchors, Sign in, bone "Open account" action. Sticky,
   hairline bottom border, no glass.
2. **Hero:** "Your money. Your world." in IBM Plex Serif, the supporting line "Receive globally. Spend locally.", two
   actions, a Receive/Hold/Send/Spend index, and the branded account-brief composition.
3. **Four capabilities:** Receive, Hold, Send, Spend — one row of four on desktop, two columns on mobile.
4. **The ledger:** a forest band (separate surface in dark mode) with a real "No entries yet" ledger state.
5. **Registration CTA:** bone band with a forest action.
6. **Footer:** mark, copyright, Create account / Sign in / Support / Legal, and the legal disclaimer.

Removed and not reintroduced: demo devices, fake balances, fabricated transactions, provider-status labels, technical
implementation notes, FAQs, flag walls, trust strips and duplicated feature grids.

## 2. Visual direction

- Warm-paper canvas `#F6F5EF`; forest `#1E3A2E` and `#0F1F17`; bone `#C7CBB8`; prestige `#6B7F67`.
- Solid surfaces and 1px hairlines. No gradients, glass, glow, random floating cards or decorative charts.
- Editorial IBM Plex Serif hero, Manrope UI, Plex Mono metadata; tabular numerals for every amount.
- Dark theme is a hand-designed forest ground: the ledger band uses a distinct surface and hairline borders rather than
  relying on a background colour that disappears against the dark canvas.

The hero uses `src/components/marketing/product-visual.tsx`, an original composition built from the DamFi design system:
the real mark and wordmark, product actions, and the real empty-ledger state. It contains no customer identity, balance,
account number, transaction, address or provider status. Figma artwork remains **BLOCKED** (see
[figma-assets.md](figma-assets.md)).

## 3. Before / after

| View | Before (previous visual direction) | After (Forest Ledger) |
| --- | --- | --- |
| Desktop 1440 light | [before](screenshots-clean/landing-1440.png) | [after](screenshots/landing-1440-light.png) |
| Desktop 1440 dark | [before](screenshots-clean/landing-dark-1440.png) | [after](screenshots/landing-1440-dark.png) |
| Mobile 390 light | [before](screenshots-clean/landing-390.png) | [after](screenshots/landing-390-light.png) |

The previous page used a blue/teal gradient canvas, a floating glass pill navigation and a translucent preview-style
card. The current page uses the exact brand palette, editorial type, a solid account brief and a structured ledger band.

## 4. Responsive measurements

| Width | Page height (light) | Horizontal overflow |
| --- | --- | --- |
| 1440 | 2,488px | None |
| 1280 | 2,485px | None |
| 768 | 3,251px | None |
| 390 | 3,392px | None |
| 360 | 3,392px (content-first viewport checked) | None |

All five widths are checked by `tests/responsive.spec.ts`, including signed-out authentication pages.

## 5. Verification

- Brand, messaging, metadata, PWA and asset assertions: `tests/brand.spec.ts`.
- No demo or implementation-status copy: `tests/content.spec.ts`.
- Axe WCAG 2.0/2.1/2.2 AA in light and dark: `tests/a11y.spec.ts`.
- No horizontal overflow at 1440/1280/768/390/360: `tests/responsive.spec.ts`.
- Screenshots: [`docs/screenshots/`](screenshots/).
