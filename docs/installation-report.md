# Installation and Verification Report

## 1. Environment

| Tool | Version |
| --- | --- |
| Node | 24.22.3 |
| npm | 11.19.1 |
| PostgreSQL | 18.3 (local) |
| Playwright Chromium | 159.0.8154.6 (headless shell) |

## 2. Design-intelligence skill

Installed with the officially documented CLI (not a copied description):

```bash
npx -y ui-ux-pro-max-cli@latest init --ai claude
```

Result:

- `.claude/skills/ui-ux-pro-max/` with `SKILL.md`, `scripts/` (search engine, design-system generator, validators, tests) and `data/` (39 data files: styles, products, typography, UX, charts, stacks).
- 175 files installed in total, including the bundled companion skills (design, design-system, brand, ui-styling, banner-design, slides).
- Python 3.13 was already present; the scripts use the standard library only.

Verified by execution, not by file presence:

```bash
python3 .claude/skills/ui-ux-pro-max/scripts/search.py \
  "premium global fintech wallet USD crypto bill pay" \
  --design-system -p "DamFi" -f markdown
```

The generator returned a complete system (pattern, style, colour roles, typography, effects, anti-patterns). Additional domain queries were run for `style`, `typography`, `ux`, `chart` and `--stack react`. The generated crypto typography (Orbitron/Exo) was rejected as a cliché; the Swiss-minimalism, focus-state and financial-typography guidance was applied.

## 3. Component foundation

```bash
npx shadcn@latest init -b radix -p nova
npx shadcn@latest add button input label textarea select dialog sheet \
  dropdown-menu tabs tooltip separator badge skeleton sonner alert \
  switch checkbox progress avatar popover -y
```

20 primitives were generated into `src/components/ui`. They were then restyled to DamFi tokens (40/44px controls, square status tags, hairline panels, sheet/dialog elevation).

## 4. Dependencies

```bash
npm install react-hook-form zod @hookform/resolvers qrcode
npm install -D @playwright/test @axe-core/playwright @types/qrcode
```

No foundational dependency was upgraded and no duplicate library was installed. Full rationale: `docs/dependency-compatibility.md`.

## 5. Database

```bash
createdb damfi
npx drizzle-kit generate --name init
psql "$DATABASE_URL" -f drizzle/0000_init.sql
```

The original `damcoflow` database was copied to `damfi` with `pg_dump | psql`; row counts were identical before and after (users 2, transactions 5, balances 5). The old database was retained, not dropped.

## 6. Brand assets

```bash
npm run brand:assets
```

Generates the symbol, tile, favicon source, PWA icons (192/512/maskable), Apple touch icon, 1024 master, Open Graph image and light/dark lockups from one geometry source.

## 7. Browser verification

```bash
npm run build
npx playwright test
```

**43 tests passed** across desktop (1440×1000) and mobile (390×844, Chromium emulation):

- brand, messaging, metadata, OG/Twitter, PWA manifest and icons;
- no legacy product name on any route;
- no horizontal overflow at 1440, 1280, 768, 390 and 360;
- zero axe WCAG 2.0/2.1/2.2 A/AA violations on 11 routes in both viewports.

Additional ad-hoc production runs captured `docs/screenshots/` and recorded zero console errors.

## 8. Reference repositories

No reference repository was cloned into the application or into a temporary workspace. Candidates were evaluated from live GitHub metadata, READMEs and installed package source; no code was copied from an unclear licence. This avoided contaminating `package.json`/`package-lock.json` and avoided importing a dashboard template. Full table: `docs/ui-reference-audit.md`.

## 9. Reproducibility

```bash
npm install
cp .env.example .env
npm run db:generate && npm run db:migrate
npm run build
npm run test:e2e
```

The test suite creates its own customer through the public API and does not require seeded financial data.
