"use client";

import { useState, useRef } from "react";
import {
  loadResponse,
  scenarios,
  scenariosByGroup,
  stcNames,
  type EligibilityRequest,
  type Scenario,
} from "@/data/scenarios";
import { JsonView } from "@/components/JsonView";
import { FormattedBenefits, type Response as EligibilityResponse } from "@/components/FormattedBenefits";
import { ScenarioSelect } from "@/components/ScenarioSelect";

type SentResult = {
  scenario: Scenario;
  response: EligibilityResponse;
};

type ResponseView = "formatted" | "raw";
type MainTab = "realtime" | "batch";

// ── Batch types ──────────────────────────────────────────────────────────────

type BatchPatient = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  memberId: string;
  payer: string;
  tradingPartnerId: string;
  npi: string;
};

type BatchStatus = "idle" | "processing" | "done";

type BatchResult = BatchPatient & {
  status: "active" | "inactive" | "error";
  planName: string;
  deductible: string;
  deductibleMet: string;
  copay: string;
  oop: string;
  serviceType: string;
};

// ── Mock data helpers ─────────────────────────────────────────────────────────

const MOCK_PLANS: Record<string, { planName: string; deductible: string; deductibleMet: string; copay: string; oop: string }> = {
  "0001": { planName: "Aetna Choice POS II", deductible: "$500", deductibleMet: "$320", copay: "$25", oop: "$3,500" },
  "BCBSIL": { planName: "BCBS BlueChoice PPO", deductible: "$750", deductibleMet: "$0", copay: "$30", oop: "$4,000" },
  "62308": { planName: "Evernorth Open Access Plus", deductible: "$300", deductibleMet: "$300", copay: "$20", oop: "$2,500" },
  "87726": { planName: "UHC Choice Plus", deductible: "$1,000", deductibleMet: "$450", copay: "$35", oop: "$5,000" },
  "ANTHM": { planName: "Anthem BlueAccess PPO", deductible: "$600", deductibleMet: "$150", copay: "$30", oop: "$3,800" },
  "KP": { planName: "Kaiser HMO", deductible: "$0", deductibleMet: "N/A", copay: "$20", oop: "$2,000" },
};

function getMockResult(patient: BatchPatient, idx: number): BatchResult {
  const plan = MOCK_PLANS[patient.tradingPartnerId] ?? {
    planName: "Health Plan PPO",
    deductible: "$500",
    deductibleMet: "$200",
    copay: "$25",
    oop: "$3,000",
  };
  const status = idx % 7 === 3 ? "inactive" : "active";
  return {
    ...patient,
    status,
    ...plan,
    serviceType: "Mental Health (MH)",
  };
}

// ── CSV helpers ───────────────────────────────────────────────────────────────

const CSV_HEADERS = ["firstName", "lastName", "dateOfBirth", "memberId", "payer", "tradingPartnerId", "npi"];

const SAMPLE_CSV = `firstName,lastName,dateOfBirth,memberId,payer,tradingPartnerId,npi
Sarah,Mitchell,19850512,AET993847201,Aetna,0001,1234567890
James,Thornton,19721003,BCBS44210099,Blue Cross Blue Shield,BCBSIL,1234567890
Maria,Gonzalez,19900815,CGN778321004,Evernorth (Cigna),62308,1234567890
David,Park,19681122,UHC993002145,UnitedHealthcare,87726,1234567890
Emily,Chen,19950301,ANT112349900,Anthem BCBS,ANTHM,1234567890
Robert,Williams,19801107,KP009812334,Kaiser Permanente,KP,1234567890
`;

function parseCSV(text: string): BatchPatient[] {
  const lines = text.trim().split("\n").filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = vals[i] ?? ""; });
    return obj as unknown as BatchPatient;
  });
}

