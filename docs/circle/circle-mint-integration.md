# Circle Mint integration

## What Circle Mint is

A business treasury account for institutional customers. It provides:

- business fiat balances (`GET /v1/businessAccount/balances`)
- wire bank accounts and verified funding instructions
- fiat deposit records
- transfers (minting USDC to a verified address)
- payouts (redeeming USDC to a verified bank account)
- cross-currency trades for the business's own funds

It is **not** a customer wallet product and does **not** provide individual customer USD account numbers. A virtual account,
when enabled, belongs to the business's linked bank account.

## Eligibility

Circle documents Mint as institutional only, with business onboarding, jurisdiction review and approval. This repository
contains no evidence that Damcospace has been approved for Mint. Consequently:

- `CIRCLE_MINT_ENABLED` is false;
- no balance, instruction or receipt is shown;
- no Mint call is made.

## What is implemented

| Operation | Function | Route |
| --- | --- | --- |
| Read balances | `getMintBalances` | `GET /api/admin/circle/mint` |
| List wire accounts + instructions | `syncMintBankAccounts` | `POST /api/admin/circle/mint` |
| List fiat deposits | `syncMintDeposits` | `POST /api/admin/circle/mint` |
| Local mirror | `storedMintBankAccounts`, `storedMintDeposits` | admin page |
| Allocate a completed receipt | `postMintAllocation` | `POST /api/admin/circle/mint/allocate` |
| Redemption helper (treasury) | `createRedemption` | service only; requires `CIRCLE_MINT_REDEMPTIONS_ENABLED` |

## Receipt allocation

Business wires are not customer money. A completed deposit stays `unmatched` until an administrator:

1. identifies the sender / reference;
2. selects the customer by email;
3. enters a reason (audited);
4. confirms allocation.

The route posts a balanced journal (Circle Mint cash → customer liability), creates a `transactions` row with
`circle_ref = mint:{depositId}`, and marks the receipt allocated. Unidentified receipts remain in the exception queue and are
never assigned by guesswork.

## Redemption

`createRedemption` is a business treasury operation, not a customer withdrawal. It requires the explicit flag and a verified
bank account. It is not exposed in the customer UI. No redemption has been executed or verified.

## Limitations

- No customer virtual accounts are invented.
- No ACH support is claimed. Circle documents several rails; DamFi has not verified which are enabled for this account.
- No Mint fee or limit is hardcoded; Circle's pricing is commercial and account-specific.
- No balance is copied into a customer ledger balance without allocation.
- Live verification is blocked: no Mint credentials or account approval.
