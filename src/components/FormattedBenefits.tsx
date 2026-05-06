"use client";

import { useMemo, useState } from "react";
import { formatDate, formatMoney, formatPercent, titleCase } from "@/lib/format";

type AaaError = {
  code: string;
  description: string;
  followupAction?: string;
  possibleResolutions?: string;
  location?: string;
  field?: string;
};

type BenefitsRelatedEntity = {
  entityIdentifier?: string;
  entityType?: string;
  entityName?: string;
  address?: { address1?: string; city?: string; state?: string; postalCode?: string };
  contactInformation?: {
    name?: string;
    contacts?: { communicationMode?: string; communicationNumber?: string }[];
  };
};

type Benefit = {
  code: string;
  name: string;
  coverageLevel?: string | null;
  serviceTypes?: string[] | null;
  serviceTypeCodes?: string[] | null;
  inPlanNetworkIndicator?: string | null;
  timeQualifier?: string | null;
  benefitAmount?: string | null;
  benefitPercent?: string | null;
  benefitQuantity?: string | null;
  quantityQualifier?: string | null;
  planCoverage?: string | null;
  insuranceType?: string | null;
  authOrCertIndicator?: string | null;
  additionalInformation?: { description?: string }[];
  benefitsRelatedEntities?: BenefitsRelatedEntity[];
  eligibilityAdditionalInformationList?: {
    industryCode?: string;
    industry?: string;
    codeListQualifierCode?: string;
  }[];
  benefitsDateInformation?: Record<string, unknown>;
  compositeMedicalProcedureIdentifier?: {
    productOrServiceIDQualifier?: string;
    productOrServiceIDQualifierCode?: string;
    procedureCode?: string;
    procedureCodeDescription?: string;
  } | null;
};

type PlanStatus = {
  statusCode: string;
  status: string;
  planDetails?: string;
  serviceTypeCodes?: string[];
};

type TransactionMeta = {
  traceId?: string;
  outboundTraceId?: string;
};

export type Response = {
  controlNumber?: string;
  planStatus?: PlanStatus[];
  benefitsInformation?: Benefit[];
  planInformation?: {
    planNumber?: string;
    groupNumber?: string;
    groupDescription?: string;
  };
  planDateInformation?: {
    planBegin?: string;
    service?: string;
    eligibility?: string;
  };
  payer?: {
    name?: string;
    payerIdentification?: string;
    aaaErrors?: AaaError[];
  };
  tradingPartnerServiceId?: string;
  errors?: AaaError[];
  subscriber?: {
    firstName?: string;
    lastName?: string;
    memberId?: string;
    dateOfBirth?: string;
    gender?: string;
    groupNumber?: string;
    planNumber?: string;
    address?: { address1?: string; city?: string; state?: string; postalCode?: string };
  };
  meta?: TransactionMeta;
};

export function FormattedBenefits({
  response,
  requestStc,
  payerLabel,
}: {
  response: Response;
  requestStc?: string;
  payerLabel?: string;
}) {
  const errs = response.errors ?? response.payer?.aaaErrors ?? [];
  if (errs.length > 0) {
    return <ErrorView response={response} errs={errs} />;
  }
  return <CoverageView response={response} requestStc={requestStc} payerLabel={payerLabel} />;
}

function resolvePayerName(
  raw: string | undefined,
  tradingPartnerId: string | undefined,
  fallback: string | undefined
): string {
  if (!raw) return fallback ?? "—";
  const digitsOnly = /^[0-9]+$/.test(raw);
  const matchesId = tradingPartnerId && raw === tradingPartnerId;
  if ((digitsOnly || matchesId) && fallback) return fallback;
  return titleCase(raw);
}

