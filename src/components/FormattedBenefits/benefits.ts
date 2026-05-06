import { formatMoney, formatPercent } from "@/lib/format";
import type { Benefit, ServiceLabel, SummaryCard } from "./types";

const CATEGORY_ORDER: {
  code: string;
  label: string;
  display: "amount" | "percent";
}[] = [
  { code: "C", label: "Deductibles", display: "amount" },
  { code: "G", label: "Out of Pocket Maximum", display: "amount" },
  { code: "B", label: "Co-Payments", display: "amount" },
  { code: "A", label: "Co-Insurance", display: "percent" },
  { code: "F", label: "Limitations", display: "amount" },
];

const TQ_PRIORITY = [
  "Calendar Year",
  "Contract",
  "Annual",
  "Year to Date",
  "Remaining",
];

export function groupByService(
  benefits: Benefit[]
): { key: string; group: ServiceLabel; items: Benefit[] }[] {
  const map = new Map<string, { key: string; group: ServiceLabel; items: Benefit[] }>();
  const order: string[] = [];

  const add = (key: string, label: ServiceLabel, benefit: Benefit) => {
    const existing = map.get(key);
    if (existing) existing.items.push(benefit);
    else {
      map.set(key, { key, group: label, items: [benefit] });
      order.push(key);
    }
  };

  for (const b of benefits) {
    const codes = b.serviceTypeCodes ?? [];
    const names = b.serviceTypes ?? [];
    const max = Math.max(codes.length, names.length);
    if (max === 0) {
      const proc = b.compositeMedicalProcedureIdentifier;
      if (proc?.procedureCode) {
        const qualifier =
          proc.productOrServiceIDQualifierCode === "AD"
            ? "ADA"
            : proc.productOrServiceIDQualifierCode ?? proc.productOrServiceIDQualifier ?? "";
        const label = qualifier ? `${qualifier} procedure codes` : "Procedure codes";
        add(`procedures:${qualifier}`, { code: null, name: label }, b);
      } else {
        const label = b.name?.trim() || "Other benefits";
        add(`orphan:${label}`, { code: null, name: label }, b);
      }
      continue;
    }
    const seen = new Set<string>();
    for (let i = 0; i < max; i++) {
      const code = codes[i] ?? null;
      const name = names[i] ?? "";
      const key = code ?? name;
      if (seen.has(key)) continue;
      seen.add(key);
      add(key, { code, name }, b);
    }
  }

  return order.map((k) => map.get(k)!);
}

export function benefitDisplay(code: string): "amount" | "percent" {
  return CATEGORY_ORDER.find((c) => c.code === code)?.display ?? "amount";
}

function stcRank(code: string | null): [number, number, string] {
  if (!code) return [3, 0, ""];
  const n = Number(code);
  if (Number.isFinite(n)) return [1, n, code];
  return [2, 0, code];
}

export function sortServiceGroups<T extends { key: string; group: { code: string | null } }>(
  groups: T[],
  requestStc?: string
): T[] {
  const sorted = [...groups].sort((a, b) => {
    const ra = stcRank(a.group.code);
    const rb = stcRank(b.group.code);
    if (ra[0] !== rb[0]) return ra[0] - rb[0];
    if (ra[1] !== rb[1]) return ra[1] - rb[1];
    return ra[2].localeCompare(rb[2]);
  });
  if (!requestStc) return sorted;
  const i = sorted.findIndex((g) => g.group.code === requestStc);
  if (i <= 0) return sorted;
  const [match] = sorted.splice(i, 1);
  sorted.unshift(match);
  return sorted;
}

export function categoryOrder(code: string): number {
  const idx = CATEGORY_ORDER.findIndex((c) => c.code === code);
  return idx === -1 ? 99 : idx;
}

export function isBenefitSparse(b: Benefit): boolean {
  if (b.coverageLevel) return false;
  if (b.timeQualifier) return false;
  if (b.insuranceType) return false;
  if (b.authOrCertIndicator === "Y") return false;
  if (b.planCoverage) return false;
  if (b.inPlanNetworkIndicator && b.inPlanNetworkIndicator !== "Not Applicable") return false;
  if ((b.additionalInformation ?? []).some((a) => a.description?.trim())) return false;
  if (hasExpandableDetail(b)) return false;
  if (procedureLabel(b)) return false;
  return true;
}

export function hasExpandableDetail(
  b: Benefit,
  planDates?: Record<string, unknown>
): boolean {
  if ((b.benefitsRelatedEntities ?? []).length > 0) return true;
  if ((b.eligibilityAdditionalInformationList ?? []).some((i) => i.industryCode)) return true;
  if (uniqueBenefitDates(b.benefitsDateInformation, planDates).length > 0) return true;
  return false;
}

export function uniqueBenefitDates(
  dates: Record<string, unknown> | undefined,
  planDates: Record<string, unknown> | undefined
): [string, unknown][] {
  if (!dates) return [];
  const plan = planDates ?? {};
  return Object.entries(dates).filter(([k, v]) => plan[k] !== v);
}

