# Figma Research Notes

**Date:** 2026-12-04
**Access:** public file shells + file thumbnails. Full frame trees, component properties, variables and assets require an authenticated Figma session, which this environment does not have.

## 1. What could be inspected

| Reference | Access obtained | Observed |
| --- | --- | --- |
| Liquid Glass — Fintech App (Light & Dark) | File shell + public cover thumbnail | Split light/dark mobile concept: soft grey-lilac atmosphere; translucent white cards with large radii; "ACCOUNT BALANCE" label; oversized balance; black pill Send/Request; circular glass icon buttons; transaction-history pill; dark variant on near-black with dark glass cards. |
| Cashie — Wallet / FinTech UI kit | File shell + public thumbnail at the supplied node | Dark onboarding frame with a 3D coin, country selector, single "Next" action. Confirms a mobile-first, one-decision-per-screen onboarding pattern. |
| Paya — Wallet / Finance | File shell + public thumbnail of the Home frame | Mobile home with Bank/Crypto segmented switch, balance card, four quick actions in a row, promo panel, recent transactions and bottom navigation. Orange branding is reference-only. |

## 2. Principles adopted

- **Atmosphere first:** a soft gradient canvas in light mode, near-black with faint colour glows in dark mode. Not a flat white admin shell.
- **Glass with restraint:** blur/transparency on navigation, balance surfaces, sheets, and a few marketing panels. Dense lists and forms sit on high-opacity surfaces for legibility.
- **Large radii, fine borders and highlights:** 20–32px panels, 1px translucent borders, inner top highlight, soft ambient shadow.
- **Pill actions:** primary actions are solid ink/white pills; secondary actions are translucent pills; circular glass icon buttons for quick actions.
- **Balance-first mobile hierarchy:** balance card, quick actions, then activity. Tab switch for account classes where relevant.
- **One decision per screen** in onboarding and send flows.
- **Bottom navigation** with a clear active pill, plus a "More" sheet for secondary destinations.
- **Light and dark parity** as first-class themes.

## 3. What was not copied

- No reference logo, wordmark, copy, illustration, icon set or screen composition.
- No orange Paya palette, no 3D coin asset, no "Earn 8.25% APY" or similar promotional claims.
- No frame was exported from Figma, so no proprietary asset or font file is in the repository.

## 4. DamFi interpretation

DamFi keeps its own cobalt/teal identity, its D/F symbol and its ledger discipline. The glass material is used to create depth and a contemporary wallet feel, not to decorate every surface. Typography is Sora (display/figures) + Manrope (UI), self-hosted under the SIL OFL. Status is always written, not implied by colour; unavailable provider features remain explicit.

## 5. Limitation

Because the full Figma documents were not accessible, exact variables, component spacing tokens, frame inventories and secondary screens (transfer, settings, KYC) could not be verified. This is recorded as **UNVERIFIED** in the final report; the implementation is an original interpretation of the public thumbnails and the brief's descriptions, not a pixel match.
