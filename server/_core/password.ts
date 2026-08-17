/**
 * Password hashing for local email/password accounts.
 *
 * Uses bcryptjs — a pure-JS implementation of bcrypt with no native
 * dependencies, so it bundles cleanly (esbuild) and installs on any
 * platform (Render, Windows, Linux) without a compiler toolchain.
 */
import bcrypt from "bcryptjs";

export const BCRYPT_ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch (error) {
    console.warn("[Auth] Password verification failed:", String(error));
    return false;
  }
}