function ErrorView({ response, errs }: { response: Response; errs: AaaError[] }) {
  return (
    <div className="anim-fade-up space-y-8">
      <div className="flex items-baseline gap-3 flex-wrap">
        <span className="inline-flex items-center gap-2 rounded-full border border-rust/30 bg-rust-tint px-3 py-1 text-xs uppercase tracking-[0.14em] text-rust">
          <span className="h-1.5 w-1.5 rounded-full bg-rust" />
          Payer error
        </span>
        <span className="text-sm text-ink-muted">
          {response.payer?.name ? titleCase(response.payer.name) : "Unknown payer"}
        </span>
      </div>

      {errs.map((err, i) => (
        <article key={i} className="border-t border-rule pt-6">
          <div className="flex items-baseline gap-3 mb-1">
            <div className="font-display text-2xl">
              AAA
              <span className="text-rust">·</span>
              {err.code}
            </div>
            <div className="text-xs text-ink-soft uppercase tracking-[0.14em]">
              {err.field}
            </div>
          </div>
          <h3 className="font-display text-xl text-ink mb-4">
            {err.description}
          </h3>
          {err.followupAction && <Row label="Follow-up">{err.followupAction}</Row>}
          {err.location && <Row label="Location">{err.location}</Row>}
          {err.possibleResolutions && (
            <div className="mt-4">
              <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-2">
                Resolution guidance
              </div>
              <p className="text-sm text-ink-muted leading-relaxed">
                {stripMarkdown(err.possibleResolutions)}
              </p>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function stripMarkdown(text: string): string {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

const CATEGORY_ORDER: { code: string; label: string; display: "amount" | "percent" }[] = [
  { code: "C", label: "Deductibles", display: "amount" },
  { code: "G", label: "Out of Pocket Maximum", display: "amount" },
  { code: "B", label: "Co-Payments", display: "amount" },
  { code: "A", label: "Co-Insurance", display: "percent" },
  { code: "F", label: "Limitations", display: "amount" },
];
const CATEGORY_CODES = new Set(CATEGORY_ORDER.map((c) => c.code));

const ACTIVE_COVERAGE_CODES = new Set(["1", "2", "3", "4", "5"]);
const INACTIVE_COVERAGE_CODES = new Set(["6", "7", "8", "I"]);

function CoverageView({
  response,
  requestStc,
  payerLabel,
}: {
  response: Response;
  requestStc?: string;
  payerLabel?: string;
}) {
  const activeStatus = response.planStatus?.find((s) =>
    ACTIVE_COVERAGE_CODES.has(s.statusCode)
  );
  const sub = response.subscriber;
  const plan = response.planInformation;
  const dates = response.planDateInformation;
  const benefits = response.benefitsInformation ?? [];
  const relevant = benefits.filter((b) => CATEGORY_CODES.has(b.code));
  const summary = buildSummary(benefits, requestStc);

  return (
    <div className="anim-fade-up space-y-10">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-pine/20 bg-pine-tint px-3 py-1 text-xs uppercase tracking-[0.14em] text-pine-deep">
          <span className="h-1.5 w-1.5 rounded-full bg-pine" />
          {activeStatus?.status ?? "Coverage found"}
        </span>
        {activeStatus?.planDetails && (
          <span className="font-display italic text-2xl text-ink">
            {activeStatus.planDetails}
          </span>
        )}
        {plan?.groupDescription && (
          <span className="text-sm text-ink-muted">· {plan.groupDescription}</span>
        )}
      </div>

      {summary.length > 0 && <SummaryCards cards={summary} />}

      <InfoSection title="Subscriber">
        <Row label="Name">
          {sub ? `${titleCase(sub.firstName)} ${titleCase(sub.lastName)}` : "—"}
        </Row>
        <Row label="Member ID">
          <span className="font-mono text-[13px]">{sub?.memberId ?? "—"}</span>
        </Row>
        <Row label="Date of birth">{formatDate(sub?.dateOfBirth)}</Row>
        {sub?.gender && <Row label="Gender">{sub.gender}</Row>}
      </InfoSection>

      {(plan?.planNumber || plan?.groupNumber) && (
        <InfoSection title="Plan">
          {plan?.planNumber && (
            <Row label="Plan number">
              <span className="font-mono text-[13px]">{plan.planNumber}</span>
            </Row>
          )}
          {plan?.groupNumber && (
            <Row label="Group number">
              <span className="font-mono text-[13px]">{plan.groupNumber}</span>
            </Row>
          )}
          {dates?.planBegin && <Row label="Plan began">{formatDate(dates.planBegin)}</Row>}
          {dates?.service && <Row label="Service date">{formatDate(dates.service)}</Row>}
        </InfoSection>
      )}

      <InfoSection title="Payer">
        <Row label="Name">
          {resolvePayerName(response.payer?.name, response.tradingPartnerServiceId, payerLabel)}
        </Row>
        {response.tradingPartnerServiceId && (
          <Row label="Trading partner ID">
            <span className="font-mono text-[13px]">{response.tradingPartnerServiceId}</span>
          </Row>
        )}
      </InfoSection>

      {(response.controlNumber || response.meta?.traceId) && (
        <InfoSection title="Transaction">
          {response.controlNumber && (
            <Row label="Control number">
              <span className="font-mono text-[13px]">{response.controlNumber}</span>
            </Row>
          )}
          {response.meta?.traceId && (
            <Row label="Trace ID">
              <span className="font-mono text-[13px]">{response.meta.traceId}</span>
            </Row>
          )}
        </InfoSection>
      )}

      {relevant.length > 0 && <BenefitsSection benefits={relevant} />}
    </div>
  );
}

type Filters = {
  entryType?: string;
  coverageLevel?: string;
  service?: string;
  network?: string;
};

function BenefitsSection({ benefits }: { benefits: Benefit[] }) {
  const [filters, setFilters] = useState<Filters>({});

  const filterOptions = useMemo(() => {
    const opt = (pick: (b: Benefit) => string | null | undefined) => {
      const set = new Set<string>();
      for (const b of benefits) {
        const v = pick(b);
        if (v) set.add(v);
      }
      return Array.from(set).sort();
    };
    const services = new Set<string>();
    for (const b of benefits) {
      for (const s of b.serviceTypes ?? []) if (s) services.add(s);
    }
    return {
      entryType: opt((b) => b.name),
      coverageLevel: opt((b) => b.coverageLevel),
      network: opt((b) => b.inPlanNetworkIndicator),
      service: Array.from(services).sort(),
    };
  }, [benefits]);

  const filtered = useMemo(
    () =>
      benefits.filter((b) => {
        if (filters.entryType && b.name !== filters.entryType) return false;
        if (filters.coverageLevel && b.coverageLevel !== filters.coverageLevel) return false;
        if (filters.network && b.inPlanNetworkIndicator !== filters.network) return false;
        if (filters.service && !(b.serviceTypes ?? []).includes(filters.service)) return false;
        return true;
      }),
    [benefits, filters]
  );

  const serviceGroups = useMemo(() => groupByService(filtered), [filtered]);
  const activeFilters = Object.entries(filters).filter(([, v]) => v);

  return (
    <section className="border-t border-rule pt-6">
      <div className="sticky top-0 z-10 -mx-6 md:-mx-10 px-6 md:px-10 pt-2 pb-4 mb-6 bg-cream-raised/95 backdrop-blur-sm border-b border-rule">
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="font-display text-xl">
            All benefits <span className="text-ink-soft">({filtered.length})</span>
          </h3>
          {activeFilters.length > 0 && (
            <button
              type="button"
              onClick={() => setFilters({})}
              className="text-[12px] text-ink-muted hover:text-ink underline underline-offset-2"
            >
              Clear filters
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold mr-1">
            Filter:
          </span>
          <FilterSelect
            label="Entry type"
            value={filters.entryType}
            options={filterOptions.entryType}
            onChange={(v) => setFilters((f) => ({ ...f, entryType: v }))}
          />
          <FilterSelect
            label="Service"
            value={filters.service}
            options={filterOptions.service}
            onChange={(v) => setFilters((f) => ({ ...f, service: v }))}
          />
          <FilterSelect
            label="Coverage level"
            value={filters.coverageLevel}
            options={filterOptions.coverageLevel}
            onChange={(v) => setFilters((f) => ({ ...f, coverageLevel: v }))}
          />
          <FilterSelect
            label="Network"
            value={filters.network}
            options={filterOptions.network}
            onChange={(v) => setFilters((f) => ({ ...f, network: v }))}
          />
        </div>
      </div>
      <div className="space-y-8">
        {serviceGroups.map((sg) => (
          <ServiceSection key={sg.key} group={sg} />
        ))}
        {serviceGroups.length === 0 && (
          <div className="text-[13px] text-ink-muted">No benefits match the selected filters.</div>
        )}
      </div>
    </section>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: string[];
  onChange: (v: string | undefined) => void;
}) {
  const active = Boolean(value);
  return (
    <label className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted">
      <span className="font-medium">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={[
          "border rounded px-2 py-1 text-[12.5px] transition-colors focus:outline-none focus:ring-2 focus:ring-pine/30",
          active
            ? "bg-pine-tint border-pine/40 text-pine-deep font-medium"
            : "bg-cream border-rule text-ink hover:border-ink-muted",
        ].join(" ")}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function groupBy<T, G>(
  items: T[],
  keyFn: (item: T) => string,
  representativeFn: (item: T) => G
): { key: string; group: G; items: T[] }[] {
  const map = new Map<string, { key: string; group: G; items: T[] }>();
  const order: string[] = [];
  for (const item of items) {
    const key = keyFn(item);
    const existing = map.get(key);
    if (existing) existing.items.push(item);
    else {
      map.set(key, { key, group: representativeFn(item), items: [item] });
      order.push(key);
    }
  }
  return order.map((k) => map.get(k)!);
}

type ServiceLabel = { code: string | null; name: string };

function groupByService(
  benefits: Benefit[]
): { key: string; group: ServiceLabel; items: Benefit[] }[] {
  const expanded: { key: string; label: ServiceLabel; benefit: Benefit }[] = [];
  for (const b of benefits) {
    const codes = b.serviceTypeCodes ?? [];
    const names = b.serviceTypes ?? [];
    const max = Math.max(codes.length, names.length);
    if (max === 0) {
      const proc = b.compositeMedicalProcedureIdentifier;
      if (proc?.procedureCode) {
        const qualifier =
          proc.productOrServiceIDQualifierCode === "AD" ? "ADA" :
          proc.productOrServiceIDQualifierCode ?? proc.productOrServiceIDQualifier ?? "";
        const label = qualifier ? `${qualifier} procedure codes` : "Procedure codes";
        expanded.push({
          key: `procedures:${qualifier}`,
          label: { code: null, name: label },
          benefit: b,
        });
      } else {
        expanded.push({ key: "NOT_SET", label: { code: null, name: "No service type" }, benefit: b });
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
      expanded.push({ key, label: { code, name }, benefit: b });
    }
  }
  const grouped = groupBy(
    expanded,
    (e) => e.key,
    (e) => e.label
  ).map(({ key, group, items }) => ({
    key,
    group,
    items: items.map((e) => e.benefit),
  }));
  const priority = (code: string | null) => (code === "30" ? 0 : 1);
  grouped.sort((a, b) => priority(a.group.code) - priority(b.group.code));
  return grouped;
}

function benefitDisplay(code: string): "amount" | "percent" {
  return CATEGORY_ORDER.find((c) => c.code === code)?.display ?? "amount";
}

function categoryOrder(code: string): number {
  const idx = CATEGORY_ORDER.findIndex((c) => c.code === code);
  return idx === -1 ? 99 : idx;
}

function ServiceSection({
  group,
}: {
  group: { key: string; group: ServiceLabel; items: Benefit[] };
}) {
  const typeGroups = groupBy(
    group.items,
    (b) => b.code,
    (b) => ({ code: b.code, name: b.name })
  );
  typeGroups.sort(
    (a, b) => categoryOrder(a.group.code) - categoryOrder(b.group.code)
  );

  return (
    <div>
      <h4 className="font-display text-[17px] text-ink mb-3">
        {group.group.code && (
          <span className="font-mono text-[13px] font-semibold text-pine-deep mr-2">
            {group.group.code}
          </span>
        )}
        {group.group.name}
      </h4>
      <div className="space-y-4 border-l-2 border-rule-soft pl-4">
        {typeGroups.map((tg) => (
          <div key={tg.key}>
            <div className="text-[12px] text-ink-muted mb-1.5 font-medium">
              {tg.group.name}
            </div>
            <div className="divide-y divide-rule-soft">
              {tg.items.map((b, i) => (
                <BenefitRow key={i} benefit={b} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BenefitRow({ benefit }: { benefit: Benefit }) {
  const [open, setOpen] = useState(false);
  const display = benefitDisplay(benefit.code);
  const value = benefitValue(benefit, display);
  const details = rowDetails(benefit);
  const hasMore = hasExpandableDetail(benefit);
  const headline = rowHeadline(benefit);

  return (
    <div>
      <button
        type="button"
        onClick={() => hasMore && setOpen((o) => !o)}
        aria-expanded={hasMore ? open : undefined}
        disabled={!hasMore}
        className={`w-full text-left py-2.5 flex items-start justify-between gap-6 ${
          hasMore ? "cursor-pointer hover:bg-cream-dim/30" : "cursor-default"
        }`}
      >
        <div className="min-w-0 flex-1">
          {headline && (
            <div className="text-[13.5px] text-ink mb-1">{headline}</div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <NetworkPill indicator={benefit.inPlanNetworkIndicator} />
            {benefit.coverageLevel && <Pill tone="pine">{benefit.coverageLevel}</Pill>}
            {benefit.timeQualifier && (
              <Pill tone="ochre">{formatTimeQualifier(benefit.timeQualifier)!}</Pill>
            )}
            {benefit.insuranceType && <Pill tone="muted">{benefit.insuranceType}</Pill>}
            {benefit.authOrCertIndicator === "Y" && (
              <Pill tone="rust">Prior auth required</Pill>
            )}
            <CoverageStatusIcon code={benefit.code} />
          </div>
          {details && !headline && (
            <div className="mt-1 text-[12.5px] text-ink-muted leading-snug">{details}</div>
          )}
          {benefit.planCoverage && (
            <div className="mt-0.5 text-[12px] text-ink-soft italic">
              {benefit.planCoverage}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 whitespace-nowrap">
          <div className="font-display text-lg text-ink tabular-nums">
            {value || "—"}
          </div>
          {hasMore && (
            <span className="text-ink-soft text-sm" aria-hidden>
              {open ? "−" : "+"}
            </span>
          )}
        </div>
      </button>
      {open && hasMore && <BenefitDetailPanel benefit={benefit} />}
    </div>
  );
}

function CoverageStatusIcon({ code }: { code: string }) {
  if (ACTIVE_COVERAGE_CODES.has(code)) {
    return (
      <span
        className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-pine text-cream text-[10px] font-bold"
        title="Active coverage"
        aria-label="Active coverage"
      >
        ✓
      </span>
    );
  }
  if (INACTIVE_COVERAGE_CODES.has(code)) {
    return (
      <span
        className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-rust text-cream text-[10px] font-bold"
        title="Inactive coverage"
        aria-label="Inactive coverage"
      >
        ×
      </span>
    );
  }
  return null;
}

function hasExpandableDetail(b: Benefit): boolean {
  if ((b.benefitsRelatedEntities ?? []).length > 0) return true;
  if ((b.eligibilityAdditionalInformationList ?? []).some((i) => i.industryCode)) return true;
  if (b.benefitsDateInformation && Object.keys(b.benefitsDateInformation).length > 0) return true;
  return false;
}

function BenefitDetailPanel({ benefit }: { benefit: Benefit }) {
  const entities = benefit.benefitsRelatedEntities ?? [];
  const industries =
    benefit.eligibilityAdditionalInformationList?.filter((i) => i.industryCode) ?? [];
  const dates = benefit.benefitsDateInformation;

  return (
    <div className="bg-cream-dim/40 border-l-2 border-ochre/40 pl-4 pr-3 py-3 mb-1 space-y-3">
      {entities.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-1.5">
            Related entities
          </div>
          <div className="space-y-2">
            {entities.map((e, i) => (
              <EntityBlock key={i} entity={e} />
            ))}
          </div>
        </div>
      )}
      {industries.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-1.5">
            Industry codes
          </div>
          <div className="text-[13px] text-ink">
            {industries.map((i) => `${i.industryCode} — ${i.industry ?? "Unknown"}`).join(", ")}
          </div>
        </div>
      )}
      {dates && Object.keys(dates).length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-1.5">
            Date information
          </div>
          <div className="text-[13px] text-ink-muted font-mono leading-snug">
            {Object.entries(dates).map(([k, v]) => (
              <div key={k}>
                <span className="text-ink font-semibold mr-2">{k}:</span>
                {typeof v === "string" ? v : JSON.stringify(v)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EntityBlock({ entity }: { entity: BenefitsRelatedEntity }) {
  const addr = entity.address;
  const contacts = entity.contactInformation?.contacts ?? [];
  return (
    <div className="text-[13px]">
      <div className="text-ink">
        <span className="font-semibold">{entity.entityName ?? "Entity"}</span>
        {entity.entityIdentifier && (
          <span className="text-ink-soft ml-2">{entity.entityIdentifier}</span>
        )}
      </div>
      {addr && (addr.address1 || addr.city) && (
        <div className="text-ink-muted">
          {[addr.address1, addr.city, addr.state, addr.postalCode].filter(Boolean).join(", ")}
        </div>
      )}
      {contacts.length > 0 && (
        <div className="text-ink-muted">
          {contacts
            .filter((c) => c.communicationMode && c.communicationNumber)
            .map((c, i) => (
              <span key={i} className="mr-3">
                <span className="font-mono text-[12px] text-ink-soft mr-1">
                  {c.communicationMode}
                </span>
                {c.communicationNumber}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}

function rowDetails(b: Benefit): string {
  const proc = procedureLabel(b);
  const additions = (b.additionalInformation ?? [])
    .map((a) => a.description?.trim())
    .filter((s): s is string => Boolean(s));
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

function rowHeadline(b: Benefit): string | null {
  const additions = (b.additionalInformation ?? [])
    .map((a) => a.description?.trim())
    .filter((s): s is string => Boolean(s));
  const proc = procedureLabel(b);
  const isProcedureOnly =
    (b.serviceTypeCodes ?? []).length === 0 && (b.serviceTypes ?? []).length === 0 && proc;
  if (isProcedureOnly) {
    return [proc, ...additions].filter(Boolean).join(" · ");
  }
  if (b.code === "F" && additions.length > 0) {
    return [proc, ...additions].filter(Boolean).join(" · ");
  }
  return null;
}

function NetworkPill({ indicator }: { indicator: string | null | undefined }) {
  if (indicator === "Yes") return <Pill tone="pine">In-network</Pill>;
  if (indicator === "No") return <Pill tone="rust">Out-of-network</Pill>;
  return null;
}

function benefitValue(b: Benefit, display: "amount" | "percent"): string {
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

function procedureLabel(b: Benefit): string | null {
  const p = b.compositeMedicalProcedureIdentifier;
  if (!p?.procedureCode) return null;
  const qualifier = p.productOrServiceIDQualifierCode === "AD"
    ? "ADA"
    : p.productOrServiceIDQualifierCode ?? p.productOrServiceIDQualifier ?? "";
  const descr = p.procedureCodeDescription?.trim();
  const parts = [qualifier, p.procedureCode, descr].filter(Boolean);
  return parts.join(" ");
}

function Pill({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: "pine" | "ochre" | "rust" | "muted";
}) {
  const cls =
    tone === "pine"
      ? "border-pine/30 bg-pine-tint text-pine-deep"
      : tone === "ochre"
        ? "border-ochre/40 bg-ochre/10 text-ochre"
        : tone === "rust"
          ? "border-rust/30 bg-rust-tint text-rust"
          : "border-rule bg-cream-dim text-ink-muted";
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10.5px] uppercase tracking-[0.12em] ${cls}`}
    >
      {children}
    </span>
  );
}

function formatTimeQualifier(tq: string | null | undefined): string | null {
  if (!tq) return null;
  if (tq === "Contract") return "Annual";
  return tq;
}

type SummaryCard = {
  label: string;
  value: string;
  description: string;
};

function buildSummary(benefits: Benefit[], requestStc?: string): SummaryCard[] {
  const cards: SummaryCard[] = [];
  const seen = new Set<string>();
  const inNetwork = benefits.filter((b) => b.inPlanNetworkIndicator === "Yes");
  const matchesStc = (b: Benefit) =>
    !requestStc || (b.serviceTypeCodes ?? []).includes(requestStc);

  function push(code: string, label: string, display: "amount" | "percent") {
    const matching = inNetwork.filter(
      (b) => b.code === code && b.coverageLevel === "Individual" && matchesStc(b)
    );
    for (const b of matching) {
      const value =
        display === "percent"
          ? formatPercent(b.benefitPercent ?? undefined)
          : formatMoney(b.benefitAmount ?? undefined);
      if (!value) continue;
      const tq = formatTimeQualifier(b.timeQualifier);
      const services = (b.serviceTypes ?? []).join(" · ");
      const description = [services, tq].filter(Boolean).join(" · ");
      const key = `${label}|${value}|${description}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push({ label, value, description });
    }
  }

  push("C", "Deductible", "amount");
  push("G", "Out of Pocket (Stop Loss)", "amount");

  const coins = inNetwork.filter((b) => b.code === "A" && matchesStc(b)).slice(0, 2);
  for (const b of coins) {
    const value = formatPercent(b.benefitPercent ?? undefined);
    if (!value) continue;
    const services = (b.serviceTypes ?? []).join(" · ");
    const description = [services, b.coverageLevel].filter(Boolean).join(" · ");
    const key = `Co-Insurance|${value}|${description}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({
      label: "Co-Insurance",
      value,
      description,
    });
  }

  return cards;
}

function SummaryCards({ cards }: { cards: SummaryCard[] }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {cards.map((c, i) => (
        <div key={i} className="rounded-md border border-rule bg-cream p-4">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-ink-soft mb-2">
            {c.label}
          </div>
          <div className="font-display text-2xl text-ink tabular-nums">{c.value}</div>
          {c.description && (
            <div className="mt-1 text-[12.5px] text-ink-muted leading-snug">
              {c.description}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function InfoSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-rule pt-6">
      <h3 className="font-display text-xl mb-4">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-3">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-1">
        {label}
      </div>
      <div className="text-base text-ink">{children}</div>
    </div>
  );
}
