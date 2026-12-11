# DamFi Design System — "Forest Ledger"

A warm-paper, deep-forest identity for an international money account. Editorial serif for statements, Manrope for
interface text, Plex Mono for references. Solid surfaces, hairlines, controlled contrast. Implemented as Tailwind v4
tokens in `src/app/globals.css`; primitives in `src/components`.

Internal reference: **/design** (allowlisted developer access).

## 1. Palette

The exact supplied palette is the foundation. It is never replaced with arbitrary greens.

| Token | Hex | Role |
| --- | --- | --- |
| `--bank-canvas` | `#0F1F17` | Deep ground; dark theme canvas; inverse sections |
| `--bank-card-primary` | `#1E3A2E` | Prominent product surfaces: balance hero, profile, active navigation |
| `--bank-card-secondary` | `#3D4337` | Secondary dark surface when a second dark plane is structurally useful |
| `--bank-cta-bg` | `#C7CBB8` | Primary CTA background; quiet neutral surface |
| `--bank-cta-text` | `#0F1F17` | Type on bone and on light canvas |
| `--bank-prestige-accent` | `#6B7F67` | Restrained accents, indicators, secondary emphasis |
| `--bank-text-main` | `#C7CBB8` | Type on forest and canvas |

Light theme:

| Token | Value | Role |
| --- | --- | --- |
| `--canvas` | `#F6F5EF` | Warm-white page background |
| `--surface` | `#FFFFFF` | Cards, forms, tables |
| `--surface-2` | `#EFEFE7` | Wells, fills, secondary actions |
| `--surface-3` | `#E4E5D8` | Selected wells |
| `--ink` | `#0F1F17` | Primary type |
| `--ink-2` | `#26382D` | Strong secondary type |
| `--ink-muted` | `#5C6759` | Supporting type |
| `--ink-faint` | `#626C5E` | Micro labels |
| `--line` | `rgba(15,31,23,.12)` | Hairline |
| `--line-strong` | `rgba(15,31,23,.22)` | Input and control border |

Dark theme uses the same seven brand values: canvas `#0F1F17`, surface `#152A20`, surface-2 `#1A3226`,
surface-3 `#24402F`, line `rgba(199,203,184,.16)`, ink `#C7CBB8`. Dark mode is designed as a forest ground,
not an automatic inversion.

Semantic colour: positive `#2F5B45`, negative `#8B4136`, warning `#7D642D` (light); lighter equivalents in dark.
Semantic colour is always paired with a word and a sign — never the only carrier of meaning.

## 2. Rules

1. **Solid, not glassy.** Solid fills, 1px hairlines, no gradient washes, no glassmorphism, no glow. Elevation is
   reserved for menus, dialogs and sheets.
2. **One canvas, one identity.** Warm white dominates; forest appears in balance, profile and high-emphasis
   statements; bone is the action colour; prestige is a restrained accent.
3. **Editorial type, financial figures.** Plex Serif carries statements and balances; Manrope carries UI;
   Plex Mono carries references and metadata. Every figure is tabular.
4. **Honesty is a state.** Pending, failed and unavailable are designed states. No simulated success, no fabricated
   balance, account or transaction.
5. **No decorative data.** Charts appear only with a real series; market prices are labelled reference data and never
   settle a balance.
6. **Accessibility is systemic.** 2px visible focus, 44px touch targets, AA contrast, reduced motion respected.

## 3. Typography

Self-hosted WOFF2 (SIL OFL): **IBM Plex Serif** (display, balances), **Manrope** (UI), **IBM Plex Mono** (metadata).

| Token | Spec | Use |
| --- | --- | --- |
| `.type-display` | Plex Serif 600, clamp 2.9–5.5rem, −0.035em | Landing/auth statements |
| `.type-h1` | Plex Serif 600, clamp 2–3rem | Page title |
| `.type-h2` | Plex Serif 600, 1.5rem | Panel title |
| `.type-h3` | Manrope 650, 1.0625rem | Section/row title |
| `.type-body` | Manrope 0.9375rem / 1.65 | Body |
| `.type-small` | 0.8125rem | Supporting text |
| `.type-micro` | 0.6875rem | Fine print |
| `.eyebrow` | Plex Mono 500, 0.625rem, 0.14em, uppercase | Labels |
| `.amount-xl` | Plex Serif 600, clamp 2.9–4.5rem, tabular | Position figure |
| `.amount-lg` / `.amount-md` | Plex Serif 600 / Manrope 650 | Secondary figures |
| `.num` | Manrope, `font-variant-numeric: tabular-nums` | All values |
| `.mono` | Plex Mono, tabular | IDs, references, code |

## 4. Space, radius, elevation

- 4px base: 8 / 12 / 16 / 20 / 24 / 32 / 48 / 64.
- Container 84rem; gutters 20 / 36 / 48px at mobile / tablet / desktop.
- Radius scale 2 / 4 / 6 / 10 / 12 / 16px. Controls 4–6, panels 10–12, tags 2. No uniform pill grid.
- Elevation: `--shadow-card` (hairline), `--shadow-pop`, `--shadow-sheet`. No stacked drop shadows.
- App shell: 15.5rem sidebar, 4.5rem utility bar, mobile bottom tab bar + More sheet.

## 5. Components

- **Navigation:** editorial marketing header, sidebar with Account / Move money groups, utility bar, mobile tab bar,
  More sheet, account menu, theme toggle.
- **Financial:** asset mark (typographic, no invented logos), amount, status word (text + dot), balance hero,
  statement rows, transaction list and detail, copy field, QR, amount input, asset select.
- **Forms:** field, input, select, tabs, schema-driven provider forms, validation and submit/review/confirmation.
- **Feedback:** note, empty, unavailable, error, skeleton, toasts.
- **Marketing:** minimal header, editorial hero with the branded account-brief composition, four capabilities,
  ledger band, bone CTA, compact footer.

## 6. Themes

- Theme is class-based (`next-themes`, `attribute="class"`), default light, system option available in Settings.
- Both themes are hand-designed from the same palette. Bone panic panels (unavailable states) remain bone in both
  themes and always use `--bank-cta-text` for type and links.
- Theme switching is verified in light and dark; axe runs on both.

## 7. Layout patterns

- **Overview:** greeting, forest position, account status, gated next step, holdings, available to send, recent activity.
- **Wallet:** portfolio hero, holdings table, receiving-account status, move-between actions.
- **Receive:** currency tabs, honest unavailable state, account details, receiving rules, QR/tag state.
- **Send:** DamFi / bank-mobile / on-chain tabs; compose → review → result; unavailable operations refuse explicitly.
- **Convert / Bills:** plain unavailable states; no quote, biller or execution is invented.
- **Activity:** search, status/type filters, grouped rows, transaction detail sheet.
- **Settings:** profile forest panel, verification, security, appearance, install, support.

## 8. Motion

- 120ms press, 180ms state, 280ms entrance; `cubic-bezier(.2,.8,.2,1)`.
- One entrance (transform only), Radix dialog/sheet transitions.
- No scroll-triggered animation, no looping decoration, no 3D in financial workflows.
- Global `prefers-reduced-motion` disables animation; the capture script uses reduced motion.

## 9. Accessibility contract

- WCAG 2.2 AA target; axe 0 violations across every tested route in light and dark.
- Visible 2px focus ring, 44px primary touch targets, semantic status text.
- No horizontal overflow at 1440 / 1280 / 768 / 390 / 360.
- Header/card links contain descriptive text; icon-only controls carry labels.
