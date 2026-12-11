# CCTP status

## What CCTP is

Cross-Chain Transfer Protocol moves USDC (and EURC, and registered third-party tokens in V2) natively between supported
chains by burning on the source and minting on the destination. It requires:

1. an on-chain approve and `depositForBurn`;
2. an attestation from Circle's Iris service;
3. `receiveMessage` on the destination chain.

There is no "transfer for me" REST endpoint. Fees are route-dependent; Standard finality is free, Fast finality is paid in
basis points and deducted from the minted amount. Recovery is idempotent at the contract level.

## Decision

**Not implemented.** DamFi does not offer a cross-chain transfer or bridge product. Customer withdrawals are same-chain
transfers of USDC to an external address. Adding CCTP would introduce contract calls, attestation polling, destination-chain
execution and failure recovery without a product requirement.

CCTP is also not a conversion service and cannot pay out fiat. It is not used as a substitute for either.

## If it is added later

- Use CCTP V2, not V1 (except chains that still require V1).
- Submit `depositForBurn` through a treasury/customer wallet with an explicit fee cap.
- Persist the burn transaction hash, nonce and source domain.
- Poll the attestation service with bounded retries.
- Execute mint on the destination with an idempotent, audited handler.
- Reconcile unmatched burns and mints; never credit a customer from a burn alone.
- Add a customer-visible cross-chain state machine with explicit fees and finality expectations.

No CCTP code, route or UI exists in this repository.
