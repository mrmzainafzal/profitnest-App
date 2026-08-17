import { describe, expect, it } from "vitest";
import { moneyAmount, nonNegativeMoney, percentRate } from "../../server/_core/money";

describe("moneyAmount", () => {
  const schema = moneyAmount();

  it("accepts positive amounts with up to 2 decimal places", () => {
    for (const value of [1, 0.01, 12.34, 1000, 999_999_999.99]) {
      expect(schema.safeParse(value).success).toBe(true);
    }
  });

  it("rejects zero, negatives, excessive precision and non-finite values", () => {
    for (const value of [0, -1, -0.01, 1.001, 12.345, NaN, Infinity]) {
      expect(schema.safeParse(value).success).toBe(false);
    }
  });

  it("applies the custom max", () => {
    expect(moneyAmount(100).safeParse(100.01).success).toBe(false);
    expect(moneyAmount(100).safeParse(99.99).success).toBe(true);
  });
});

describe("nonNegativeMoney", () => {
  const schema = nonNegativeMoney();

  it("accepts zero and positive amounts", () => {
    expect(schema.safeParse(0).success).toBe(true);
    expect(schema.safeParse(10).success).toBe(true);
  });

  it("rejects negatives and excessive precision", () => {
    expect(schema.safeParse(-0.01).success).toBe(false);
    expect(schema.safeParse(1.234).success).toBe(false);
  });
});

describe("percentRate", () => {
  const schema = percentRate;

  it("accepts realistic rates", () => {
    for (const value of [0, 0.05, 1.5, 12.3456, 1000]) {
      expect(schema.safeParse(value).success).toBe(true);
    }
  });

  it("rejects negatives, over-max and excessive precision", () => {
    expect(schema.safeParse(-1).success).toBe(false);
    expect(schema.safeParse(1000.1).success).toBe(false);
    expect(schema.safeParse(1.23456).success).toBe(false);
  });
});