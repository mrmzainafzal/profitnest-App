/**
 * Mint a session JWT for LOCAL ADMIN DEVELOPMENT.
 *
 * The token is signed with the backend's JWT_SECRET (read from the root .env),
 * so this script MUST never run against a production secret. It exists only to
 * exercise the admin dashboard before real accounts are created.
 *
 * The token is only valid when `userId` matches an existing user in the
 * database (the backend resolves sessions against the users table).
 *
 * Usage (from the admin/ directory):
 *   node scripts/mint-token.mjs [userId] [openId] [name]
 *   node scripts/mint-token.mjs 2 e2e-admin "E2E Admin" > token.txt
 *
 * Then paste the token into the admin login page ("Sign in with token").
 * The account must exist in the database with role = 'admin'.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SignJWT } from "jose";

const ROOT_ENV_PATH = resolve(process.cwd(), "../.env");

function readRootEnv() {
  try {
    const text = readFileSync(ROOT_ENV_PATH, "utf8");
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

const env = { ...readRootEnv(), ...process.env };

const secret = env.JWT_SECRET;
if (!secret) {
  console.error(
    "JWT_SECRET not found. Set it in the root .env (same value the backend uses) or as an environment variable.",
  );
  process.exit(1);
}

const userId = Number.parseInt(process.argv[2] ?? "1", 10);
const openId = process.argv[3] ?? "e2e-admin";
const name = process.argv[4] ?? "E2E Admin";

if (!Number.isInteger(userId) || userId < 1) {
  console.error("userId must be a positive integer (the numeric id of an existing user).");
  process.exit(1);
}

const token = await new SignJWT({ userId, openId, name })
  .setProtectedHeader({ alg: "HS256", typ: "JWT" })
  .setExpirationTime(Math.floor(Date.now() / 1000) + 365 * 24 * 3600)
  .sign(new TextEncoder().encode(secret));

console.log(token);
