# Crypto transaction receipts

Customer crypto activity uses the existing Forest Ledger detail sheet. The receipt fetches `/api/circle/transactions/:id` for the customer-owned Circle transaction and displays only stored provider/chain evidence.

## Receipt structure

- Amount, outcome/status and type.
- Network, date, DamFi fee, total debit.
- Provider fee when Circle returns one.
- Gas used and native gas fee when the tracker observed them.
- Circle provider status and independent chain state.
- Full transaction hash with copy action.
- Testnet-aware block explorer link.
- From/to addresses with copy actions.
- Lifecycle timeline built only from stored timestamps:
  - withdrawal request/reservation;
  - approval;
  - provider submission;
  - chain observation/finality;
  - completion/failure;
  - deposit discovery, chain finality and ledger credit.
- Review reasons only for genuinely policy-held withdrawals.

Printing uses a dedicated body-level A4 document, not the application screen. The document uses the real DamFi logo, brand name and “Transaction Receipt” heading. Verified example: one A4 page (`/docs/evidence/crypto-receipt-a4.pdf`, `/docs/evidence/crypto-receipt-a4.png`).

No timeline event, confirmation, block, hash or fee is fabricated.

## Explorer configuration

Sandbox transactions use testnet explorers:

- Ethereum Sepolia: `sepolia.etherscan.io`
- Base Sepolia: `sepolia.basescan.org`
- Arbitrum Sepolia: `sepolia.arbiscan.io`
- Optimism Sepolia: `sepolia-optimism.etherscan.io`
- Polygon Amoy: `amoy.polygonscan.com`
- Solana Devnet: Solscan with `cluster=devnet`

Mainnet explorers are used only for production-configured networks. Links require an actual provider hash.

## Verified examples

Automatic Base Sepolia withdrawal:

- DamFi withdrawal `ca8aabee-c0e3-461a-bc7a-63b77777ae1a`
- Circle transaction `a874aede-1fce-5101-8d69-b3c991df727f`
- Hash `0xda3c1824…`
- Block `70,897,838`, 1,193 confirmations, finalized
- Explorer `https://sepolia.basescan.org/tx/0xda3c...`
- Source: treasury `0x1d090f…`; destination `0xc889…`
- DamFi fee `0.03 USDC`; Circle network fee `0.0000012351075 USDC`; gas fee `0.0000007773675 ETH`

Historical Ethereum Sepolia deposit and withdrawal receipts also load independently tracked chain data and testnet explorer links.

## Limitations

- Solana receipt UI is implemented through the same chain fields but no live Solana transaction was available for verification.
- Tron is not a configured DamFi network and is not offered.
- Missing provider hashes produce no explorer link and no invented hash.
