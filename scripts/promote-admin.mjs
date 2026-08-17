/**
 * Promote (or demote) a user's role directly in the database.
 *
 * Replaces the removed OWNER_OPEN_ID auto-promotion: the first admin account
 * is now created explicitly. Run once after deploying to grant yourself the
 * admin role, then sign in on the admin dashboard.
 *
 * Usage (from the repo root):
 *   node scripts/promote-admin.mjs <email> [role]
 *   node scripts/promote-admin.mjs admin@example.com admin
 *   node scripts/promote-admin.mjs admin@example.com user    (revoke admin)
 *
 * Reads DATABASE_URL and loads .env if DATABASE_URL is not already set.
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

/** Convert DATABASE_URL ssl-mode to the mysql2 ssl option (same logic as server/_core/dbUrl.ts). */
function normalizeDatabaseUrl(url) {
  const { URL } = globalThis;
  const parsed = url.startsWith("mysql://") ? new URL(url) : null;
  if (!parsed) return { uri: url, sslMode: null };

  const sslMode = parsed.searchParams.get("ssl-mode");
  parsed.searchParams.delete("ssl-mode");
  const uri = parsed.toString();
  return { uri, sslMode };
}

const databaseUrl = process.env.DATABASE_URL ?? readEnvFile().DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set (root .env or environment).");
  process.exit(1);
}

const email = (process.argv[2] ?? "").trim().toLowerCase();
const role = process.argv[3] ?? "admin";
if (!email) {
  console.error("Usage: node scripts/promote-admin.mjs <email> [role]");
  console.error('  node scripts/promote-admin.mjs admin@example.com admin');
  process.exit(1);
}
if (!["admin", "user"].includes(role)) {
  console.error(`Invalid role "${role}". Use "admin" or "user".`);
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

const [result] = await connection.execute(
  "UPDATE `users` SET `role` = ? WHERE `email` = ?",
  [role, email],
);

if (result.affectedRows === 0) {
  console.error(`No user found with email "${email}". Register the account first, then retry.`);
  process.exit(1);
}

console.log(`Set role="${role}" for ${email} (${result.affectedRows} row updated).`);
const [[updated]] = await connection.execute(
  "SELECT `id`, `openId`, `name`, `email`, `role` FROM `users` WHERE `email` = ? LIMIT 1",
  [email],
);
console.log(updated);

await connection.end();