function downloadSampleCSV() {
  const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "lifestance-eligibility-sample.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function Home() {
  const [mainTab, setMainTab] = useState<MainTab>("realtime");

  // realtime state
  const [scenario, setScenario] = useState<Scenario>(scenarios[0]);
  const [sent, setSent] = useState<SentResult | null>(null);
  const [view, setView] = useState<ResponseView>("formatted");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setView("formatted");
    const target = scenario;
    const response = (await loadResponse(target.id)) as EligibilityResponse;
    setSent({ scenario: target, response });
  }

  function handleSelect(next: Scenario) {
    setScenario(next);
    setSent(null);
    setView("formatted");
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      <Header />

      <main className="flex-1 relative z-[2]">
        <div className="mx-auto max-w-[1360px] px-6 md:px-10 py-8 md:py-10">
          <Intro />

          {/* Main tab switcher */}
          <div className="flex items-center gap-1 mb-6 border-b border-rule">
            <MainTabButton active={mainTab === "realtime"} onClick={() => setMainTab("realtime")}>
              Real-time check
            </MainTabButton>
            <MainTabButton active={mainTab === "batch"} onClick={() => setMainTab("batch")}>
              Batch check
              <span className="ml-2 text-[10px] font-mono bg-pine/10 text-pine px-1.5 py-0.5 rounded">
                POST /batch-eligibility
              </span>
            </MainTabButton>
          </div>

          {mainTab === "realtime" && (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] gap-6 lg:gap-8">
              <RequestColumn scenario={scenario} onSelect={handleSelect} onSubmit={handleSubmit} />
              <ResponseColumn scenario={scenario} sent={sent} view={view} onViewChange={setView} />
            </div>
          )}

          {mainTab === "batch" && <BatchTab />}
        </div>
      </main>
    </div>
  );
}

// ── Main tab button ───────────────────────────────────────────────────────────

