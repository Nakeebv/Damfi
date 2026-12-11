# DamFi Frontend Architecture

## 1. Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.4.6 (App Router, React Server Components) |
| UI | React 19.2.6 + TypeScript 5.9 (strict) |
| Styling | Tailwind CSS v4 (CSS-first tokens in `src/app/globals.css`) |
| Primitives | Radix UI via shadcn/ui (`radix-nova` base) |
| Forms | react-hook-form + zod (client and server schemas shared) |
| Data | PostgreSQL 18 + Drizzle ORM 0.45 |
| Crypto provider | Circle Wallets and Circle Mint (server-only REST) |
| Testing | Playwright 1.65 + axe-core 4.14 |
| PWA | Web manifest, service worker, maskable icons |

## 2. Route map

| Route | Type | Purpose |
| --- | --- | --- |
| `/` | Static marketing | Product proposition, hero composition, four genuine capabilities, CTA |
| `/login`, `/signup` | Server + client form | Session creation; redirects authenticated users to `/app` |
| `/app` | Dynamic | Overview statement, position, account status, activity, reference prices |
| `/app/wallet` | Dynamic | Balances ledger and receiving-account status |
| `/app/receive` | Server (session + QR) | USD/EUR accounts and the public tag/QR |
| `/app/send` | Dynamic | Internal transfer, gated bank payout, gated on-chain withdrawal |
| `/app/swap` | Dynamic | Conversion is unavailable; no execution path exists |
| `/app/bills` | Dynamic | Bill payments are unavailable; no biller is listed |
| `/app/activity` | Dynamic | Search, filters, day grouping, detail sheet |
| `/app/settings` | Dynamic | Profile, verification, security, appearance, install, support |
| `/pay/[tag]` | Dynamic public | Payment link landing; no balances or account numbers |
| `/docs` | Internal, noindex | Architecture, routes, provider contracts, go-live checklist; allowlisted developers only |
| `/design` | Internal, noindex | Living style guide; allowlisted developers only |
| `/api/*` | Route handlers | Auth, wallet, transactions, transfers, receive, payouts, KYC, webhooks |

## 3. Rendering and state

- **Server components** handle session checks (`getCurrentUser`), the QR generation, and static documentation.
- **Client islands** own interactive state: the wallet provider, forms, tabs, dialogs and sheets.
- `WalletProvider` fetches `/api/wallet`, refreshes on window focus and every 45 seconds, and exposes the capability matrix. It does not invent or cache financial state locally.
- The overview is a client view wrapped by a server page so the route can export metadata.
- No global state library is used; the only shared state is the authenticated wallet context.

## 4. API surface

| Method | Route | Behaviour |
| --- | --- | --- |
| POST | `/api/auth/signup` | Validated account creation; zero starting balance; rate-limited; same-origin |
| POST | `/api/auth/login` | scrypt verification; rate-limited |
| POST | `/api/auth/logout`, `/logout-all` | Session revocation |
| GET | `/api/wallet` | Balances, reference prices, accounts, recent activity, capabilities |
| GET | `/api/transactions` | Customer-scoped activity, limit ≤ 200 |
| GET/POST | `/api/kyc` | Partner status sync / hosted onboarding; 503 without a partner |
| POST | `/api/receive/accounts` | Partner-issued USD/EUR account; 503 without a partner |
| GET | `/api/payouts/countries`, `/channels`, `/form` | Live provider destinations, channels, JSON-Schema forms |
| POST | `/api/payouts/prepare`, `/api/payouts` | Authoritative quote, then pending payout |
| POST | `/api/transfers/crypto` | Signed withdrawal with Travel Rule; 503 without a partner |
| POST | `/api/transfers/internal` | Atomic ledger transfer between customers |
| POST | `/api/swap` | **501** — conversion is not offered |
| POST | `/api/bills` | **501** — bill payments are not offered |
| POST | `/api/webhooks/circle` | Signature-verified, deduplicated Circle v2 events |
| GET | `/api/health` | Database liveness |

## 5. Data model

| Table | Purpose |
| --- | --- |
| `users` | Identity, hashed password, @tag, country, KYC status, partner customer id |
| `sessions` | SHA-256 of a random token, expiry, customer FK |
| `balances` | One row per (customer, asset); numeric(30,8) |
| `transactions` | Signed amount, fee, status, title, counterparty, unique provider ref, JSON metadata |
| `virtual_accounts` | Partner-issued USD/EUR details, rails, related payment methods |
| `webhook_events` | Deterministic event identity for deduplication + raw payload |

## 6. Ledger invariants

1. A balance row is the only source of a customer's funds.
2. A debit is a conditional `UPDATE ... WHERE amount >= ?`; no read-then-write race.
3. Every movement writes a transaction row in the same database transaction.
4. Provider references are unique; retried webhooks cannot double-credit.
5. Payout/withdrawal debits use the provider's authorised amount and remain `pending` until the webhook.
6. Failed provider transactions are reversed explicitly; unresolved outcomes stay pending.
7. No seed runs on signup and no fallback creates funds.

## 7. Authentication and security

