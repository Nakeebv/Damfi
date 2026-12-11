# CPN access and limitations

## What Circle documents

Circle Payments Network (CPN) is a stablecoin payment network for fiat payouts, stablecoin payouts/payins and managed
payments. Participation is manual:

- onboarding as an originating (OFI) or beneficiary (BFI) financial institution;
- an approved relationship and compliance review;
- CPN-specific API keys issued at onboarding (Circle Console keys are not valid for CPN);
- corridors enabled per account and discoverable through `GET /v1/cpn/configurations/enabledRoutes`;
- quotes that can expire in under 30 seconds;
- separate webhook subscriptions and public keys (`/v2/cpn/notifications/...`).

Nigeria is listed as a supported country, and NGN is documented as a payout corridor through NIBSS. That does **not** mean
Damcospace can use it: the account must be provisioned and the route enabled.

## What DamFi has

No CPN participation, no CPN key, no enabled routes and no onboarding evidence. Therefore:

- `getCircleCapabilities().cpnPayouts.available` is `false` with the reason;
- there is no `/api/cpn/*` route and no NGN payout form;
- no quote or payment is simulated;
- the legacy NGN payout integration was removed with the previous provider.

## What would be required to enable it

1. Apply for CPN and complete onboarding as the appropriate participant type.
2. Receive CPN credentials and confirm the account's enabled routes.
3. Implement quote → requirements → payment → onchain transaction → webhook lifecycle against the issued routes.
4. Add travel-rule and beneficiary data handling, RFI handling, refunds and reconciliation.
5. Add a customer-facing payout flow with explicit fees, limits and FX quote expiry.
6. Test against the CPN sandbox and then production with a controlled limit.

Until all of that is done and verified, the feature stays unavailable. A generic payout route that returns success would be a
fake feature and is deliberately absent.
