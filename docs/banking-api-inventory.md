# DamFi Banking API Inventory

**Date:** 2026-12-06 · **Environment:** local production build, Noah sandbox · **Verdict:** PARTIAL (provider execution blocked)

Method: source inspection, schema inspection, actual HTTP requests, provider sandbox responses and Playwright. No route is PASS merely because it returns HTTP 200.

## API routes

| Route | Method | Auth | Provider / DB effect | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| /api/auth/signup | POST | public, IP rate limit | users, session | PASS | signup + session; 5/10m limit; E2E |
| /api/auth/login | POST | public, IP rate limit | sessions | PASS | login; 30/5m limit; 429 verified |
| /api/auth/logout | POST | session | session delete | PASS | E2E |
| /api/auth/logout-all | POST | session | all sessions delete | PASS | route + E2E auth |
| /api/health | GET | public | DB ping | PASS | HTTP 200 |
| /api/rates | GET | public | CoinGecko display-only | PARTIAL | not execution pricing; failure returns null |
| /api/wallet | GET | customer | balances, policies | PASS | own balance only; HTTP 200 |
| /api/transactions | GET | customer | transactions | PASS | session-scoped |
| /api/transfers/internal | POST | customer + KYC | atomic debit/credit + balanced journal | PASS | USD 1 journal test; replay duplicate; overdraft 400; self 400; invalid 404 |
| /api/transfers/crypto | POST | customer + KYC | journal debit + Noah withdraw | BLOCKED | route implemented; no crypto balance; journal added |
| /api/payouts/countries | GET | customer | Noah channel countries | PASS | real discovery |
| /api/payouts/channels | GET | customer | customer-scoped channels | PASS | ACH and Fedwire discovered |
| /api/payouts/form | GET | customer | Noah FormSchema | PASS | actual schema returned |
| /api/payouts/prepare | POST | customer + KYC, limit | Noah prepare | BLOCKED | ACH full form → 404; NGN → 500 Unexpected |
| /api/payouts | POST | customer + KYC, limit | journal debit + Noah sell | BLOCKED | no prepare contract; no payout attempted |
| /api/kyc | GET | customer | provider status sync | PASS | verified status from Noah |
| /api/kyc | POST | customer, limit | hosted onboarding URL | PASS | existing verified customer; no fake verification |
| /api/receive/accounts | GET | customer | virtual_accounts | PASS | real USD account |
| /api/receive/accounts | POST | customer + KYC, limit | Noah virtual account | PARTIAL | USD exists; EUR restricted; no NGN VA |
| /api/swap | POST | customer | none | UNAVAILABLE | no Noah balance-conversion endpoint |
| /api/bills | GET | customer | none | UNAVAILABLE | no bill provider |
| /api/webhooks/noah | POST | ES384 + IP limit | event + journal, atomic | PARTIAL | signed/dedup/replay/journal PASS; no dashboard delivery |
| /admin/pricing action | server action | admin allowlist + limit | pricing version + audit | PASS | version 1 + audit; admin 200, customer 404 |
| Admin pages | GET | admin allowlist | DB/provider reads | PASS | overview, pricing, costs, revenue, channels, health, ledger, reconciliation, audit |

## Customer UI routes

| Route | Status | Note |
| --- | --- | --- |
| /app | PASS | real balances and activity |
| /app/wallet | PASS | real balances |
| /app/activity | PASS | real history/detail |
| /app/receive | PASS / PARTIAL | real USD account/document; EUR unavailable by policy |
| /app/receive/document | PASS | real account details; print/PDF |
| /app/send | PASS | direct DamFi-to-DamFi transfer; no Noah/quote dependency |
| /app/send/bank | PARTIAL | external provider payout; prepare/quote blocked by missing USDC_TEST |
| /app/send/onchain | BLOCKED | separate crypto withdrawal; no funded crypto balance |
| /app/swap | UNAVAILABLE | honest provider limitation |
| /app/bills | UNAVAILABLE | no provider |
| /app/settings | PASS | KYC state and verification |
| /login, /signup | PASS | rate-limited auth |
| /admin/* | PASS | server-side allowlist |

## Confirmed defects fixed

1. Webhook event was persisted before processing; a failed journal made retry a no-op. Event persistence and financial processing are now one DB transaction.
2. Fiat-deposit webhook credited only a projection. It now posts a balanced provider-settlement/customer-liability journal and links it.
3. Payout and crypto-withdrawal debits now post balanced journals instead of projection-only debits.
4. In-memory rate limiting replaced with PostgreSQL-backed buckets, applied to auth, transfers, payouts, crypto, KYC, receive creation, webhooks and admin pricing.
5. Provider client now has timeouts, GET-only retry policy, structured correlation logging and a circuit breaker; financial writes are never automatically retried.
6. Session cookies become Secure behind HTTPS; explicit local opt-in remains.
7. Security headers and no-store caching for authenticated APIs/pages added.
8. Webhook test cleanup now removes its synthetic journals/accounts/user; no test fixture residue remains.

## Dead / duplicate / misleading routes

- No dead API route or duplicate banking route found.
- /api/rates is display-only and never used for execution.
- /api/swap and /api/bills return honest unavailable states.
- Administration is server-rendered with server actions and server-side allowlist checks; no unauthenticated admin API.