import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../server/_core/password";

describe("password hashing (bcryptjs)", () => {
  it("hashes to a bcrypt string of the expected shape", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash.startsWith("$2")).toBe(true);
    expect(hash.length).toBeGreaterThanOrEqual(60);
  });

  it("verifies the correct password", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(await verifyPassword("WrongPass123!", hash)).toBe(false);
  });

  it("produces unique salts per hash", async () => {
    const [a, b] = await Promise.all([hashPassword("same-password"), hashPassword("same-password")]);
    expect(a).not.toBe(b);
  });

  it("returns false for a malformed hash instead of throwing", async () => {
    expect(await verifyPassword("anything", "not-a-bcrypt-hash")).toBe(false);
    expect(await verifyPassword("anything", "")).toBe(false);
  });
});
