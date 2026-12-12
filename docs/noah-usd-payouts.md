# Noah USD payout investigation

## Result

Noah does not expose a documented **USD-ledger-to-USD-bank** payout product for this account. Its documented Global Payout product is **crypto-to-fiat**: sell USDC from the platform's Noah digital-currency balance and deliver fiat to a bank.

Therefore `getCapabilities().payouts` remains `false`. The disabled state is not a frontend bug and must not be removed without a real USD funding model.

## Actual sandbox discovery

With the mapped Approved customer:

`GET /channels/sell?Country=US&FiatCurrency=USD&CryptoCurrency=USDC_TEST&CustomerID=…`

returned two real bank channels:

- `BankFedwire`, channel `a4c3f754-094b-5f73-9da9-e0f1cb367f31`, minimum 20, maximum 5,000,000.
- `BankAch`, channel `214eab50-e22b-5e0f-b487-37dc1addee90`, minimum 0, maximum 1,000,000.

Both have dynamic form schemas and a rate of `1`. They are payout channels for a **USDC sell**, not a debit of a DamFi USD ledger balance.

## Noah account model

Official documentation and actual `GET /balances` expose digital-currency balances only. USDC is network-agnostic in Noah. There is no USD fiat account balance or documented USD-funded payout endpoint in the Business API.

## Why the feature remains unavailable

Using `/transactions/sell` would:

- debit a USD customer ledger;
- settle a USDC crypto sale at Noah;
- mix Circle/Noah crypto liquidity with a fiat payout;
- misrepresent a crypto-to-fiat offramp as USD-to-USD.

That is explicitly prohibited. No fake beneficiary, quote, transaction or payout was created.

## Required provider action

DamFi needs Noah to confirm and authorize a USD-funded payout/account model, or a separate licensed fiat payout provider. Then beneficiary management, quote, reservation, submission and settlement can be enabled against the documented API.
