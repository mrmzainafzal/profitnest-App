import { z } from "zod";

/**
 * Max decimal places of a numeric amount. Used to reject excessive precision
 * before money ever reaches the database (nothing is silently rounded).
 */
function decimalPlaces(value: number): number {
  const text = String(value);
  const withExponent = text.includes("e") || text.includes("E");
  if (withExponent) {
    const [mantissa, exponent] = text.toLowerCase().split("e");
    const mantissaPlaces = mantissa.includes(".")
      ? mantissa.split(".")[1]!.length
      : 0;
    return Math.max(0, mantissaPlaces - Number(exponent));
  }
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

/** Maximum 2 decimal places for money amounts (DB columns are DECIMAL(18,2)). */
export const moneyAmount = (max = 1_000_000_000) =>
  z
    .number()
    .positive()
    .max(max)
    .refine((v) => Number.isFinite(v))
    .refine((v) => decimalPlaces(v) <= 2, "Amounts may have at most 2 decimal places");

/** Money amounts that may be zero (plan bounds). */
export const nonNegativeMoney = (max = 1_000_000_000) =>
  z
    .number()
    .min(0)
    .max(max)
    .refine((v) => Number.isFinite(v))
    .refine((v) => decimalPlaces(v) <= 2, "Amounts may have at most 2 decimal places");

/** Percentage rates stored as DECIMAL(8,4). */
export const percentRate = z
  .number()
  .min(0)
  .max(1000)
  .refine((v) => Number.isFinite(v))
  .refine((v) => decimalPlaces(v) <= 4, "Rates may have at most 4 decimal places");