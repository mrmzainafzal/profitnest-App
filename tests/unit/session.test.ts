import { beforeAll, describe, expect, it, afterEach } from "vitest";
import { SignJWT } from "jose";
import type { User } from "../../drizzle/schema";

const ORIGINAL_SECRET = process.env.JWT_SECRET;
const TEST_SECRET = "unit-test-secret-0123456789abcdef";

// ENV reads JWT_SECRET at module load, so the sdk must be imported lazily
// AFTER the variable is set.
type SdkModule = typeof import("../../server/_core/sdk");
let sdk: SdkModule["sdk"];

beforeAll(async () => {
  process.env.JWT_SECRET = TEST_SECRET;
  ({ sdk } = await import("../../server/_core/sdk"));
});

afterEach(() => {
  if (ORIGINAL_SECRET === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = ORIGINAL_SECRET;
  }
});

const user = {
  id: 7,
  openId: "local:session.user@example.com",
  name: "Session User",
} as Pick<User, "id" | "openId" | "name">;

async function signWith(
  payload: Record<string, unknown>,
  secret: string,
  expiresInSeconds: number = 3600,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(new TextEncoder().encode(secret));
}

describe("session sign/verify", () => {
  it("signs and verifies a valid session round-trip", async () => {
    const token = await sdk.signSession(user);
    const session = await sdk.verifySession(token);
    expect(session).toEqual({ userId: 7, openId: user.openId, name: "Session User" });
  });

  it("returns null for a missing token", async () => {
    expect(await sdk.verifySession(undefined)).toBeNull();
    expect(await sdk.verifySession(null)).toBeNull();
    expect(await sdk.verifySession("")).toBeNull();
  });

  it("returns null for a tampered token", async () => {
    const token = await sdk.signSession(user);
    const tampered = token.slice(0, -3) + "abc";
    expect(await sdk.verifySession(tampered)).toBeNull();
  });

  it("returns null for a token signed with a different secret", async () => {
    const token = await signWith(
      { userId: 7, openId: user.openId, name: "X" },
      "a-completely-different-secret",
    );
    expect(await sdk.verifySession(token)).toBeNull();
  });

  it("returns null for an expired token", async () => {
    const token = await signWith(
      { userId: 7, openId: user.openId, name: "X" },
      TEST_SECRET,
      -60,
    );
    expect(await sdk.verifySession(token)).toBeNull();
  });

  it("rejects a payload missing the userId claim", async () => {
    const token = await signWith({ openId: user.openId, name: "X" }, TEST_SECRET);
    expect(await sdk.verifySession(token)).toBeNull();
  });

  it("rejects a non-numeric userId claim", async () => {
    const token = await signWith(
      { userId: "not-a-number", openId: user.openId, name: "X" },
      TEST_SECRET,
    );
    expect(await sdk.verifySession(token)).toBeNull();
  });
});
