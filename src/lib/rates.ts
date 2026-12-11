import type { AssetCode } from "./assets";

export type Rates = {
  /** USD per 1 unit. Null when no market source is reachable — never invented. */
  rates: Record<AssetCode, number> | null;
  change: Partial<Record<AssetCode, number>> | null;
  live: boolean;
  error: string | null;
  fetchedAt: string | null;
};

const UNAVAILABLE: Rates = {
  rates: null,
  change: null,
  live: false,
  error: "Market data is unavailable right now.",
  fetchedAt: null,
};

/**
 * Indicative reference prices from CoinGecko's public endpoint.
 *
 * These are display-only. They are NOT an execution price and must never be
 * used to move customer balances: an authoritative quote comes from the
 * payments partner at execution time. If the feed fails we return null rather
 * than a hardcoded fallback, so the UI can show an honest unavailable state.
 */
export async function getRates(): Promise<Rates> {
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,usd-coin,euro-coin&vs_currencies=usd&include_24hr_change=true",
      {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(2500),
        headers: { accept: "application/json" },
      },
    );
    if (!res.ok) return { ...UNAVAILABLE, error: `Reference feed returned ${res.status}.` };
    const j = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
    const pick = (id: string): number | undefined => {
      const v = j[id]?.usd;
      return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;
    };
    const btc = pick("bitcoin");
    const eth = pick("ethereum");
    const eur = pick("euro-coin");
    if (!btc || !eth || !eur) return { ...UNAVAILABLE, error: "Reference feed is missing quotes." };
    return {
      live: true,
      error: null,
      fetchedAt: new Date().toISOString(),
      rates: {
        USD: 1,
        EUR: eur,
        USDC: 1, // USD Coin is designed to hold a 1:1 USD peg.
        BTC: btc,
        ETH: eth,
      },
      change: {
        EUR: j["euro-coin"]?.usd_24h_change ?? 0,
        BTC: j.bitcoin?.usd_24h_change ?? 0,
        ETH: j.ethereum?.usd_24h_change ?? 0,
      },
    };
  } catch {
    return UNAVAILABLE;
  }
}

/** True only when a market source responded in this process window. */
export function canQuoteIndicatively(rates: Rates) {
  return Boolean(rates.live && rates.rates);
}

/** A user-facing sentence explaining why a money feature is unavailable. */
export function rateUnavailableMessage(rates: Rates) {
  if (rates.live) return null;
  return rates.error ?? "Market data is unavailable.";
}
