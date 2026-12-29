import React from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, FlaskConical, Lock, RotateCcw, Scale, ShieldAlert, Wrench, Waypoints } from "lucide-react";
import type { IncidentRecord, Level3, ResolutionPlan } from "../types";
import { DiffViewer } from "../components/DiffViewer";
import { EvidencePill } from "../components/EvidenceBadge";
import { Disclosure } from "../components/Disclosure";
import { FixCommits, type RecheckFix, type SyncCommits } from "../components/FixCommits";
import { FixPrompt } from "../components/FixPrompt";
import { IncidentRows } from "../components/IncidentRows";
import { PageHeader } from "../components/PageHeader";
import { FixOutcome, OUTCOME_LABEL, type RecordOutcome } from "../components/FixOutcome";

export const ACTION_LABEL: Record<ResolutionPlan["recommendation"]["action"], string> = {
  APPROVE: "Approve",
  APPROVE_WITH_CONDITIONS: "Approve with conditions",
  INVESTIGATE_FURTHER: "Investigate further",
  DO_NOT_APPLY: "Do not apply",
};

const VERDICT_LABEL: Record<ResolutionPlan["review"]["verdict"], string> = {
  SUPPORTED: "Supported",
  SUPPORTED_WITH_CONDITIONS: "Supported with conditions",
  NOT_RECOMMENDED: "Not recommended",
  NOT_REVIEWED: "Not reviewed",
};

const COUNTERFACTUAL_LABEL: Record<string, string> = {
  PLAUSIBLE: "Plausible",
  WEAK: "Weak",
  UNSUPPORTED: "Unsupported",
  NOT_ASSESSED: "Not assessed",
};

function Section({ n, title, icon, children }: { n: number; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl p-6 panel-surface">
      <h2 className="flex items-center gap-2.5 text-base font-bold text-ink">
        <span className="font-mono text-xs text-mute-2">{String(n).padStart(2, "0")}</span>
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function List({ items, ordered = false, empty = "None recorded." }: { items: string[]; ordered?: boolean; empty?: string }) {
  if (!items.length) return <p className="text-[13px] text-mute-2">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((t, i) => (
        <li key={i} className="text-[13px] leading-relaxed text-ink-2">
          {ordered ? `${i + 1}. ` : "• "}
          {t}
        </li>
      ))}
    </ul>
  );
}

function Sub({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="font-mono text-xs font-semibold uppercase text-mute-2">{label}</div>
      {children}
    </div>
  );
}

