"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { formatDate, titleCase } from "@/lib/format";
import {
  benefitDisplay,
  benefitValue,
  buildSummary,
  categoryOrder,
  formatTimeQualifier,
  groupByService,
  hasExpandableDetail,
  isBenefitSparse,
  rowDetails,
  rowHeadline,
  sortServiceGroups,
  uniqueBenefitDates,
} from "./benefits";
import type {
  AaaError,
  Benefit,
  BenefitsRelatedEntity,
  Filters,
  Person,
  Response,
  ServiceLabel,
  SummaryCard,
} from "./types";

export type { Response } from "./types";

const ACTIVE_COVERAGE_CODES = new Set(["1", "2", "3", "4", "5"]);
const INACTIVE_COVERAGE_CODES = new Set(["6", "7", "8", "I"]);
const ACTIVE_STATUS_BENEFIT_CODES = new Set(["1", "2", "3", "4", "5", "6", "7", "8", "I"]);

const PlanDatesContext = createContext<Record<string, unknown>>({});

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
    return <ErrorView errs={errs} payerLabel={payerLabel} />;
  }
  return <CoverageView response={response} requestStc={requestStc} payerLabel={payerLabel} />;
}

function ErrorView({ errs, payerLabel }: { errs: AaaError[]; payerLabel?: string }) {
  return (
    <div className="anim-fade-up space-y-8">
      <div className="flex items-baseline gap-3 flex-wrap">
        <span className="inline-flex items-center gap-2 rounded-full border border-rust/30 bg-rust-tint px-3 py-1 text-xs uppercase tracking-[0.14em] text-rust">
          <span className="h-1.5 w-1.5 rounded-full bg-rust" />
          Payer error
        </span>
        <span className="text-sm text-ink-muted">{payerLabel ?? "Unknown payer"}</span>
      </div>

      {errs.map((err, i) => (
        <article key={i} className="border-t border-rule pt-6">
          <div className="flex items-baseline gap-3 mb-1">
            <div className="font-display text-2xl">
              AAA
              <span className="text-rust">·</span>
              {err.code}
            </div>
            {err.field && err.field !== "AAA" && (
              <div className="text-xs text-ink-soft uppercase tracking-[0.14em]">
                {err.field}
              </div>
            )}
          </div>
          <h3 className="font-display text-xl text-ink mb-4">{err.description}</h3>
          {err.followupAction && <Row label="Follow-up">{err.followupAction}</Row>}
          {err.location && <Row label="Location">{err.location}</Row>}
          {err.possibleResolutions && (
            <div className="mt-4">
              <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-2">
                Resolution guidance
              </div>
              <p className="text-sm text-ink-muted leading-relaxed">
                {err.possibleResolutions.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}
              </p>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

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
  const dependent = response.dependents?.[0];
  const plan = response.planInformation;
  const dates = response.planDateInformation;
  const benefits = response.benefitsInformation ?? [];
  const relevant = benefits.filter((b) => !ACTIVE_STATUS_BENEFIT_CODES.has(b.code));
  const summary = buildSummary(benefits, requestStc);

  return (
    <div className="anim-fade-up space-y-10">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-pine/20 bg-pine-tint px-3 py-1 text-xs uppercase tracking-[0.14em] text-pine-deep">
          <span className="h-1.5 w-1.5 rounded-full bg-pine" />
          {activeStatus?.status ?? "Coverage found"}
        </span>
      </div>

      {summary.length > 0 && <SummaryCards cards={summary} />}

      {sub && <PersonSection title="Subscriber" person={sub} />}
      {dependent && <PersonSection title="Dependent" person={dependent} />}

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
        <Row label="Name">{payerLabel ?? response.payer?.name ?? "—"}</Row>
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

      {relevant.length > 0 && (
        <PlanDatesContext.Provider value={dates ?? {}}>
          <BenefitsSection benefits={relevant} requestStc={requestStc} />
        </PlanDatesContext.Provider>
      )}
    </div>
  );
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

function PersonSection({ title, person }: { title: string; person: Person }) {
  const nameParts = [person.firstName, person.lastName].filter(Boolean) as string[];
  const name = nameParts.length > 0 ? nameParts.map(titleCase).join(" ") : null;
  return (
    <InfoSection title={title}>
      {name && <Row label="Name">{name}</Row>}
      {person.memberId && (
        <Row label="Member ID">
          <span className="font-mono text-[13px]">{person.memberId}</span>
        </Row>
      )}
      {person.dateOfBirth && (
        <Row label="Date of birth">{formatDate(person.dateOfBirth)}</Row>
      )}
      {person.gender && <Row label="Gender">{person.gender}</Row>}
      {person.relationToSubscriber && (
        <Row label="Relation">{person.relationToSubscriber}</Row>
      )}
    </InfoSection>
  );
}

function BenefitsSection({
  benefits,
  requestStc,
}: {
  benefits: Benefit[];
  requestStc?: string;
}) {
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

  const serviceGroups = useMemo(
    () => sortServiceGroups(groupByService(filtered), requestStc),
    [filtered, requestStc]
  );
  const activeFilters = Object.entries(filters).filter(([, v]) => v);

  return (
    <section className="border-t border-rule pt-6">
      <div className="flex items-baseline justify-between mb-5">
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
      <div className="flex flex-wrap gap-2 mb-6">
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
      <div className="space-y-8">
        {serviceGroups.map((sg) => (
          <ServiceSection key={sg.key} group={sg} />
        ))}
        {serviceGroups.length === 0 && (
          <div className="text-[13px] text-ink-muted">
            No benefits match the selected filters.
          </div>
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
  return (
    <label className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted">
      <span>{label}:</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="bg-cream border border-rule rounded px-2 py-1 text-[12.5px] text-ink"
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

function ServiceSection({
  group,
}: {
  group: { key: string; group: ServiceLabel; items: Benefit[] };
}) {
  const typeMap = new Map<string, { key: string; group: { code: string; name: string }; items: Benefit[] }>();
  const typeOrder: string[] = [];
  for (const b of group.items) {
    const existing = typeMap.get(b.code);
    if (existing) existing.items.push(b);
    else {
      typeMap.set(b.code, { key: b.code, group: { code: b.code, name: b.name }, items: [b] });
      typeOrder.push(b.code);
    }
  }
  const typeGroups = typeOrder.map((k) => typeMap.get(k)!);
  typeGroups.sort((a, b) => categoryOrder(a.group.code) - categoryOrder(b.group.code));

  const isSparseSection =
    typeGroups.length === 1 &&
    typeGroups[0].items.length === 1 &&
    isBenefitSparse(typeGroups[0].items[0]);

  if (isSparseSection) {
    const tg = typeGroups[0];
    const b = tg.items[0];
    const display = benefitDisplay(b.code);
    const value = benefitValue(b, display);
    return (
      <div className="flex items-baseline justify-between gap-6 py-3 border-t border-rule-soft">
        <div className="flex items-baseline gap-2 min-w-0">
          {group.group.code && (
            <span className="font-mono text-[13px] font-semibold text-pine-deep">
              {group.group.code}
            </span>
          )}
          <span className="font-display text-[17px] text-ink">{group.group.name}</span>
          <span className="text-ink-soft">·</span>
          <span className="text-[12.5px] text-ink-muted">{tg.group.name}</span>
        </div>
        {value && (
          <div className="font-display text-lg text-ink tabular-nums whitespace-nowrap">
            {value}
          </div>
        )}
      </div>
    );
  }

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
        {typeGroups.map((tg) => {
          const isProcedureGroup = group.key.startsWith("procedures:");
          const redundantLabel =
            typeGroups.length === 1 && tg.group.name === group.group.name;
          return (
            <div key={tg.key}>
              {!redundantLabel && (
                <div className="text-[14px] text-ink font-semibold tracking-[-0.005em] mb-2">
                  {tg.group.name}
                </div>
              )}
              {isProcedureGroup && tg.items.length > 4 ? (
                <CollapsedProcedureRows benefits={tg.items} />
              ) : (
                <div className="divide-y divide-rule-soft">
                  {tg.items.map((b, i) => (
                    <BenefitRow key={i} benefit={b} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CollapsedProcedureRows({ benefits }: { benefits: Benefit[] }) {
  const display = benefitDisplay(benefits[0]?.code ?? "");
  type RowKey = {
    value: string;
    note: string;
    network: string | null | undefined;
    coverageLevel: string | null | undefined;
    codes: string[];
  };
  const groups = new Map<string, RowKey>();
  for (const b of benefits) {
    const value = benefitValue(b, display);
    const code = b.compositeMedicalProcedureIdentifier?.procedureCode;
    if (!code) continue;
    const note =
      (b.additionalInformation ?? [])
        .map((a) => a.description?.trim())
        .filter(Boolean)
        .join(" · ") ?? "";
    if (!value && !note) continue;
    const key = `${value}|${note}|${b.inPlanNetworkIndicator ?? ""}|${b.coverageLevel ?? ""}`;
    const existing = groups.get(key);
    if (existing) existing.codes.push(code);
    else
      groups.set(key, {
        value,
        note,
        network: b.inPlanNetworkIndicator,
        coverageLevel: b.coverageLevel,
        codes: [code],
      });
  }
  return (
    <div className="divide-y divide-rule-soft">
      {Array.from(groups.values()).map((g, i) => (
        <div key={i} className="py-2.5 flex items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            {(g.network || g.coverageLevel) && (
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <NetworkPill indicator={g.network} />
                {g.coverageLevel && <Pill tone="pine">{g.coverageLevel}</Pill>}
              </div>
            )}
            {g.note && (
              <div className="text-[12.5px] text-ink-muted leading-snug mb-1">{g.note}</div>
            )}
            <div className="text-[12.5px] text-ink-muted leading-snug font-mono">
              {g.codes.join(", ")}
            </div>
          </div>
          {g.value && (
            <div className="font-display text-lg text-ink tabular-nums whitespace-nowrap">
              {g.value}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function BenefitRow({ benefit }: { benefit: Benefit }) {
  const planDates = useContext(PlanDatesContext);
  const display = benefitDisplay(benefit.code);
  const value = benefitValue(benefit, display);
  const details = rowDetails(benefit);
  const hasMore = hasExpandableDetail(benefit, planDates);
  const headline = rowHeadline(benefit);

  return (
    <div>
      <div className="w-full py-2.5 flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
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
          {headline && <div className="mt-1.5 text-[13.5px] text-ink">{headline}</div>}
          {details && !headline && (
            <div className="mt-1.5 text-[12.5px] text-ink-muted leading-snug">{details}</div>
          )}
          {benefit.planCoverage && (
            <div className="mt-0.5 text-[12px] text-ink-soft italic">
              {benefit.planCoverage}
            </div>
          )}
        </div>
        {value && (
          <div className="font-display text-lg text-ink tabular-nums whitespace-nowrap">
            {value}
          </div>
        )}
      </div>
      {hasMore && <BenefitDetailPanel benefit={benefit} />}
    </div>
  );
}

function BenefitDetailPanel({ benefit }: { benefit: Benefit }) {
  const planDates = useContext(PlanDatesContext);
  const entities = benefit.benefitsRelatedEntities ?? [];
  const industries =
    benefit.eligibilityAdditionalInformationList?.filter((i) => i.industryCode) ?? [];
  const dateEntries = uniqueBenefitDates(benefit.benefitsDateInformation, planDates);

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
      {dateEntries.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-1.5">
            Date information
          </div>
          <div className="text-[13px] text-ink-muted leading-snug">
            {dateEntries.map(([k, v]) => {
              const label = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
              const value =
                typeof v === "string"
                  ? /^\d{8}$/.test(v) ? formatDate(v) : v
                  : JSON.stringify(v);
              return (
                <div key={k}>
                  <span className="text-ink font-semibold mr-2">{label}:</span>
                  {value}
                </div>
              );
            })}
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

function NetworkPill({ indicator }: { indicator: string | null | undefined }) {
  if (indicator === "Yes") return <Pill tone="pine">In-network</Pill>;
  if (indicator === "No") return <Pill tone="rust">Out-of-network</Pill>;
  return null;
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
