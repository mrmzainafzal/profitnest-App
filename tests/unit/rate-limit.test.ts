import { describe, expect, it, afterEach } from "vitest";
import { rateLimitHit } from "../../server/_core/rateLimit";

describe("rateLimitHit", () => {
  const originalEnable = process.env.ENABLE_RATE_LIMITING;

  afterEach(() => {
    if (originalEnable === undefined) {
      delete process.env.ENABLE_RATE_LIMITING;
    } else {
      process.env.ENABLE_RATE_LIMITING = originalEnable;
    }
  });

  it("allows hits up to the limit and rejects beyond it", () => {
    process.env.ENABLE_RATE_LIMITING = "1";
    for (let i = 1; i <= 3; i++) {
      expect(rateLimitHit(`test:${i}`, 3, 60_000)).toBe(false);
    }
    expect(rateLimitHit("test-x", 3, 60_000)).toBe(false);
    expect(rateLimitHit("test-x", 3, 60_000)).toBe(false);
    expect(rateLimitHit("test-x", 3, 60_000)).toBe(false);
    expect(rateLimitHit("test-x", 3, 60_000)).toBe(true);
  });

  it("treats each key independently", () => {
    process.env.ENABLE_RATE_LIMITING = "1";
    expect(rateLimitHit("a", 1, 60_000)).toBe(false);
    expect(rateLimitHit("a", 1, 60_000)).toBe(true);
    expect(rateLimitHit("b", 1, 60_000)).toBe(false);
  });

  it("resets the window", async () => {
    process.env.ENABLE_RATE_LIMITING = "1";
    const key = `window:${Date.now()}`;
    expect(rateLimitHit(key, 1, 5)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(rateLimitHit(key, 1, 5)).toBe(false);
  });

  it("does nothing when rate limiting is disabled", () => {
    delete process.env.ENABLE_RATE_LIMITING;
    for (let i = 0; i < 10; i++) {
      expect(rateLimitHit("disabled", 1, 60_000)).toBe(false);
    }
  });
});