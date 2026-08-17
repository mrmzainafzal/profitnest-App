/**
 * Load the base business data (roles, payment methods, investment plans) into
 * a database. Mirrors tests/seed.sql but WITHOUT the test users.
 *
 * Safe: only INSERTs rows that are missing (per-table existence check). It
 * never updates, deletes, or truncates anything.
 *
 * Usage (from the repo root):
 *   node scripts/seed-base-data.mjs
 *
 * Reads DATABASE_URL from the environment or the root .env (same TLS handling
 * as scripts/promote-admin.mjs).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import mysql from "mysql2/promise";

function readEnvFile() {
  try {
    const text = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    const vars = {};
    for (const line of text.split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
      if (match) vars[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
    return vars;
  } catch {
    return {};
  }
}

function normalizeDatabaseUrl(url) {
  const parsed = url.startsWith("mysql://") ? new URL(url) : null;
  if (!parsed) return { uri: url, sslMode: null };

  const sslMode = parsed.searchParams.get("ssl-mode");
  parsed.searchParams.delete("ssl-mode");
  return { uri: parsed.toString(), sslMode };
}

const databaseUrl = process.env.DATABASE_URL ?? readEnvFile().DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set (root .env or environment).");
  process.exit(1);
}

const { uri, sslMode } = normalizeDatabaseUrl(databaseUrl);

const connection = await mysql.createConnection({
  uri,
  ssl:
    sslMode === "REQUIRED" || sslMode === "PREFERRED"
      ? { rejectUnauthorized: false }
      : sslMode === "VERIFY_CA" || sslMode === "VERIFY_IDENTITY"
        ? { rejectUnauthorized: true }
        : undefined,
});

const payments = [
  ["Bank Transfer", "bank", "ProfitNest Ops", "1234-5678-90", "Send to account 1234-5678-90 (Bank Ltd). Use your name as reference.", "Transfer the exact amount to the account above, then save the bank transaction/reference ID and upload your payment screenshot.", 1],
  ["JazzCash", "wallet", "ProfitNest", "03001234567", "Send to 0300-1234567 (JazzCash wallet).", "Send the amount to the JazzCash number above, save the transaction ID, then upload your payment screenshot.", 1],
  ["EasyPaisa", "wallet", "ProfitNest", "03007654321", "Send to 0300-7654321 (EasyPaisa wallet).", "Send the amount to the EasyPaisa number above, save the transaction ID, then upload your payment screenshot.", 1],
  ["USDT (TRC20)", "crypto", "", "TRxE2E1exampleAddressPlaceholder", "Send USDT to TRxE2E1exampleAddressPlaceholder. Send only USDT/TRC20.", "Send only USDT/TRC20 to the address above, save the TxID, then upload your payment screenshot.", 1],
];

const plans = [
  ["Starter", "A short, low-entry plan for first-time investors.", "100.00", "1000.00", "1.0000", 30, 1],
  ["Growth", "A balanced medium-term plan with higher daily returns.", "1000.00", "10000.00", "1.5000", 60, 1],
  ["Wealth", "A long-term plan for larger capital.", "10000.00", "0.00", "2.0000", 90, 1],
];

const insertIfMissing = async (table, rows, columns) => {
  const [count] = await connection.execute(`SELECT COUNT(*) AS n FROM \`${table}\``);
  if (Number(count[0].n) > 0) {
    console.log(`  ${table}: already has ${count[0].n} rows, skipping`);
    return;
  }
  const placeholders = `(${rows.map((r) => r.map(() => "?").join(",")).join("),(")})`;
  const [result] = await connection.execute(
    `INSERT INTO \`${table}\` (${columns.join(",")}) VALUES ${placeholders}`,
    rows.flat(),
  );
  console.log(`  ${table}: inserted ${result.affectedRows} rows`);
};

console.log("Seeding base data (only missing rows)...");
await insertIfMissing(
  "roles",
  [
    ["user", "Standard account"],
    ["admin", "Administrator account"],
  ],
  ["name", "description"],
);
await insertIfMissing(
  "paymentMethods",
  payments,
  ["name", "type", "accountTitle", "accountNumber", "accountDetails", "instructions", "isActive"],
);
await insertIfMissing(
  "investmentPlans",
  plans,
  ["name", "description", "minAmount", "maxAmount", "dailyRate", "durationDays", "isActive"],
);

await connection.end();
console.log("Done.");