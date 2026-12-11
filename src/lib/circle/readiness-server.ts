import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getRuntimeConfig } from "@/lib/env";
import { getCircleConfig } from "./config";
import {
  evaluateCircleReadiness,
  REQUIRED_CIRCLE_TABLES,
  type CircleReadinessReport,
  type DatabaseFacts,
} from "./readiness";

/**
 * Server-side readiness collection. Reads configuration and local database
 * facts only. It never contacts Circle and never starts a client.
 */
export async function getCircleReadiness(): Promise<CircleReadinessReport> {
  const config = getCircleConfig();
  const runtime = getRuntimeConfig();

  let database: DatabaseFacts;
  try {
    const tableRows = (await db.execute(sql`
      select tablename from pg_tables where schemaname = 'public'
    `)) as unknown as { rows: { tablename: string }[] };
    const present = new Set(tableRows.rows.map((row) => row.tablename));
    const tables = Object.fromEntries(REQUIRED_CIRCLE_TABLES.map((table) => [table, present.has(table)]));

    const counts = (await db.execute(sql`
      select
        (select count(*)::int from circle_wallets where purpose = 'customer') as customer_wallets,
        (select count(*)::int from circle_wallets where purpose = 'treasury') as treasury_wallets,
        (select count(*)::int from drizzle.__drizzle_migrations) as migration_count
    `)) as unknown as {
      rows: { customer_wallets: number; treasury_wallets: number; migration_count: number }[];
    };
    const row = counts.rows[0];

    database = {
      connected: true,
      tables,
      migrationCount: row?.migration_count ?? null,
      customerWallets: row?.customer_wallets ?? 0,
      treasuryWallets: row?.treasury_wallets ?? 0,
      error: null,
    };
  } catch (error) {
    database = {
      connected: false,
      tables: {},
      migrationCount: null,
      customerWallets: 0,
      treasuryWallets: 0,
      error: error instanceof Error ? error.message.slice(0, 200) : "database readiness read failed",
    };
  }

  return evaluateCircleReadiness({
    config,
    database,
    appUrl: runtime.appUrl,
    cookieSecure: runtime.cookieSecure,
  });
}
