import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { EvidenceItem, IncidentRecord, ProposedChange, ResolutionPlan } from "../types";
import { DiffViewer } from "./DiffViewer";
import { EvidencePill } from "./EvidenceBadge";
import { FixPrompt } from "./FixPrompt";

export interface RankedFix {
  id: string;
  change: ProposedChange;
  confidence: number;
  recommended: boolean;
  chooseWhen: string;
  mainRisk: string;
  check: string;
  reviewNote: string;
}

const WEIGHT = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const;

/** Every fix for one incident, most confident first. */
export function rankedFixes(plan: ResolutionPlan): RankedFix[] {
  const risk = [...plan.risks].sort((a, b) => WEIGHT[b.severity] - WEIGHT[a.severity] || WEIGHT[b.likelihood] - WEIGHT[a.likelihood])[0];
  const all: RankedFix[] = [
    {
      id: "recommended",
      change: plan.proposed_change,
      confidence: plan.recommendation.confidence_pct,
      recommended: true,
      chooseWhen: "",
      mainRisk: risk?.risk ?? "",
      check: plan.validation.success_criteria[0] ?? plan.validation.staging_tests[0] ?? "",
      reviewNote: "",
    },
    ...(plan.alternatives ?? []).map((a) => ({
      id: a.fix_id,
      change: a,
      confidence: a.confidence_pct,
      recommended: false,
      chooseWhen: a.tradeoff,
      mainRisk: a.main_risk,
      check: a.check,
      reviewNote: a.review_note,
    })),
  ];
  return all.sort((a, b) => b.confidence - a.confidence || Number(b.recommended) - Number(a.recommended));
}

/** Which fix the last approval covers, or "" when nothing is approved. */
export function approvedFixId(incident: IncidentRecord): string {
  if (incident.status !== "APPROVED") return "";
  return [...incident.decisions].reverse().find((d) => d.decision === "APPROVE")?.fix_id ?? "recommended";
}

function FixRow({ fix, rank, incident, approved, startOpen, evidence }: { fix: RankedFix; rank: number; incident: IncidentRecord; approved: boolean; startOpen: boolean; evidence: Record<string, EvidenceItem> }) {
  const [open, setOpen] = useState(startOpen);
  const id = useId();
  const { change } = fix;
  const where = [change.target_system, change.target_resource].filter(Boolean).join(" / ");
  const facts = ([["Where", where], ["Choose it when", fix.chooseWhen], ["Main risk", fix.mainRisk], ["How to tell it worked", fix.check], ["Reviewer's note", fix.reviewNote]] as const).filter(([, v]) => v);
  return (
    <li className="rounded-xl panel-inset">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex w-full cursor-pointer items-center gap-4 rounded-xl p-4 text-left hover:bg-hover">
        <span className="font-mono text-sm text-mute-2">{rank}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-ink">{change.title}</span>
          <span className="mt-0.5 block text-[13px] text-mute-2">
            {fix.recommended ? "Recommended" : "Alternative"}
            {approved && <strong className="text-ink"> · Approved</strong>}
          </span>
        </span>
        <span className="text-right">
          <span className="block text-base font-bold text-ink">{fix.confidence}%</span>
          <span className="block text-xs text-mute-2">confidence</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={id} className="space-y-4 border-t border-line p-4">
          <p className="text-sm leading-relaxed text-ink-2">{change.description}</p>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-[13px] leading-relaxed sm:grid-cols-[10rem_1fr]">
            {facts.map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="text-mute-2">{k}</dt>
                <dd className={`break-words text-ink-2 ${k === "Where" ? "font-mono" : ""}`}>{v}</dd>
              </React.Fragment>
            ))}
          </dl>
          {change.evidence_ids.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[13px] text-mute-2">Evidence</span>
              {change.evidence_ids.map((e) => <EvidencePill key={e} evidenceId={e} evidenceMap={evidence} />)}
            </div>
          )}
          {change.proposed_diff && change.proposed_diff.trim() !== "N/A" && <DiffViewer diff={change.proposed_diff} title={change.target_resource || change.title} />}
          {!fix.recommended && <p className="text-[13px] text-mute-2">An alternative has no test or rollback plan of its own. Agree on one before using it.</p>}
          <FixPrompt incidentId={incident.incident_id} fixId={fix.id} version={`${incident.resolution?.generated_at}|${incident.status}|${incident.decisions.length}`} />
        </div>
      )}
    </li>
  );
}

export function FixList({ incident, plan }: { incident: IncidentRecord; plan: ResolutionPlan }) {
  const fixes = rankedFixes(plan);
  const approved = approvedFixId(incident);
  const evidence = Object.fromEntries(incident.evidence_ledger.map((e) => [e.evidence_id, e]));
  return (
    <section className="space-y-4 rounded-xl p-6 panel-surface">
      <div>
        <h2 className="text-base font-bold text-ink">{fixes.length > 1 ? `${fixes.length} suggested fixes` : "Suggested fix"}</h2>
        <p className="mt-0.5 text-[13px] text-mute-2">
          {fixes.length > 1 ? "Most confident first. A person approves one of them." : "The agents found one sensible fix for this cause."}
        </p>
      </div>
      <ol className="space-y-3">
        {fixes.map((f, i) => (
          <FixRow key={f.id} fix={f} rank={i + 1} incident={incident} approved={approved === f.id} startOpen={approved ? approved === f.id : i === 0} evidence={evidence} />
        ))}
      </ol>
    </section>
  );
}
