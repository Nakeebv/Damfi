# Dependency and Compatibility Report

**Project:** DamFi (a product of Damcospace)
**Audited:** 2026-12-04
**Runtime:** Node 24.22.3 · npm 11.19.1 · PostgreSQL 18.3
**Lockfile:** `package-lock.json` (439 KB), generated after installation; `npm audit --omit=dev` reports **0 vulnerabilities**.

## 1. Foundation versions (unchanged)

| Package | Installed | Decision |
| --- | --- | --- |
| next | 16.4.6 | Kept. No upgrade was necessary. |
| react / react-dom | 19.2.6 | Kept. Required by Next 16. |
| tailwindcss | 4.1.17 | Kept. CSS-first v4 configuration. |
| @tailwindcss/postcss | 4.1.17 | Kept. |
| typescript | 5.9.3 | Kept. Strict mode on. |
| drizzle-orm | 0.45.2 | Kept. |
| drizzle-kit | 0.31.10 | Kept; config migrated from JSON to `drizzle.config.ts` so `DATABASE_URL` is honoured. |
| pg | 8.20.0 | Kept. |
| lucide-react | 1.87.0 | Kept. It was already the icon dependency; no second icon library was added. |
| dotenv | 17.3.1 | Kept. |
| eslint / eslint-config-next | 9.39.4 / 16.4.6 | Kept. |

No foundational dependency was upgraded. Next 16, React 19 and Tailwind 4 were already compatible with the added libraries.

## 2. Added dependencies

### Runtime

| Package | Version | Why | Alternative rejected |
| --- | --- | --- | --- |
| `radix-ui` | 1.8.1 | Accessible primitives behind every shadcn component (dialog, sheet, select, dropdown, tabs, tooltip, switch). | Base UI — mixing two primitive systems would be unsafe. |
| `cn` | 0.5.2 | Official shadcn class-merging package; replaces separate clsx + tailwind-merge. | clsx + tailwind-merge (duplicate function). |
| `class-variance-authority` | 0.7.1 | Typed button/badge variants. | Hand-written variant maps. |
| `tw-animate-css` | 1.4.0 | Radix enter/exit animation utilities. | Motion/GSAP for simple disclosures. |
| `next-themes` | 0.4.6 | Light/dark class switching without hydration flicker. | Hand-rolled theme script. |
| `sonner` | 2.0.8 | Accessible toast feedback for copy/seed/sign-out actions. | Custom toast with duplicated a11y work. |
| `react-hook-form` | 7.92.0 | Form state for auth with field-level errors. | Ad-hoc state in every form. |
| `zod` | 4.6.7 | Shared client/server validation schemas. | Manual validation (already error-prone). |
| `@hookform/resolvers` | 7.0.10 | Zod resolver for react-hook-form. | — |
| `qrcode` | 1.5.4 | Server-rendered QR for the public receive link. Generated locally, no third-party image service. | External QR API (leaks handles). |
| `shadcn` | 4.24.0 | CLI-generated component source + `shadcn/tailwind.css` utilities. Declared as a dependency because the stylesheet is imported at build time. | Copying hundreds of lines of utility CSS by hand. |

### Development

| Package | Version | Why |
| --- | --- | --- |
| `@playwright/test` | 1.65.2 | Real-browser verification, screenshots, responsive and accessibility checks. |
| `@axe-core/playwright` | 4.14.1 | WCAG 2.0/2.1/2.2 A/AA scans in the test suite. |
| `@types/qrcode` | 1.5.6 | Types for the QR generator. |

## 3. Deliberately not installed

| Candidate | Decision | Reason |
| --- | --- | --- |
| motion / GSAP | Not installed | The required motion is press/state/entrance feedback; CSS transitions and keyframes do it with zero runtime weight. |
| recharts / echarts | Not installed | There is no real time-series in the product yet; a decorative chart would violate the design rules. Allocation uses real balances. |
| TanStack Table / Virtual | Not installed | Activity is capped at 200 rows; adding a headless table now would be abstraction without need. |
| Tabler Icons | Not installed | Lucide is already present; two icon systems would be inconsistent and heavy. |
| Base UI | Not installed | shadcn is initialised on Radix. Mixing primitive systems risks duplicate focus/portal behaviour. |
| Storybook | Not installed | A dedicated `/design` route documents the system in the real app. Storybook is a later testing investment, not a rebrand dependency. |
| Dashboard templates | Not copied | The design is original; importing a dashboard template would replace rather than improve the app. |

## 4. Duplication and conflict checks

- **One primitive system:** Radix only (via `radix-ui`). No Base UI imports.
- **One class merge:** `cn`. No clsx/tailwind-merge pair.
- **One icon set:** Lucide. No Tabler imports.
- **One form stack:** react-hook-form + zod. API routes use the same zod schemas.
- **One toast system:** Sonner.
- **One QR implementation:** `qrcode` server-side.
- **No duplicated packages:** `npm ls --depth=0` resolves a single version of each dependency.
- **One Circle integration:** a small documented REST client; no competing or duplicate Circle SDK is installed.

## 5. Compatibility evidence

- `npx tsc --noEmit` — clean.
- `npm run build` — production build succeeds (App Router, 38 routes).
- `npm run lint` — 0 errors, 0 warnings.
- `npx playwright test` — **43 passed** (desktop + 390px mobile, brand, metadata, PWA, responsive, axe).
- `npm audit --omit=dev` — 0 vulnerabilities.

## 6. Residual risks

1. `shadcn` is a runtime dependency solely for `shadcn/tailwind.css`. If dependency size becomes a concern, vendor that stylesheet at build time and move the package to devDependencies.
2. `radix-ui` is the monolithic package rather than per-primitive packages. This is the current shadcn v4 default; it avoids version skew between primitives.
3. The in-process rate limiter is per-instance. A multi-instance deployment needs a shared store (Redis) — documented in the architecture file.
4. Circle contracts are unverified without credentials; see the capability matrix and acceptance report.