function MainTabButton({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={[
        "relative px-4 h-11 flex items-center font-sans text-[14px] tracking-[0.01em] transition-colors gap-2",
        active ? "text-ink" : "text-ink-soft hover:text-ink",
      ].join(" ")}
    >
      {children}
      {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-ink" />}
    </button>
  );
}

// ── Batch tab ─────────────────────────────────────────────────────────────────

function BatchTab() {
  const [patients, setPatients] = useState<BatchPatient[]>([]);
  const [batchStatus, setBatchStatus] = useState<BatchStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<BatchResult[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(file: File) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const parsed = parseCSV(text);
      setPatients(parsed);
      setResults([]);
      setBatchStatus("idle");
      setProgress(0);
    };
    reader.readAsText(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  async function runBatch() {
    if (patients.length === 0) return;
    setBatchStatus("processing");
    setProgress(0);
    setResults([]);

    const batchResults: BatchResult[] = [];
    for (let i = 0; i < patients.length; i++) {
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 400));
      batchResults.push(getMockResult(patients[i], i));
      setProgress(Math.round(((i + 1) / patients.length) * 100));
      setResults([...batchResults]);
    }
    setBatchStatus("done");
  }

  const activeCount = results.filter((r) => r.status === "active").length;
  const inactiveCount = results.filter((r) => r.status === "inactive").length;

  return (
    <div className="space-y-6">
      {/* Upload area */}
      <div className="border border-rule bg-cream-raised rounded-lg">
        <div className="px-5 py-3 border-b border-rule flex items-center justify-between">
          <span className="font-display text-[15px] tracking-[-0.005em]">Upload patient list</span>
          <button
            onClick={downloadSampleCSV}
            className="text-[12px] text-pine hover:text-pine-deep underline underline-offset-2 transition-colors"
          >
            Download sample CSV ↓
          </button>
        </div>

        <div className="p-5">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
            className={[
              "border-2 border-dashed rounded-lg px-6 py-10 text-center cursor-pointer transition-colors",
              dragOver ? "border-pine bg-pine-tint/40" : "border-rule hover:border-pine/50 hover:bg-cream-dim/30",
            ].join(" ")}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />
            <div className="text-[32px] mb-2">📋</div>
            <p className="font-sans text-[14px] text-ink-muted">
              {patients.length > 0
                ? `${patients.length} patients loaded — click to replace`
                : "Drop a CSV file here or click to browse"}
            </p>
            <p className="font-mono text-[11px] text-ink-soft mt-1">
              Required columns: firstName, lastName, dateOfBirth, memberId, payer, tradingPartnerId, npi
            </p>
          </div>

          {patients.length > 0 && (
            <div className="mt-4">
              <div className="text-[11px] uppercase tracking-[0.14em] text-ink-soft mb-2">
                Preview — {patients.length} patients
              </div>
              <div className="overflow-auto rounded border border-rule max-h-[200px] scroll-thin">
                <table className="w-full text-[12px] font-sans">
                  <thead className="bg-cream-dim sticky top-0">
                    <tr>
                      {CSV_HEADERS.map((h) => (
                        <th key={h} className="text-left px-3 py-2 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {patients.map((p, i) => (
                      <tr key={i} className="border-b border-rule last:border-0 hover:bg-cream-dim/30">
                        <td className="px-3 py-2 text-ink">{p.firstName}</td>
                        <td className="px-3 py-2 text-ink">{p.lastName}</td>
                        <td className="px-3 py-2 text-ink-muted font-mono">{p.dateOfBirth}</td>
                        <td className="px-3 py-2 text-ink-muted font-mono">{p.memberId}</td>
                        <td className="px-3 py-2 text-ink-muted">{p.payer}</td>
                        <td className="px-3 py-2 text-ink-muted font-mono">{p.tradingPartnerId}</td>
                        <td className="px-3 py-2 text-ink-muted font-mono">{p.npi}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <button
                  onClick={runBatch}
                  disabled={batchStatus === "processing"}
                  className="group inline-flex items-center justify-center gap-2 rounded-sm bg-pine text-cream font-sans text-[14px] tracking-[0.01em] py-3 px-6 hover:bg-pine-deep transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {batchStatus === "processing" ? (
                    <>Processing {progress}%…</>
                  ) : (
                    <>
                      Run batch eligibility check
                      <span className="transition-transform group-hover:translate-x-0.5">→</span>
                    </>
                  )}
                </button>
                <span className="text-[11px] text-ink-soft font-mono">
                  POST /eligibility-manager/batch-eligibility
                </span>
              </div>

              {batchStatus === "processing" && (
                <div className="mt-3">
                  <div className="h-1.5 bg-cream-dim rounded-full overflow-hidden">
                    <div
                      className="h-full bg-pine rounded-full transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-ink-soft mt-1">
                    Processed {results.length} of {patients.length} patients…
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="border border-rule bg-cream-raised rounded-lg anim-fade-up">
          <div className="px-5 py-3 border-b border-rule flex items-center justify-between">
            <span className="font-display text-[15px] tracking-[-0.005em]">
              Batch results
              {batchStatus === "done" && (
                <span className="ml-3 text-[11px] font-sans font-normal text-pine">
                  ✓ Complete
                </span>
              )}
            </span>
            {batchStatus === "done" && (
              <div className="flex items-center gap-4 text-[12px]">
                <span className="flex items-center gap-1.5 text-pine-deep">
                  <span className="h-2 w-2 rounded-full bg-pine inline-block" />
                  {activeCount} active
                </span>
                <span className="flex items-center gap-1.5 text-rust">
                  <span className="h-2 w-2 rounded-full bg-rust inline-block" />
                  {inactiveCount} inactive
                </span>
              </div>
            )}
          </div>

          <div className="overflow-auto scroll-thin">
            <table className="w-full text-[12px] font-sans">
              <thead className="bg-cream-dim">
                <tr>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Patient</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Payer / Plan</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Status</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Deductible</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Met</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Copay</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">OOP Max</th>
                  <th className="text-left px-4 py-2.5 text-ink-soft font-medium uppercase tracking-wide text-[10px] border-b border-rule">Service</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i} className="border-b border-rule last:border-0 hover:bg-cream-dim/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{r.firstName} {r.lastName}</div>
                      <div className="text-ink-soft font-mono text-[10px] mt-0.5">{r.memberId}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-ink">{r.payer}</div>
                      <div className="text-ink-soft text-[11px] mt-0.5">{r.planName}</div>
                    </td>
                    <td className="px-4 py-3">
                      {r.status === "active" ? (
                        <span className="inline-flex items-center gap-1.5 text-pine-deep text-[11px] font-medium bg-pine-tint px-2 py-0.5 rounded-full">
                          <span className="h-1.5 w-1.5 rounded-full bg-pine" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rust text-[11px] font-medium bg-rust-tint px-2 py-0.5 rounded-full">
                          <span className="h-1.5 w-1.5 rounded-full bg-rust" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink font-mono">{r.deductible}</td>
                    <td className="px-4 py-3 text-pine-deep font-mono">{r.deductibleMet}</td>
                    <td className="px-4 py-3 text-ink font-mono">{r.copay}</td>
                    <td className="px-4 py-3 text-ink font-mono">{r.oop}</td>
                    <td className="px-4 py-3 text-ink-muted">{r.serviceType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {batchStatus === "done" && (
            <div className="px-5 py-3 border-t border-rule flex items-center justify-between">
              <span className="text-[11px] text-ink-soft">
                Mock response — uses Stedi batch eligibility API format
              </span>
              <button
                onClick={() => {
                  const rows = [
                    ["Patient", "Payer", "Plan", "Status", "Deductible", "Met", "Copay", "OOP Max"],
                    ...results.map((r) => [
                      `${r.firstName} ${r.lastName}`,
                      r.payer,
                      r.planName,
                      r.status,
                      r.deductible,
                      r.deductibleMet,
                      r.copay,
                      r.oop,
                    ]),
                  ];
                  const csv = rows.map((r) => r.join(",")).join("\n");
                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "eligibility-results.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="text-[12px] text-pine hover:text-pine-deep underline underline-offset-2 transition-colors"
              >
                Export results CSV ↓
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Existing components (unchanged) ──────────────────────────────────────────

function Header() {
  return (
    <header className="relative z-[2] border-b border-rule/70 bg-white">
      <div className="mx-auto max-w-[1360px] px-6 md:px-10 h-41 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/lifestance-logo.png"
            alt="LifeStance Health"
className="h-40 w-auto"
          />
          <span className="font-display text-[18px] tracking-[-0.01em] leading-none">
            Benefits Eligibility Checker
          </span>
        </div>
        <div className="flex items-center gap-5 text-sm">
          <a
            href="https://www.stedi.com/docs/healthcare/api-reference/mock-requests-eligibility-checks"
            target="_blank"
            rel="noreferrer"
            className="text-ink hover:text-pine underline decoration-rule underline-offset-4 decoration-1 hover:decoration-pine transition-colors"
          >
            API reference ↗
          </a>
        </div>
      </div>
    </header>
  );
}

function Intro() {
  return (
    <div className="mb-6 md:mb-8 rounded-md border border-rust/40 bg-rust-tint/60 px-5 py-4 text-center text-[14px] leading-relaxed text-ink">
      <strong className="font-semibold">Example frontend – Not for production use.</strong>
      <br />
      This app shows how to build a frontend for{" "}
      <a
        href="https://www.stedi.com/docs/healthcare/api-reference/post-healthcare-eligibility"
        target="_blank"
        rel="noreferrer"
        className="underline decoration-rule underline-offset-4 decoration-1 hover:text-pine hover:decoration-pine transition-colors"
      >
        Stedi&rsquo;s real-time eligibility API
      </a>
      . It uses{" "}
      <a
        href="https://www.stedi.com/docs/healthcare/api-reference/mock-requests-eligibility-checks"
        target="_blank"
        rel="noreferrer"
        className="underline decoration-rule underline-offset-4 decoration-1 hover:text-pine hover:decoration-pine transition-colors"
      >
        mock eligibility requests and responses
      </a>.
    </div>
  );
}

function RequestColumn({
  scenario,
  onSelect,
  onSubmit,
}: {
  scenario: Scenario;
  onSelect: (s: Scenario) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const req: EligibilityRequest = scenario.request;
  const dep = req.dependents?.[0];

  return (
    <aside className="relative z-20 lg:sticky lg:top-6 self-start">
      <div className="relative border border-rule bg-cream-raised/80 backdrop-blur-sm rounded-lg">
        <PanelHeader title="Eligibility request" />

        <div className="px-5 pb-5">
          <StepLabel title="Select a request" />
          <ScenarioSelect
            scenario={scenario}
            scenariosByGroup={scenariosByGroup}
            onSelect={onSelect}
          />
        </div>

        <form onSubmit={onSubmit}>
          <RequestFieldsDisclosure>
            <div className="px-5 pb-5 pt-5 grid grid-cols-2 gap-x-6 gap-y-5">
              <Field label="Payer (trading partner ID)" className="col-span-2">
                <MonoInputish>
                  {req.tradingPartnerServiceId}
                  <span className="ml-2 text-ink-muted font-sans text-[13px]">
                    {scenario.payer}
                  </span>
                </MonoInputish>
              </Field>

              <FieldGroup title="Encounter">
                <Field label="Service type code" className="col-span-2">
                  <MonoInputish>
                    {req.encounter.serviceTypeCodes[0]}
                    <span className="ml-2 text-ink-muted font-sans text-[13px]">
                      {stcNames[req.encounter.serviceTypeCodes[0]]}
                    </span>
                  </MonoInputish>
                </Field>
              </FieldGroup>

              <FieldGroup title="Provider">
                <OptionalField label="Organization" value={req.provider.organizationName} wide />
                <OptionalField label="First name" value={req.provider.firstName} />
                <OptionalField label="Last name" value={req.provider.lastName} />
                <OptionalField label="NPI" value={req.provider.npi} wide />
              </FieldGroup>

              <FieldGroup title="Subscriber">
                <OptionalField label="First name" value={req.subscriber.firstName} />
                <OptionalField label="Last name" value={req.subscriber.lastName} />
                <OptionalField label="Date of birth" value={req.subscriber.dateOfBirth} />
                <OptionalField label="Member ID" value={req.subscriber.memberId} />
                <OptionalField label="SSN" value={req.subscriber.ssn} />
              </FieldGroup>

              {dep && (
                <FieldGroup title="Dependent">
                  <OptionalField label="First name" value={dep.firstName} />
                  <OptionalField label="Last name" value={dep.lastName} />
                  <OptionalField label="Date of birth" value={dep.dateOfBirth} />
                </FieldGroup>
              )}
            </div>
          </RequestFieldsDisclosure>

          <div className="px-5 pb-5 pt-5 border-t border-rule">
            <StepLabel title="Submit request" />
            <button
              type="submit"
              className="group w-full inline-flex items-center justify-center gap-2 rounded-sm bg-pine text-cream font-sans text-[15px] tracking-[0.01em] py-3.5 px-5 hover:bg-pine-deep transition-colors"
            >
              Run eligibility check
              <span className="transition-transform group-hover:translate-x-0.5">→</span>
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}

function RequestFieldsDisclosure({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-rule">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-cream-dim/40 transition-colors"
      >
        <span className="font-sans text-[13px] text-ink-muted">
          View request fields
        </span>
        <span className="text-ink-soft text-lg leading-none">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="anim-fade-up border-t border-rule">{children}</div>}
    </div>
  );
}

function StepLabel({ title }: { title: string }) {
  return (
    <div className="mb-2 text-[11px] uppercase tracking-[0.16em] text-ink-soft">
      {title}
    </div>
  );
}

function ResponseColumn({
  scenario,
  sent,
  view,
  onViewChange,
}: {
  scenario: Scenario;
  sent: SentResult | null;
  view: ResponseView;
  onViewChange: (v: ResponseView) => void;
}) {
  return (
    <section className="border border-rule bg-cream-raised rounded-lg flex flex-col min-h-[640px]">
      <div className="flex items-center justify-between border-b border-rule px-5 h-14">
        <div className="flex items-center gap-6">
          <TabButton active={view === "formatted"} onClick={() => onViewChange("formatted")}>
            Formatted response
          </TabButton>
          <TabButton active={view === "raw"} onClick={() => onViewChange("raw")}>
            JSON response
          </TabButton>
        </div>
        {sent && (
          <span className="inline-flex items-center gap-2 text-[12px] text-pine-deep">
            <span className="h-1.5 w-1.5 rounded-full bg-pine" />
            200 OK
          </span>
        )}
      </div>

      <div className="flex-1 p-6 md:p-10">
        {!sent && <EmptyState />}
        {sent && view === "formatted" && (
          <FormattedBenefits
            response={sent.response}
            requestStc={sent.scenario.request.encounter.serviceTypeCodes[0]}
            payerLabel={sent.scenario.payer}
          />
        )}
        {sent && view === "raw" && (
          <div className="anim-fade-up">
            <JsonView data={sent.response} />
          </div>
        )}
      </div>

      <RequestPreviewDrawer request={scenario.request} />
    </section>
  );
}

function TabButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "relative h-14 -mb-px flex items-center font-sans text-[14px] tracking-[0.01em] transition-colors",
        active ? "text-ink" : "text-ink-soft hover:text-ink",
      ].join(" ")}
    >
      {children}
      {active && (
        <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-ink" />
      )}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="max-w-md mx-auto text-center">
      <div className="mb-6 mx-auto inline-flex items-center justify-center h-16 w-24 rounded-full border border-rule">
        <span className="font-display italic text-[32px] text-ink-soft">?</span>
      </div>
      <p className="text-ink-muted leading-relaxed">
        Choose a mock request from the left, then click <strong className="text-ink font-semibold">Run eligibility check</strong>.
      </p>
    </div>
  );
}

function RequestPreviewDrawer({ request }: { request: EligibilityRequest }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-rule bg-cream-dim/40">
      <button
        className="w-full px-5 py-3 flex items-center justify-between text-left hover:bg-cream-dim/60 transition-colors"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="font-sans text-[13px] text-ink-muted">
          <span className="font-mono text-[11px] text-ink-soft mr-2">
            POST /change/medicalnetwork/eligibility/v3
          </span>
          View the JSON request body
        </span>
        <span className="text-ink-soft text-lg leading-none">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="anim-fade-up border-t border-rule px-5 py-4 max-h-[280px] overflow-auto scroll-thin">
          <JsonView data={request} />
        </div>
      )}
    </div>
  );
}

function PanelHeader({ title }: { title: string }) {
  return (
    <div className="px-5 py-3">
      <span className="font-display text-[15px] tracking-[-0.005em]">{title}</span>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="text-[10.5px] uppercase tracking-[0.16em] text-ink-soft mb-1.5">
        {label}
      </div>
      {children}
    </div>
  );
}

function OptionalField({
  label,
  value,
  wide,
}: {
  label: string;
  value: string | undefined;
  wide?: boolean;
}) {
  if (!value) return null;
  return (
    <Field label={label} className={wide ? "col-span-2" : undefined}>
      <MonoInputish>{value}</MonoInputish>
    </Field>
  );
}

function FieldGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="col-span-2">
      <div className="border-t border-rule pt-4 mb-3">
        <div className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">
          {title}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4">{children}</div>
    </div>
  );
}

function MonoInputish({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-cream border-b border-rule py-1.5 font-mono text-[13px] text-ink">
      {children}
    </div>
  );
}