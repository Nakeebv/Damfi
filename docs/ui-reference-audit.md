# UI/UX Repository Evaluation

**Method:** every candidate was checked against the live GitHub API (existence, license, last push, archive status), its README, and — where installed — the actual package source. Metadata captured 2026-12-03/04. No repository was cloned into the production tree, and no code was copied from a repository whose license was unclear.

## 1. Classification key

- **INSTALL** — runs in production.
- **SELECTIVE USE** — patterns or individual components adopted, not the package.
- **REFERENCE ONLY** — studied for composition/behaviour, no code shipped.
- **REJECT** — redundant, incompatible, unmaintained or licence-risky.

## 2. Results

| # | Repository | License | Maintenance | Decision | What actually happened |
| --- | --- | --- | --- | --- | --- |
| 1 | shadcn-ui/ui | MIT | Active (pushed 2026-12-03) | **INSTALL** | Initialised with the Radix base (`radix-nova` preset). 20 primitives generated into `src/components/ui`, then restyled to DamFi tokens. |
| 2 | origin-space/origin-ui | — | Repository URL returns 404 | **REFERENCE ONLY** | The supplied URL does not exist. GitHub redirects `origin-space/originui` to `cosscom/ui` (MIT, Cal.com design system), which was inspected for composition discipline. Nothing copied. |
| 3 | magicuidesign/magicui | MIT | Active | **SELECTIVE USE** | Studied its motion restraint and copy-paste component structure. No package installed; no component copied. |
| 4 | DavidHDev/react-bits | NOASSERTION (custom LICENSE.md) | Active | **REJECT** | Large animation catalogue; licence is not a standard SPDX grant, and the effects conflict with a restrained financial interface. Not copied. |
| 5 | imskyleen/animate-ui | NOASSERTION | Active | **REJECT** | Motion-heavy distribution; license requires review, and Motion is not installed. |
| 6 | motiondivision/motion | MIT | Active | **REFERENCE ONLY** | Studied spring/timing guidance; shipped CSS transitions instead (no runtime dependency). |
| 7 | greensock/GSAP | Free (GreenSock licence) | Active | **REJECT** | Unnecessary weight for micro-interactions; no timelines required. |
| 8 | abderrahimghazali/shadcn-fintech | MIT | Active (2026-10) | **REFERENCE ONLY** | Read dashboard structure and card density to decide what to avoid. No template imported. |
| 9 | zerostaticthemes/square-ui | NOASSERTION | Active | **REFERENCE ONLY** | Layout inspiration only; licence not copied. |
| 10 | bundui/shadcn-ui-kit | MIT | Active | **REFERENCE ONLY** | Component inventory reviewed; no components imported. |
| 11 | shadcndashboard/next-shadcn-dashboard | MIT | Last push 2026-08 | **REFERENCE ONLY** | Confirmed common AI-dashboard patterns to avoid (repeated KPI cards, generic charts). |
| 12 | Qualiora/shadboard | MIT | Last push 2025-12 | **REFERENCE ONLY** | Older Next 15 template; not a source for this Next 16 app. |
| 13 | lucide-icons/lucide | ISC-style (NOASSERTION on API) | Active | **INSTALL** | Already present; sole icon library. Consistent 1.75–2px stroke. |
| 14 | tabler/tabler-icons | MIT | Active | **REJECT** | Redundant second icon set. |
| 15 | recharts/recharts | MIT | Active | **NOT INSTALLED** | No real series to plot; allocation bar uses ledger balances. Charts are gated on real data. |
| 16 | apache/echarts | Apache-2.0 | Active | **REJECT** | Heavy canvas library with no current data requirement. |
| 17 | TanStack/table | MIT | Active | **REFERENCE ONLY** | Current ledger lists are small; headless table would add complexity without benefit. |
| 18 | TanStack/virtual | MIT | Active | **REFERENCE ONLY** | Activity capped at 200 rows. |
| 19 | react-hook-form/react-hook-form | MIT | Active | **INSTALL** | Auth form state and field errors. |
| 20 | colinhacks/zod | MIT | Active | **INSTALL** | Shared request/response validation (zod 4). |
| 21 | tailwindlabs/tailwindcss | MIT | Active | **INSTALL** | Existing Tailwind 4; tokens are defined in CSS. |
| 22 | radix-ui/primitives | MIT | Active | **INSTALL** | Via shadcn's `radix-ui` package; accessibility foundation. |
| 23 | mui/base-ui | MIT | Active | **REJECT** | Would mix primitive systems with Radix. |
| 24 | microsoft/playwright | Apache-2.0 | Active | **INSTALL** | Browser QA, screenshots, responsive and axe tests. |
| 25 | storybookjs/storybook | MIT | Active | **NOT INSTALLED** | Deferred. The `/design` route is the living style guide; Storybook adds a build and maintenance surface not justified in this pass. |
| 26 | nextlevelbuilder/ui-ux-pro-max-skill | MIT | Active | **INSTALL** | Installed via its official CLI; 175 files including the search engine, datasets and skill references. Verified by running the generator and domain searches. |
| 27 | sergekostenchuk/ui-ux-agent-skill-system | Apache-2.0 | Low activity (39 stars, last push 2026-09) | **REJECT (overlap)** | Specialist workflow system overlaps the installed skill; installing both would create conflicting design instructions. |

## 3. Installation evidence (not just inspected)

- **shadcn/ui:** `npx shadcn@latest init -b radix -p nova` and `shadcn add button input ...` produced 20 component files. Confirmed by `src/components/ui/*` and a successful production build.
- **Radix / cn / CVA / Sonner / next-themes:** installed and imported; `npm ls` shows one version each.
- **Lucide:** already in `package.json`; used across all routes.
- **Playwright + axe:** installed; 43 tests passing against the production build.
- **UI UX Pro Max:** installed to `.claude/skills/ui-ux-pro-max`; `scripts/search.py` executed successfully (design-system, style, typography, UX, chart and React stack queries). Datasets are present (39 files under `data/`).

## 4. Licences and commercial use

Only MIT/ISC/Apache-2.0 code was installed or copied. Repositories whose GitHub licence resolved to **NOASSERTION** (react-bits, animate-ui, square-ui, tabler, lucide's API classification) were either not copied or, for Lucide, already installed as a dependency under its published ISC licence. No paid or restricted component was copied. Dashboard templates were never imported.

## 5. Design intelligence findings

The installed skill generated a "Minimalism & Swiss Style" system, which matched the chosen direction, but also proposed Orbitron/Exo 2 with gold/purple for a "crypto" feel. That recommendation was **rejected** as the exact generic crypto cliché the brief forbids. The skill's Swiss minimalism, focus-state, typography, chart and React form guidance were applied. This is recorded in `docs/visual-directions.md`.
