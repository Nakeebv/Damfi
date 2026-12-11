# Visual Direction Decision

## 1. Three directions explored

### Direction A — "Meridian" (premium international bank)

- **Colour:** deep navy, ivory, restrained gold; low saturation.
- **Type:** high-contrast serif headlines, humanist sans body.
- **Navigation:** slim horizontal rail, account switcher, private-bank tone.
- **Dashboard:** large serif balance, few actions, conservative tabular activity.
- **Wallet:** certificate-like account panels with engraved labels.
- **Transactions:** statement lines, muted status marks.
- **Mobile:** bottom bar with a "Private" drawer.
- **Interaction:** slow, ceremonial fades.

**Assessment:** credible and calm, but too close to legacy private banking. It underserves the crypto/digital-asset half of the product and would feel like a different company on the wallet screens.

### Direction B — "The Ledger" (chosen)

- **Colour:** warm bone canvas, near-black ink, one cobalt current; semantic green/red/amber only for money states.
- **Type:** IBM Plex Sans for UI, Plex Serif for editorial moments, Plex Mono with tabular figures for every amount.
- **Navigation:** grouped sidebar (Workspace / Move money), persistent environment honesty banner, intentional mobile tab bar + More sheet.
- **Dashboard:** an account statement — position, allocation, dense asset ledger, status, recent activity — not a card grid.
- **Wallet:** instrument panels with rail labels and provider-issued fields.
- **Transactions:** high-density rows, mono amounts, text + dot status, day grouping, receipt drawer.
- **Mobile:** 390px-first composition; compact tab labels, relative timestamps, no horizontal overflow.
- **Interaction:** 110/180/260ms feedback, hairline focus rings, reduced-motion respected.

**Assessment:** distinctive without being theatrical. It carries both fiat and digital assets, reads as serious financial software, and its ledger metaphor scales to every screen. Chosen.

### Direction C — "Current" (crypto-native global wallet)

- **Colour:** near-black, electric accent, gradient meshes.
- **Type:** geometric display + compressed sans.
- **Navigation:** floating dock and full-screen sheets.
- **Dashboard:** bento grid, large token tiles, animated sparklines.
- **Wallet:** chain-first asset cards.
- **Transactions:** icon-led feed.
- **Mobile:** gesture-heavy.
- **Interaction:** springy, continuous motion.

**Assessment:** energetic and memeable, but it is the generic AI/crypto aesthetic the brief explicitly rejects: decorative gradients, repeated rounded tiles, meaningless charts. It also weakens trust for a product handling USD balances and bill payments.

## 2. Comparison

| Criterion | A Meridian | B The Ledger | C Current |
| --- | --- | --- | --- |
| Trust for fiat balances | High | High | Medium |
| Fits crypto + fiat | Low | High | High |
| Distinctive vs AI dashboards | Medium | **High** | Low |
| Information density | Medium | **High** | Low |
| Mobile intent | Medium | **High** | Medium |
| Accessibility risk | Low | Low | Medium |
| Implementation cost | Medium | Medium | High |

## 3. Decision

**Direction B — "The Ledger"** is the system of record.

Rationale:

1. The audience is international freelancers, remote workers and small businesses receiving USD and settling locally. They need clarity and proof, not spectacle.
2. A statement metaphor makes provider status, pending outcomes and fees legible — the product's integrity rules become visible design.
3. Warm paper + ink + one cobalt accent is uncommon in fintech dashboards and avoids both "neon crypto" and "generic SaaS card grid".
4. Monospaced, tabular figures are the correct typographic choice for money and give the product a recognisable voice at every size.
5. It scales from a 360px phone to a 1440px statement without a separate mobile design language.

## 4. Industry-tool input (and what was rejected)

The installed UI UX Pro Max design-system generator proposed a "Minimalism & Swiss Style" foundation (accepted) and, for a crypto-fintech query, Orbitron/Exo 2 with gold + purple (rejected). The rejected proposal is the standard crypto template; the accepted principles were Swiss grid discipline, focus-state requirements, typographic hierarchy and accessible chart rules.

## 5. Revision 2 — Forest Ledger (current)

A later revision replaced the intermediate "Liquid Glass" direction with an exact brand system. The brief supplied a
seven-value forest palette and asked for a white/warm-white product with forest identity, not a glass aesthetic. The
implemented system is **Forest Ledger**:

- Warm-paper canvas (#F6F5EF) with deep forest (#1E3A2E, #0F1F17) and bone (#C7CBB8) as the action colour.
- Solid surfaces, 1px hairlines, radius scale 2/4/6/10/12/16. No gradients, no glassmorphism, no glow.
- IBM Plex Serif for editorial statements and balances; Manrope for UI; Plex Mono for references and metadata.
- A solid 15.5rem sidebar and 4.5rem utility bar on desktop; a mobile bottom tab bar with a More sheet.
- A hand-designed dark theme built on the same palette, not an automatic inversion.
- The original ledger discipline remains: real ledger data only, no fabricated balances or activity, unavailable features
  stay unavailable, and status is always written as text plus a dot.

The intermediate glass direction is retained only as history in the repository's earlier screenshots. The design-system
file and `/design` route document the current tokens.

## 6. Evidence

- Current desktop, tablet, mobile and dark captures: [`docs/screenshots/`](screenshots/).
- Previous visual design (before this revision): [`docs/screenshots-clean/`](screenshots-clean/).
- Living tokens/components: `/design`.
- Rationale and rules: [`docs/design-system.md`](design-system.md).