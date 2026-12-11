# Wallet creation and ownership

## Wallet set

DamFi uses one wallet set per environment. If `CIRCLE_WALLET_SET_ID` is set, the service reads it from Circle and persists it.
Otherwise it creates a set named `CIRCLE_WALLET_SET_NAME` and stores it in `circle_wallet_sets`. The create request uses a
deterministic UUID v5 idempotency key derived from environment + name, so a retry after a timeout cannot create a second set.

Wallet sets are not per-customer containers. Creating one set per customer would exhaust Circle's 1,000-set limit.

## Customer wallet

`ensureCustomerWallet(userId, networkId)`:

1. Resolve the network from the DamFi catalogue.
2. Select the environment's Circle chain code (`BASE` or `BASE-SEPOLIA`, etc.).
3. Look up `circle_wallets` by `(user_id, blockchain)`.
4. If absent, call `POST /v1/w3s/developer/wallets` with:
   - `walletSetId`
   - one blockchain
   - `count: 1`
   - `accountType: SCA` for EVM, `EOA` for Solana
   - `metadata: [{ name, refId: userId }]`
   - a deterministic UUID v5 idempotency key
   - a fresh entity-secret ciphertext
5. Verify the returned wallet is on the requested chain and its `refId` is not a different customer.
6. Persist the Circle wallet id, address, chain, state and ownership. A unique constraint on `(user_id, blockchain)` resolves
   a concurrent create race by re-reading the row.

Circle assigns the address; DamFi never generates or invents one. No address is returned before Circle returns a wallet.

## Treasury wallet

`ensureTreasuryWallet(networkId)` performs the same flow with `purpose = 'treasury'`, `userId = null`, and `refId =
"damfi-treasury"`. It is created only through `POST /api/admin/circle/treasury` and is never shown as a customer wallet.

Withdrawals use the treasury wallet for the chain when one is registered, because internal ledger transfers can move a
customer's entitlement without moving the underlying tokens. If no treasury wallet exists, the customer's own wallet is used
and must hold enough provider balance.

## Ownership enforcement

- `getOwnedWallet(userId, walletRecordId)` filters by `id`, `user_id` and `purpose = 'customer'`. A mismatch is a 404.
- No API accepts a Circle wallet id from the client.
- Webhook wallet resolution is by `circle_wallet_id` in the database, never by a customer field in the payload.
- Admin pages are gated by the email allowlist; provider operations additionally require an explicit action.

## Balances

`GET /v1/w3s/wallets/{id}/balances` returns Circle token balances. DamFi displays them separately from the ledger balance and
labels them as provider balances. They do not affect spendable funds and are never summed into a customer balance.

## Supported networks

USDC: Base, Ethereum, Polygon PoS, Solana, Arbitrum, Optimism.
The exact chain code and token id per environment are in `src/lib/circle/catalog.ts`, sourced from Circle's token table.
EURC and other tokens are documented by Circle but not enabled for DamFi custody until separately verified.

## Failure modes

| Condition | Behaviour |
| --- | --- |
| Wallets disabled | HTTP 503 from the deposit-address route; UI unavailable state |
| Credentials missing | Startup accepts a disabled integration; operations return 503 |
| Circle 4xx on wallet creation | Safe message; no wallet row is written |
| Circle 5xx/timeout on wallet creation | No row is written; a retry uses the same idempotency key |
| Duplicate customer wallet | Database unique index returns the existing row |
| Returned wallet on another chain | Rejected with `circle_wallet_mismatch`; no row written |
