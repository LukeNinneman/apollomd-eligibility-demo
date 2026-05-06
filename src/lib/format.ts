export function formatDate(yyyymmdd: string | undefined): string {
  if (!yyyymmdd || yyyymmdd.length !== 8) return yyyymmdd ?? "";
  const y = yyyymmdd.slice(0, 4);
  const m = yyyymmdd.slice(4, 6);
  const d = yyyymmdd.slice(6, 8);
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatMoney(amount: string | number | undefined): string {
  if (amount === undefined || amount === null || amount === "") return "";
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (Number.isNaN(n)) return String(amount);
  return usdFormatter.format(n);
}

export function formatPercent(pct: string | number | undefined): string {
  if (pct === undefined || pct === null || pct === "") return "";
  const n = typeof pct === "string" ? Number(pct) : pct;
  if (Number.isNaN(n)) return String(pct);
  const scaled = n <= 1 ? n * 100 : n;
  return `${Math.round(scaled)}%`;
}

export function titleCase(input: string | undefined): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase());
}
