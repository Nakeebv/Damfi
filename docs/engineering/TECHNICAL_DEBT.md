# Technical debt and risk register

## P0

- **Chainstack live activation BLOCKED:** no endpoints; no WebSocket/backfill or dual-provider disagreement evidence. Owner: operations. Remediation: provision endpoints and run health/transaction checks.
- **Noah USD-to-USD payout BLOCKED:** provider product is crypto-to-fiat; do not enable sell as a USD payout.

## P1

- **External scheduler unverified:** cron endpoints are authenticated but no production scheduler evidence exists.
- **Polygon fallback reliance:** healthy now, but public RPC availability is not an SLA.
- **Statement PDF download UX:** browser print/Save-as-PDF is used; no server-side signed PDF catalog. Mitigated by persisted metadata/integrity hash.
- **Noah fiat reconciliation:** customer/KYC only; no supported account/payment/payout retrieval for full reconciliation.

## P2

- **Statement multi-page visual test:** pagination helper tested, but no large live statement PDF was generated.
- **Fiat receipt provider rail details:** only rendered when persisted; internal P2P has no provider reference.
- **Provider disagreement detection:** implemented architecture not live-tested without two providers.

## P3

- Legacy design-page examples and no-op documentation references.
- Additional admin filtering/pagination for large datasets.
