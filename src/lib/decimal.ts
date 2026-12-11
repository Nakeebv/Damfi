/**
 * Exact decimal arithmetic for financial values.
 *
 * Money never passes through IEEE-754 floating point on its way to the ledger.
 * Values are parsed into a signed integer scaled by 10^18 ("units"). The scale
 * is larger than every asset DamFi settles (USDC/EURC use 6, BTC uses 8,
 * Circle returns decimal strings), so parsing token amounts is exact.
 *
 * The database stores numeric(30, 8); `toDbFixed8` is the only conversion into
 * that representation and refuses to silently truncate a meaningful fraction.
 */

export const DECIMAL_SCALE = 18;

/**
 * Scale of the PostgreSQL ledger columns (numeric(30,8)). A token whose
 * precision is finer than this cannot be represented exactly by the ledger and
 * must not be enabled for customer custody.
 */
export const LEDGER_DECIMAL_SCALE = 8;

export function isLedgerPrecisionCompatible(decimals: number, ledgerScale = LEDGER_DECIMAL_SCALE): boolean {
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= ledgerScale;
}

export function assertLedgerPrecision(decimals: number, label = "Token"): void {
  if (!isLedgerPrecisionCompatible(decimals, LEDGER_DECIMAL_SCALE)) {
    throw new DecimalError(
      `${label} has ${decimals} decimals; the DamFi ledger supports at most ${LEDGER_DECIMAL_SCALE}`,
    );
  }
}
const SCALE_FACTOR = 10n ** BigInt(DECIMAL_SCALE);

const DECIMAL_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export class DecimalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecimalError";
  }
}

/** Parse a decimal string (or a safe integer) into 18-decimal scaled units. */
export function parseDecimal(value: string | number | bigint): bigint {
  if (typeof value === "bigint") return value * SCALE_FACTOR;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new DecimalError("Amount must be finite");
    // Legacy callers still pass Numbers. Their shortest round-trip decimal is
    // used, which is the exact value the caller wrote for ordinary amounts.
    // New financial code must pass strings so no binary artifact can appear.
    let text = value.toString();
    if (text.includes("e") || text.includes("E")) {
      text = value.toFixed(DECIMAL_SCALE).replace(/0+$/, "").replace(/\.$/, "");
    }
    return parseDecimal(text);
  }

  const trimmed = value.trim();
  if (!DECIMAL_RE.test(trimmed)) throw new DecimalError("Amount must be a plain decimal string");
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole, fraction = ""] = unsigned.split(".");
  if (fraction.length > DECIMAL_SCALE) {
    throw new DecimalError(`Amount has more than ${DECIMAL_SCALE} decimal places`);
  }
  const scaled = BigInt(whole) * SCALE_FACTOR + BigInt(fraction.padEnd(DECIMAL_SCALE, "0") || "0");
  return negative ? -scaled : scaled;
}

/** Format 18-decimal scaled units as a plain decimal string with no exponent. */
export function formatDecimal(scaled: bigint, opts: { trim?: boolean } = {}): string {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const whole = abs / SCALE_FACTOR;
  const fraction = (abs % SCALE_FACTOR).toString().padStart(DECIMAL_SCALE, "0");
  let out = `${whole.toString()}.${fraction}`;
  if (opts.trim !== false) out = out.replace(/\.?0+$/, "");
  if (out === "" || out === "-") out = "0";
  return negative && out !== "0" ? `-${out}` : out;
}

/** Convert scaled units to a decimal string with exactly `decimals` places. */
export function formatUnits(scaled: bigint, decimals: number, opts: { trim?: boolean } = {}): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > DECIMAL_SCALE) {
    throw new DecimalError("Unsupported decimal precision");
  }
  const factor = 10n ** BigInt(DECIMAL_SCALE - decimals);
  // Values finer than the asset precision cannot be represented; refuse rather
  // than round a customer balance.
  if (scaled % factor !== 0n) throw new DecimalError("Amount is finer than the asset precision");
  const units = scaled / factor;
  const unitScale = 10n ** BigInt(decimals);
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / unitScale;
  const fraction = (abs % unitScale).toString().padStart(decimals, "0");
  let out = decimals > 0 ? `${whole.toString()}.${fraction}` : whole.toString();
  if (opts.trim !== false) out = out.replace(/\.?0+$/, "");
  if (out === "" || out === "-") out = "0";
  return negative && out !== "0" ? `-${out}` : out;
}

/**
 * Convert scaled units to the numeric(30,8) string used by the ledger.
 * Rejects values with more than 8 decimal places instead of rounding them.
 */
export function toDbFixed8(scaled: bigint): string {
  const factor = 10n ** 10n; // 18 - 8
  if (scaled % factor !== 0n) throw new DecimalError("Ledger amount has more than 8 decimal places");
  const units = scaled / factor;
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / 100_000_000n;
  const fraction = (abs % 100_000_000n).toString().padStart(8, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

/** Parse the numeric strings returned by PostgreSQL / Drizzle. */
export function fromDb(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return 0n;
  return parseDecimal(typeof value === "number" ? value.toFixed(8) : String(value));
}

export function add(a: bigint, b: bigint): bigint {
  return a + b;
}

export function sub(a: bigint, b: bigint): bigint {
  return a - b;
}

export function isPositive(value: bigint): boolean {
  return value > 0n;
}

export function isZero(value: bigint): boolean {
  return value === 0n;
}

export function compare(a: bigint, b: bigint): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** a + b without going through Number; used for display totals only. */
export function sum(values: bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n);
}

/**
 * Apply a percentage expressed with up to 4 decimal places (e.g. "0.5000"
 * means 0.5%). Rounds up to the nearest unit so a fee is never under-collected.
 */
export function applyPercent(amount: bigint, percent: string | number): bigint {
  const pct = parseDecimal(typeof percent === "number" ? percent.toFixed(4) : percent);
  if (pct < 0n) throw new DecimalError("Percentage cannot be negative");
  const denominator = 100n * SCALE_FACTOR;
  const product = amount * pct;
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const roundedUp = (abs + denominator - 1n) / denominator;
  return negative ? -roundedUp : roundedUp;
}

/** Divide scaled units by an integer, rounding half up. */
export function divide(amount: bigint, divisor: bigint): bigint {
  if (divisor === 0n) throw new DecimalError("Division by zero");
  const negative = (amount < 0n) !== (divisor < 0n);
  const absAmount = amount < 0n ? -amount : amount;
  const absDivisor = divisor < 0n ? -divisor : divisor;
  const quotient = (absAmount * 2n + absDivisor) / (absDivisor * 2n);
  return negative ? -quotient : quotient;
}
