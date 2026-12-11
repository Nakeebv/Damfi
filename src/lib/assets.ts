// Client-safe asset metadata + formatting helpers.
// No gradients, no glyph emoji: an asset is identified by its ticker,
// rendered in the mono face like a ledger instrument.

export type AssetCode = "USD" | "EUR" | "USDC" | "BTC" | "ETH";

export type AssetMeta = {
  code: AssetCode;
  name: string;
  kind: "fiat" | "stable" | "crypto";
  decimals: number;
  /** Typographic symbol. Fiat only — crypto is always shown by ticker. */
  symbol: string | null;
  note: string;
};

export const ASSETS: Record<AssetCode, AssetMeta> = {
  USD: { code: "USD", name: "US Dollar", kind: "fiat", decimals: 2, symbol: "$", note: "US dollar account" },
  EUR: { code: "EUR", name: "Euro", kind: "fiat", decimals: 2, symbol: "€", note: "Euro account" },
  USDC: { code: "USDC", name: "USD Coin", kind: "stable", decimals: 2, symbol: null, note: "Digital dollar" },
  BTC: { code: "BTC", name: "Bitcoin", kind: "crypto", decimals: 8, symbol: null, note: "Bitcoin network" },
  ETH: { code: "ETH", name: "Ether", kind: "crypto", decimals: 6, symbol: null, note: "Ethereum network" },
};

export const ASSET_CODES = Object.keys(ASSETS) as AssetCode[];
export const FIAT_CODES: AssetCode[] = ["USD", "EUR"];
export const CRYPTO_CODES: AssetCode[] = ["USDC", "BTC", "ETH"];
export const SPENDABLE: AssetCode[] = ["USD", "USDC"];

/** Platform conversion fee, in percent. Only applied where a quote exists. */
export const SWAP_FEE_PCT = 0.5;

export function isAsset(x: unknown): x is AssetCode {
  return typeof x === "string" && x in ASSETS;
}

/** Trim trailing zeros without ever hiding a meaningful fraction. */
export function trimNumber(value: number, decimals: number) {
  const fixed = value.toFixed(decimals);
  if (!fixed.includes(".")) return fixed;
  return fixed.replace(/\.?0+$/, "");
}

export function fmtAmount(
  value: number | string,
  asset: AssetCode,
  opts: { sign?: boolean; code?: boolean; compact?: boolean } = {},
) {
  const n = Number(value);
  const meta = ASSETS[asset];
  const abs = Math.abs(Number.isFinite(n) ? n : 0);
  const sign = opts.sign ? (n > 0 ? "+" : n < 0 ? "−" : "") : n < 0 ? "−" : "";

  let body: string;
  if (opts.compact && abs >= 10_000) {
    body = abs.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
  } else if (meta.kind === "fiat" || asset === "USDC") {
    body = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  } else {
    body = trimNumber(abs, meta.decimals);
  }

  const prefix = meta.symbol && !opts.code ? meta.symbol : "";
  const suffix = !meta.symbol || opts.code ? ` ${asset}` : "";
  return `${sign}${prefix}${body}${suffix}`;
}

export function fmtUsd(n: number, compact = false) {
  const value = Number.isFinite(n) ? n : 0;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: compact ? 0 : 2,
  });
}

/** Generic fiat formatting for payout/bill currencies (NGN, GHS, KES…). */
export function fmtFiat(n: number, currency: string, opts: { compact?: boolean } = {}) {
  const value = Number.isFinite(n) ? n : 0;
  try {
    return value.toLocaleString("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      notation: opts.compact ? "compact" : "standard",
      maximumFractionDigits: 2,
    });
  } catch {
    return `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${currency}`;
  }
}

export function toNum(x: unknown) {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

/** Percentage change with a fixed one-decimal convention. */
export function fmtPct(n: number) {
  if (!Number.isFinite(n)) return "—";
  const s = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${s}${Math.abs(n).toFixed(2)}%`;
}