function cleanDescription(s: string): string {
  if (!s.includes("_")) return s;
  return s
    .split("_")
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" · ");
}

export function rowDetails(b: Benefit): string {
  const proc = procedureLabel(b);
  const additions = (b.additionalInformation ?? [])
    .map((a) => a.description?.trim())
    .filter((s): s is string => Boolean(s))
    .map(cleanDescription);
  const parts = [proc, ...additions].filter(Boolean) as string[];
  const seen = new Set<string>();
  return parts
    .filter((p) => {
      if (seen.has(p)) return false;
      seen.add(p);
      return true;
    })
    .join(" · ");
}

export function rowHeadline(b: Benefit): string | null {
  const additions = (b.additionalInformation ?? [])
    .map((a) => a.description?.trim())
    .filter((s): s is string => Boolean(s))
    .map(cleanDescription);
  const proc = procedureLabel(b);
  const isProcedureOnly =
    (b.serviceTypeCodes ?? []).length === 0 &&
    (b.serviceTypes ?? []).length === 0 &&
    proc;
  if (isProcedureOnly) {
    return [proc, ...additions].filter(Boolean).join(" · ");
  }
  if (b.code === "F" && additions.length > 0) {
    return [proc, ...additions].filter(Boolean).join(" · ");
  }
  return null;
}

export function benefitValue(b: Benefit, display: "amount" | "percent"): string {
  const primary =
    display === "percent"
      ? formatPercent(b.benefitPercent ?? undefined)
      : formatMoney(b.benefitAmount ?? undefined);
  if (primary) return primary;
  if (b.benefitQuantity) {
    const n = Number(b.benefitQuantity);
    const formatted = Number.isFinite(n) ? n.toLocaleString("en-US") : b.benefitQuantity;
    return b.quantityQualifier ? `${formatted} ${b.quantityQualifier}` : formatted;
  }
  return "";
}

export function procedureLabel(b: Benefit): string | null {
  const p = b.compositeMedicalProcedureIdentifier;
  if (!p?.procedureCode) return null;
  const qualifier =
    p.productOrServiceIDQualifierCode === "AD"
      ? "ADA"
      : p.productOrServiceIDQualifierCode ?? p.productOrServiceIDQualifier ?? "";
  const descr = p.procedureCodeDescription?.trim();
  const parts = [qualifier, p.procedureCode, descr].filter(Boolean);
  return parts.join(" ");
}

export function formatTimeQualifier(tq: string | null | undefined): string | null {
  if (!tq) return null;
  if (tq === "Contract") return "Annual";
  return tq;
}

function tqRank(tq: string | null | undefined): number {
  if (!tq) return TQ_PRIORITY.length + 1;
  const i = TQ_PRIORITY.indexOf(tq);
  return i === -1 ? TQ_PRIORITY.length : i;
}

function isEligibleNetwork(b: Benefit): boolean {
  const ind = b.inPlanNetworkIndicator;
  return !ind || ind === "Yes" || ind === "Not Applicable";
}

function pickCoverageLevel(pool: Benefit[]): Benefit[] {
  if (pool.some((b) => b.coverageLevel === "Individual"))
    return pool.filter((b) => b.coverageLevel === "Individual");
  if (pool.some((b) => b.coverageLevel === "Family"))
    return pool.filter((b) => b.coverageLevel === "Family");
  return pool;
}

export function buildSummary(benefits: Benefit[], requestStc?: string): SummaryCard[] {
  const cards: SummaryCard[] = [];
  const eligible = benefits.filter(isEligibleNetwork);

  function matchStc(pool: Benefit[]): Benefit[] {
    if (!requestStc) return pool;
    const direct = pool.filter((b) => (b.serviceTypeCodes ?? []).includes(requestStc));
    if (direct.length > 0) return direct;
    return pool.filter((b) => (b.serviceTypeCodes ?? []).includes("30"));
  }

  function push(code: string, label: string, display: "amount" | "percent") {
    const pool = pickCoverageLevel(matchStc(eligible.filter((b) => b.code === code)));
    const sorted = [...pool].sort(
      (a, b) => tqRank(a.timeQualifier) - tqRank(b.timeQualifier)
    );
    const seenTq = new Set<string>();
    let added = 0;
    for (const b of sorted) {
      if (added >= 2) break;
      const value =
        display === "percent"
          ? formatPercent(b.benefitPercent ?? undefined)
          : formatMoney(b.benefitAmount ?? undefined);
      if (!value) continue;
      const tqKey = b.timeQualifier ?? "";
      if (seenTq.has(tqKey)) continue;
      seenTq.add(tqKey);
      const tq = formatTimeQualifier(b.timeQualifier);
      const services = (b.serviceTypes ?? []).join(" · ");
      const descriptorParts = tq ? [services, tq] : [services, b.insuranceType];
      const description = descriptorParts.filter(Boolean).join(" · ");
      cards.push({ label, value, description });
      added++;
    }
  }

  push("C", "Deductible", "amount");
  push("G", "Out of Pocket (Stop Loss)", "amount");
  push("A", "Co-Insurance", "percent");

  return cards;
}