function LevelChip({ level }: { level: Level3 }) {
  const strong = level === "HIGH";
  return (
    <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${strong ? "border-ink bg-ink text-canvas" : "border-line-strong text-ink-2"}`}>
      {level}
    </span>
  );
}

const rowSummary = (i: IncidentRecord) => i.resolution?.proposed_change.title ?? "";
const rowFacts = (i: IncidentRecord) => {
  const rec = i.resolution?.recommendation;
  const last = i.outcomes?.at(-1);
  const commits = i.fix_commits?.length ?? 0;
  return [
    rec ? `${ACTION_LABEL[rec.action]} (${rec.confidence_pct}%)` : "",
    commits ? `${commits} fix commit${commits > 1 ? "s" : ""}` : "",
    last ? OUTCOME_LABEL[last.result] : "",
  ].filter(Boolean);
};

export function Resolution({
  incident,
  incidents,
  onSelect,
  onOpenApproval,
  onOpenReport,
  onRecordOutcome,
  onSyncCommits,
  onRecheck,
  onBack,
}: {
  incident: IncidentRecord | null;
  incidents: IncidentRecord[];
  onSelect: (id: string) => void;
  onOpenApproval: (id: string) => void;
  onOpenReport: (id: string) => void;
  onRecordOutcome: RecordOutcome;
  onSyncCommits: SyncCommits;
  onRecheck: RecheckFix;
  onBack: () => void;
}) {
  if (!incident || !incident.resolution) {
    return (
      <div className="space-y-6">
        <PageHeader page="resolution" section="Resolve" title="Resolutions" description="Proposed fixes, one per investigation. Nothing here is applied by NIRNAY." />
        <IncidentRows
          incidents={incidents}
          onOpen={onSelect}
          openLabel="Open resolution"
          summary={rowSummary}
          facts={rowFacts}
          empty="Run an investigation on a real incident and its fix proposal will appear here. False alarms and failed runs do not get one."
        />
      </div>
    );
  }

  const plan = incident.resolution;
  const rec = plan.recommendation;
  const ev = Object.fromEntries(incident.evidence_ledger.map((e) => [e.evidence_id, e]));
  const change = plan.proposed_change;
  const review = plan.review;
  const cf = review.counterfactual;
  const weight: Record<Level3, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };
  const topRisk = [...plan.risks].sort((a, b) => weight[b.severity] - weight[a.severity] || weight[b.likelihood] - weight[a.likelihood])[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-ink hover:bg-hover">
          <ArrowLeft className="h-4 w-4" /> All resolutions
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={() => onOpenReport(incident.incident_id)} className="cursor-pointer rounded-lg border border-line-strong bg-inset px-3.5 py-2 text-xs font-medium text-ink hover:bg-hover">
            Investigation report
          </button>
          <button type="button" onClick={() => onOpenApproval(incident.incident_id)} className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-canvas hover:bg-ink-hover">
            Go to approval <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* At a glance */}
      <div className="space-y-5 rounded-xl p-6 panel-surface">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-80">
            <div className="font-mono text-xs font-semibold text-accent-soft">{incident.incident_id}</div>
            <h1 className="mt-1 text-xl font-bold leading-snug tracking-tight text-ink">{incident.title}</h1>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-ink">{ACTION_LABEL[rec.action]}</div>
            <div className="text-[13px] text-mute-2">{rec.confidence_pct}% confidence in this change</div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm leading-relaxed sm:grid-cols-[7rem_1fr]">
          {incident.rca && (
            <>
              <dt className="text-mute-2">Cause</dt>
              <dd className="text-ink-2">{incident.rca.summary_one_liner || incident.rca.root_cause_description}</dd>
            </>
          )}
          <dt className="text-mute-2">Fix</dt>
          <dd className="font-semibold text-ink">{change.title}</dd>
          {change.target_resource && (
            <>
              <dt className="text-mute-2">Where</dt>
              <dd className="break-words font-mono text-[13px] text-ink-2">{[change.target_system, change.target_resource].filter(Boolean).join(" / ")}</dd>
            </>
          )}
          {topRisk && (
            <>
              <dt className="text-mute-2">Main risk</dt>
              <dd className="text-ink-2">{topRisk.risk} <LevelChip level={topRisk.severity} /></dd>
            </>
          )}
        </dl>

        {rec.conditions.length > 0 && (
          <div className="rounded-xl border border-line bg-inset p-4">
            <div className="mb-2 text-[13px] font-semibold text-ink">Before anyone applies this</div>
            <List items={rec.conditions} ordered />
          </div>
        )}

        <p className="flex items-center gap-2 text-[13px] text-mute-2">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          {incident.outcomes?.length ? "The fix outcome is recorded below. NIRNAY changed nothing." : "Advice only. NIRNAY has not changed any system."}
        </p>
      </div>

      <div className="space-y-4 rounded-xl p-6 panel-surface">
        <FixPrompt key={`prompt-${incident.incident_id}`} incidentId={incident.incident_id} version={`${plan.generated_at}|${incident.status}`} />
        <FixCommits key={`commits-${incident.incident_id}`} incident={incident} onSync={onSyncCommits} onRecheck={onRecheck} />
        <FixOutcome key={incident.incident_id} incident={incident} onRecord={onRecordOutcome} />
      </div>

      <Disclosure
        key={`detail-${incident.incident_id}`}
        title="In-depth analysis"
        hint={`Full change, ${plan.impacted_components.length} impacted components, ${plan.risks.length} risks, validation, rollback and the independent review`}
      >
      {/* 1 Proposed change */}
      <Section n={1} title="Proposed change" icon={<Wrench className="h-4.5 w-4.5 text-mute" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">{change.title}</h3>
          <span className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1 font-mono text-xs font-semibold uppercase text-mute-2">{change.fix_type.replaceAll("_", " ")}</span>
        </div>
        <p className="text-sm leading-relaxed text-ink-2">{change.description}</p>
        {change.evidence_ids.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold text-mute-2">Cited evidence:</span>
            {change.evidence_ids.map((id) => <EvidencePill key={id} evidenceId={id} evidenceMap={ev} />)}
          </div>
        )}
        {change.proposed_diff && change.proposed_diff.trim() !== "N/A" && <DiffViewer diff={change.proposed_diff} title={`Proposed change · ${change.target_resource || change.title}`} />}
        <Sub label="Why this recommendation">
          <p className="text-sm leading-relaxed text-ink-2">{rec.summary}</p>
          <List items={rec.rationale} />
        </Sub>
      </Section>

      {/* 2 Impact */}
      <Section n={2} title="Impact assessment" icon={<Waypoints className="h-4.5 w-4.5 text-mute" />}>
        {plan.impact_summary && <p className="text-sm leading-relaxed text-ink-2">{plan.impact_summary}</p>}
        {plan.impacted_components.length === 0 ? (
          <p className="text-[13px] text-mute-2">No dependent components identified.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-ink text-canvas">
                <tr><th className="px-3 py-2 font-semibold">Component</th><th className="px-3 py-2 font-semibold">Relation</th><th className="px-3 py-2 font-semibold">Effect</th><th className="px-3 py-2 font-semibold">Source</th></tr>
              </thead>
              <tbody>
                {plan.impacted_components.map((c) => (
                  <tr key={c.component} className="border-t border-line align-top">
                    <td className="px-3 py-2 font-mono font-semibold text-ink">{c.component}</td>
                    <td className="px-3 py-2 text-ink-2">{c.relationship.replaceAll("_", " ")}</td>
                    <td className="px-3 py-2 text-ink-2">{c.effect || "—"}</td>
                    <td className="px-3 py-2 text-mute-2">{c.source === "dependency_graph" ? "Dependency graph" : "Analysis (not in graph)"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* 3 Risk */}
      <Section n={3} title="Risk assessment" icon={<ShieldAlert className="h-4.5 w-4.5 text-mute" />}>
        {plan.risks.length === 0 ? (
          <p className="text-[13px] text-mute-2">No risks recorded.</p>
        ) : (
          <div className="space-y-3">
            {plan.risks.map((r, i) => (
              <div key={i} className="space-y-2 rounded-xl p-4 panel-inset">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-ink">{r.risk}</span>
                  <span className="ml-auto flex items-center gap-1.5 font-mono text-[11px] text-mute-2">likelihood <LevelChip level={r.likelihood} /> severity <LevelChip level={r.severity} /></span>
                </div>
                {r.mitigation && <p className="text-[13px] text-ink-2"><span className="text-mute-2">Mitigation: </span>{r.mitigation}</p>}
                {r.evidence_ids.length > 0 && <div className="flex flex-wrap gap-2">{r.evidence_ids.map((id) => <EvidencePill key={id} evidenceId={id} evidenceMap={ev} />)}</div>}
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* 4 Validation */}
      <Section n={4} title="Validation strategy" icon={<FlaskConical className="h-4.5 w-4.5 text-mute" />}>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Sub label="Pre-checks (read-only)"><List items={plan.validation.pre_checks} ordered /></Sub>
          <Sub label="Staging tests"><List items={plan.validation.staging_tests} ordered /></Sub>
          <Sub label="Expected results"><List items={plan.validation.expected_results} /></Sub>
          <Sub label="Success criteria"><List items={plan.validation.success_criteria} /></Sub>
        </div>
      </Section>

      {/* 5 Rollback */}
      <Section n={5} title="Rollback strategy" icon={<RotateCcw className="h-4.5 w-4.5 text-mute" />}>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Sub label="Rollback steps"><List items={plan.rollback.steps} ordered /></Sub>
          <Sub label="Prerequisites"><List items={plan.rollback.prerequisites} /></Sub>
          <Sub label="Roll back if"><List items={plan.rollback.trigger_conditions} /></Sub>
          <Sub label="Verify after rollback"><List items={plan.rollback.verification} /></Sub>
        </div>
      </Section>

      {/* 6 Independent review */}
      <Section n={6} title="Independent review" icon={<Scale className="h-4.5 w-4.5 text-mute" />}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg border border-line-strong bg-inset px-3 py-1.5 font-mono text-xs font-bold text-ink">{VERDICT_LABEL[review.verdict]}</span>
          <span className="text-xs text-mute-2">A separate reviewer agent challenges the fix and did not write it.</span>
        </div>
        {review.reasoning && <p className="text-sm leading-relaxed text-ink-2">{review.reasoning}</p>}
        {review.objections.length > 0 && (
          <div className="space-y-2.5">
            <div className="font-mono text-xs font-semibold uppercase text-mute-2">Objections</div>
            {review.objections.map((o, i) => (
              <div key={i} className="space-y-1.5 rounded-xl p-4 panel-inset">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex items-start gap-2 text-[13px] text-ink"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mute" />{o.concern}</span>
                  <LevelChip level={o.severity} />
                </div>
                {o.condition && <p className="text-[13px] text-ink-2"><span className="text-mute-2">Resolved if: </span>{o.condition}</p>}
              </div>
            ))}
          </div>
        )}
        {cf && cf.assessment !== "NOT_ASSESSED" && (
          <div className="space-y-2 rounded-xl border border-line bg-inset p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase text-ink-2">Counterfactual check: could this have caused the incident?</span>
              <span className="font-mono text-xs font-bold text-ink">{COUNTERFACTUAL_LABEL[cf.assessment]}</span>
            </div>
            <p className="text-[13px] text-ink-2">{cf.suspected_cause}</p>
            <List items={cf.notes} />
          </div>
        )}
      </Section>

      {/* Decision memory */}
      {plan.past_decisions.length > 0 && (
        <div className="space-y-3 rounded-xl p-6 panel-surface">
          <h2 className="flex items-center gap-2.5 text-base font-bold text-ink"><CheckCircle2 className="h-4.5 w-4.5 text-mute" />What engineers decided before</h2>
          <p className="text-xs text-mute-2">Earlier human decisions on similar incidents. Context only; it is not evidence about this incident.</p>
          {plan.past_decisions.map((d) => (
            <div key={d.incident_id} className="space-y-1 rounded-xl p-4 text-[13px] panel-inset">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => onOpenReport(d.incident_id)} className="cursor-pointer font-mono font-bold text-accent-soft hover:underline">{d.incident_id}</button>
                <span className="font-mono text-xs font-bold text-ink">{d.decision.replaceAll("_", " ")}</span>
                <span className="text-mute-2">by {d.reviewer}</span>
              </div>
              <div className="text-ink-2">{d.title}</div>
              {d.notes && <div className="text-mute-2">“{d.notes}”</div>}
              {d.outcome && (
                <div className="text-ink-2">
                  Outcome: <strong>{OUTCOME_LABEL[d.outcome]}</strong>
                  {d.outcome_notes && ` · ${d.outcome_notes}`}
                </div>
              )}
              <div className="text-xs text-mute-2">Matched on {d.match}</div>
            </div>
          ))}
        </div>
      )}
      </Disclosure>
    </div>
  );
}
