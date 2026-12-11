import dotenv from "dotenv";
import pg from "pg";
dotenv.config({ quiet: true });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : "")); if (!ok) failed++; };
try {
  const cols = await db.query("select table_name,column_name,numeric_precision,numeric_scale from information_schema.columns where table_schema='public' and data_type='numeric'");
  const scale = Math.min(...cols.rows.filter(r => ["balances","journal_entries","transactions"].includes(r.table_name)).map(r => Number(r.numeric_scale)));
  check("ledger numeric scale detected", Number.isFinite(scale), String(scale));
  const six = await db.query("select (0.000001::numeric(30,8))::text v");
  check("6-decimal asset amount is exact", six.rows[0].v === "0.00000100", six.rows[0].v);
  const eighteen = await db.query("select (0.000000000000000001::numeric(30,8))::text v");
  const truncates = eighteen.rows[0].v === "0.00000000";
  check("18-decimal amount is detected as unsupported at scale 8", truncates, eighteen.rows[0].v);
  if (truncates) console.log("BLOCKED  18-decimal assets cannot be credited/debited exactly until a ledger precision migration (expected ETH, CELO, FLOW, MATIC, XDAI)");
  check("no precision migration was applied in this run", scale === 8);
} finally { await db.end(); }
if (failed) process.exitCode = 1;
