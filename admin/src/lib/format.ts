const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const fmtMoney = (v: string | number | null | undefined): string =>
  money.format(Number(v ?? 0));

export const fmtDate = (v: Date | string | null | undefined): string => {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;