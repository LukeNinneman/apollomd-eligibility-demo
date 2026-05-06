"use client";

import { useEffect, useRef, useState } from "react";
import type { Scenario, ScenarioGroup } from "@/data/scenarios";

const GROUP_LABELS: Record<ScenarioGroup, string> = {
  subscriber: "Subscriber only",
  dependent: "Dependent",
  dental: "Dental",
  error: "Error scenarios",
};

export function ScenarioSelect({
  scenario,
  scenariosByGroup,
  onSelect,
}: {
  scenario: Scenario;
  scenariosByGroup: Record<ScenarioGroup, Scenario[]>;
  onSelect: (s: Scenario) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const summary =
    scenario.group === "error"
      ? `${scenario.label} · UnitedHealthcare`
      : `${scenario.payer} · ${GROUP_LABELS[scenario.group]}`;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 rounded-sm border border-rule bg-cream px-3.5 py-2.5 text-left text-[14px] text-ink hover:border-ink-soft transition-colors"
      >
        <span className="truncate">{summary}</span>
        <span
          className={`text-ink-soft transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          ▾
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          style={{ maxHeight: "min(360px, calc(100vh - 200px))" }}
          className="anim-fade-up absolute z-10 mt-1.5 w-full overflow-auto overscroll-contain scroll-thin rounded-sm border border-rule bg-cream-raised shadow-lg"
        >
          {(Object.keys(GROUP_LABELS) as ScenarioGroup[]).map((group) => {
            const items = scenariosByGroup[group];
            if (!items.length) return null;
            const isError = group === "error";
            return (
              <div key={group} className="py-1.5">
                <div className="px-3.5 pt-1 pb-1 text-[10.5px] uppercase tracking-[0.16em] text-ink-soft">
                  {GROUP_LABELS[group]}
                </div>
                {items.map((s) => {
                  const selected = s.id === scenario.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelect(s);
                        setOpen(false);
                      }}
                      className={[
                        "w-full text-left px-3.5 py-1.5 text-[14px] transition-colors flex items-center justify-between gap-3",
                        selected
                          ? isError
                            ? "bg-rust-tint text-rust"
                            : "bg-pine-tint text-pine-deep"
                          : isError
                            ? "text-rust hover:bg-rust-tint/60"
                            : "text-ink hover:bg-pine-tint/60",
                      ].join(" ")}
                    >
                      <span className="truncate">{s.label}</span>
                      {!isError && s.payer !== s.label && (
                        <span className="text-ink-soft text-[12px] truncate">
                          {s.payer}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