- Passwords: Node `scrypt` with a random salt; comparison with `timingSafeEqual`.
- Sessions: 32 random bytes, stored as SHA-256; httpOnly, SameSite=Lax, Secure behind HTTPS, 30 days.
- CSRF: same-origin check on state-changing routes plus SameSite cookies.
- Rate limiting: PostgreSQL fixed-window buckets shared across instances.
- Authorization: every query is scoped to the session customer; customer IDs are never accepted from request bodies.
- Provider secrets stay server-side; no `CIRCLE_*` value is exposed through `NEXT_PUBLIC_*`.
- Provider errors are logged server-side and returned to customers as a generic failure; raw provider wording never reaches the browser.
- Internal `/docs` and `/design` surfaces require a signed-in email in `DAMFI_INTERNAL_EMAILS` in deployed environments.
- Provider errors are normalised; raw provider payloads are not returned to the browser.
- Webhooks verify Circle ECDSA-SHA256 over the raw body and deduplicate by `notificationId`.

## 8. Capability gating

`src/lib/capabilities.ts` is the single decision point:

- deposits and withdrawals require `CIRCLE_WALLETS_ENABLED` plus valid Circle credentials;
- fiat receiving, payouts, hosted KYC, conversion and bills are always false;
- no provider-backed capability is true without an explicit operator switch.

The UI renders from this matrix. Unavailable capabilities show a plain unavailable state, never a simulated success. This is the core integrity rule of the product.

## 9. Provider boundary (Circle)

- Wallets API host: `https://api.circle.com` for both testnet and mainnet; the key prefix selects the environment.
- Auth: `Authorization: Bearer PREFIX:ID:SECRET`; entity-secret ciphertext is re-encrypted per mutating request.
- Wallet sets group customer wallets; EVM wallets in a set share an address across EVM chains. Solana uses a separate address.
- Deposits: the customer receives a Circle-generated address per network; a verified v2 webhook triggers an authoritative
  `GET /v1/w3s/transactions/{id}` read before any credit.
- Withdrawals: DamFi reserves funds, reviews, then submits `POST /v1/w3s/developer/transactions/transfer`; Circle's terminal
  state settles or releases the reservation.
- Webhooks: `transactions.inbound` and `transactions.outbound`, verified with ECDSA-SHA256 and `X-Circle-Key-Id`.
- Circles Mint is a business treasury product; its balances and wire instructions are never customer balances.
- CPN fiat payouts are unavailable until participation is approved.
- Contracts are implemented against Circle's published OpenAPI; live verification is **BLOCKED** without account credentials.

## 10. Design system integration

The current UI layer is **Forest Ledger**:

- tokens (the exact supplied bank palette plus warm-paper surfaces) live in `src/app/globals.css`;
- fonts are self-hosted (IBM Plex Serif, Manrope, IBM Plex Mono) via `next/font/local`;
- brand constants are in `src/lib/brand.ts`;
- primitives are in `src/components/ui`; product components in `src/components/{finance,shell,tx}`;
- the app shell uses a 15.5rem solid sidebar, a 4.5rem utility bar and a mobile bottom tab bar with a More sheet;
- surfaces are solid with 1px hairlines; no glass, gradients or glow.

There are no per-page colour values. See `docs/design-system.md` for the full token contract.

### Styling pipeline incident

The reported "unstyled HTML" preview was a stale `next start` process serving a build manifest whose hashed CSS chunk had been replaced by a later `next build`. The CSS request returned HTTP 500. Restarting the preview from the current build fixed it; no CSS workaround was used. Full analysis: `docs/root-cause-styling.md`. `npm run check:preview` now guards the live stylesheet and fonts.

## 11. Testing

```
npm run typecheck
npm run lint
npm run build
npm run test:e2e        # desktop + 390px mobile
npm run verify:env      # offline environment isolation
npm run verify:circle   # mocked Circle transport, webhook and ledger tests
```

The Playwright suite covers branding/metadata/PWA, customer-facing demo terminology, navigation interactions (sidebar,
account menu, theme toggle, mobile sheet and tab bar), all five breakpoints (no horizontal overflow, including signed-out
auth pages), and axe WCAG 2.0/2.1/2.2 AA on customer, auth and internal routes in both viewports and both themes.
Screenshots are captured by `npm run capture:screenshots`.

## 12. Deployment notes

- Required: `DATABASE_URL`, `APP_URL`, `COOKIE_SECURE=true` behind HTTPS.
- Circle mode: `CIRCLE_ENV`, `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`, `CIRCLE_WALLETS_ENABLED`.
  Environment isolation and credentials are documented in `docs/circle/authentication-and-configuration.md`.
- Run migrations with `npm run db:generate && npm run db:migrate`.
- Multi-instance: replace the in-process limiter with a shared store and move rate-limit counters off local memory.
- Observability: `/api/health` for liveness; webhook event table for reconciliation.

## 13. Known limits

- No email provider: password recovery and email verification are unavailable; the login page directs customers to support.
- No 2FA/authenticator enrolment.
- No conversion or bill-payment provider.
- No live Circle credentials, so provider contracts are implemented and mock-tested but unverified in this environment.
- The local dev HMR socket is blocked by the environment proxy; verification uses the production build.
- No native iOS or Android project exists; see `docs/native-platforms.md`. Native delivery is BLOCKED, not replaced by the PWA.
- Full Figma frame trees were not accessible without an authenticated session; see `docs/figma-research.md`.