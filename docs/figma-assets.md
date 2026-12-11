# Figma Asset Access Report

**Date:** 2026-12-04 (re-checked after the Forest Ledger rebuild)
**Goal:** export and use actual visual assets from the three supplied Figma files on the DamFi homepage.
**Result: BLOCKED for asset export. Nothing from Figma is used in production.**

| Figma file | Anonymous metadata | `license` | Exportable frames |
| --- | --- | --- | --- |
| Liquid Glass — Fintech App | HTTP 200 | `null` | None without an authenticated session |
| Cashie — Wallet UI kit | HTTP 200 | `null` | None without an authenticated session |
| Paya — Wallet App | HTTP 200 | `null` | None without an authenticated session |

## 1. What was accessible without authentication

| Access path | Result |
| --- | --- |
| Public file page (`/design/{key}`) via curl | 200, ~830 KB app shell only; no frame tree or asset URLs |
| Public file metadata `https://www.figma.com/api/files/{key}` | 200 JSON — name, timestamps, `link_access: "view"`, `license: null`, signed `thumbnail_url`, `client_meta` |
| Cover/node thumbnail endpoints `/file/{key}/thumbnail?node-id=…` | 200 WebP/PNG previews (e.g. 800×450 cover, 640×1332 node preview) |
| oEmbed `/api/oembed?url=…` | 200 JSON with a signed 195×450 thumbnail |
| Canvas page / embed in Playwright | **403 CloudFront** (bot/WAF block), zero canvases, zero images |
| Internal node endpoints (`/nodes`, `/images`, `/thumbnail`, `/versions`) | **404** |

The thumbnails are flattened previews of the files. They contain the reference products' branded UI and have no export licence (`license: null`), so they cannot be used as production assets in DamFi.

## 2. Exact inaccessible assets

### Liquid Glass — Fintech App
- Entire page/frame tree and variables; supplied node `43-3780`.
- Light and dark device mockups, glass card backgrounds, balance card, pill action components, transaction rows, icon buttons, decorative backgrounds.
- All image fills and components.

### Cashie — Wallet UI kit
- Supplied node `438-24960` and all wallet, onboarding, account, transfer, transaction and settings frames.
- Device mockups, card surfaces and 3D coin illustration.

### Paya — Wallet App
- Supplied node `0-1` and the `Paya App - Home` frame.
- Phone mockups, promo panel artwork, quick-action illustrations and the cloud background used in the file's closing slide.

### All three
- Figma variables, text/effect styles, component properties, exportable layers, image fills.
- Any SVG/PNG/WebP asset at production resolution.

## 3. Why the files are blocked

1. Figma requires an authenticated session to read the file document and export layers. The public metadata confirms `link_access: "view"`, but anonymous requests only expose metadata and thumbnails.
2. The internal document endpoints for nodes/images are not public and return 404.
3. The canvas/embed is blocked by CloudFront for this browser client (403), so no frame can be rendered or captured.
4. `license` is `null`, so commercial reuse of any extracted artwork is not established even if it were technically available.

## 4. What is needed

Provide one of:

- an authenticated Figma session with view + export permission; or
- exported assets (SVG/PNG/WebP @2x) for the specific frames/assets listed above, with a written licence/usage confirmation; or
- a Figma personal access token with file read access (not committed to the repository).

Once provided, the assets can be added under `public/images/figma/` with provenance and used in the hero/capability composition.

## 5. What the homepage uses instead

The hero uses an original **DamFi product composition** built from the shipped design
system (`src/components/marketing/product-visual.tsx`): brand mark, solid forest and bone
surfaces, editorial typography, product actions and the real empty-ledger state. It contains
no customer identity, balance, account number, transaction, receiving address or provider
status.

The former interface captures (`public/brand/preview-*.png`) showed fabricated balances
and an environment banner. They were deleted from the repository as part of the production
cleanup. No reference-product artwork is shipped, because Figma export remained
unauthenticated and `license` was `null`.
