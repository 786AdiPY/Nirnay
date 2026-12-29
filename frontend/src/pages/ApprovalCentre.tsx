import React, { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  Lock,
  RefreshCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ApprovalDecisionType, IncidentRecord } from "../types";
import { triggerDownload } from "../api";
import { EvidencePill, SeverityBadge, StatusBadge } from "../components/EvidenceBadge";
import { Disclosure } from "../components/Disclosure";
import { FixCommits, type RecheckFix, type SyncCommits } from "../components/FixCommits";
import { IncidentRows } from "../components/IncidentRows";
import { PageHeader } from "../components/PageHeader";
import { approvedFixId, rankedFixes } from "../components/FixList";
import { FixOutcome, OUTCOME_LABEL, type RecordOutcome } from "../components/FixOutcome";
import { ACTION_LABEL } from "./Resolution";

const DECISION_LABEL: Record<ApprovalDecisionType, string> = {
  APPROVE: "Approved",
  REJECT: "Rejected",
  REQUEST_MORE_INVESTIGATION: "Asked for more investigation",
};

const CHOICES = [
  { decision: "APPROVE", label: "Approve", effect: "Unlocks the prompt for this fix. An engineer applies it; NIRNAY never does.", icon: CheckCircle2, primary: true },
  { decision: "REQUEST_MORE_INVESTIGATION", label: "Request further investigation", effect: "The agents run again using your notes, then stop here for a new decision.", icon: RefreshCcw, primary: false },
  { decision: "REJECT", label: "Reject", effect: "Closes this proposal. Reviewers of similar incidents will see your reason.", icon: XCircle, primary: false },
] as const;

const rowSummary = (i: IncidentRecord) => String(i.approval_package?.one_screen_summary.what_to_change ?? "");
const rowFacts = (i: IncidentRecord) => {
  const last = i.decisions.at(-1);
  const result = i.outcomes?.at(-1);
  const commits = i.fix_commits?.length ?? 0;
  return [
    last ? `${DECISION_LABEL[last.decision]} by ${last.reviewer}` : "No decision yet",
    commits ? `${commits} fix commit${commits > 1 ? "s" : ""}` : "",
    result ? OUTCOME_LABEL[result.result] : "",
  ].filter(Boolean);
};

export function ApprovalCentre({
  incident,
  incidents,
  onSelect,
  onOpenResolution,
  onDecision,
  onRecordOutcome,
  onSyncCommits,
  onRecheck,
  onBack,
}: {
  incident: IncidentRecord | null;
  incidents: IncidentRecord[];
  onSelect: (id: string) => void;
  onOpenResolution: (id: string) => void;
  onDecision: (id: string, decision: ApprovalDecisionType, reviewer: string, notes: string, fixId?: string) => Promise<void>;
  onRecordOutcome: RecordOutcome;
  onSyncCommits: SyncCommits;
  onRecheck: RecheckFix;
  onBack: () => void;
}) {
  const [reviewer, setReviewer] = useState("oncall-sre@nirnay.ops");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<{ incident: string; fix: string }>({ incident: "", fix: "" });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!incident || !incident.approval_package) {
    return (
      <div className="space-y-6">
        <PageHeader page="approval" section="Resolve" title="Approvals" description="Every fix proposal waits here for a person to decide. Open one to review it." />
        <IncidentRows
          incidents={incidents}
          onOpen={onSelect}
          openLabel="Review"
          summary={rowSummary}
          facts={rowFacts}
          empty="An approval package appears when an investigation finishes and stops at the human gate."
        />
      </div>
    );
  }

  const pkg = incident.approval_package;
  const s = pkg.one_screen_summary;
  const plan = pkg.resolution ?? incident.resolution ?? null;
  const rec = plan?.recommendation ?? null;
  const latest = incident.decisions[incident.decisions.length - 1];
  const waiting = !latest || (incident.status !== "APPROVED" && incident.status !== "REJECTED");
  const evidenceMap = Object.fromEntries(incident.evidence_ledger.map((e) => [e.evidence_id, e]));

  const fixes = plan ? rankedFixes(plan) : [];
  const fixId = (picked.incident === incident.incident_id && fixes.some((f) => f.id === picked.fix) && picked.fix) || approvedFixId(incident) || "recommended";

  const handleDecision = async (decision: ApprovalDecisionType) => {
    setSubmitting(true);
    setFeedback(decision === "REQUEST_MORE_INVESTIGATION" ? "Investigating again with your notes. This usually takes under a minute." : null);
    try {
      await onDecision(incident.incident_id, decision, reviewer, notes, fixId);
      setFeedback(
        decision === "APPROVE"
          ? "Approved. The prompt for your IDE's agent is now unlocked on the Resolution page. NIRNAY applied nothing."
          : decision === "REJECT"
          ? "Rejection recorded in audit log. Proposed fix was NOT applied."
          : "The investigation was run again. Review the updated diagnosis above, then decide."
      );
      setNotes("");
    } catch (e) {
      setFeedback(`Not recorded: ${e instanceof Error ? e.message : "the server did not accept the decision"}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-ink hover:bg-hover">
          <ArrowLeft className="h-4 w-4" /> All approvals
        </button>
        {plan && (
          <button type="button" onClick={() => onOpenResolution(incident.incident_id)} className="cursor-pointer rounded-lg border border-line-strong bg-inset px-3.5 py-2 text-xs font-medium text-ink hover:bg-hover">
            Open full resolution design
          </button>
        )}
      </div>

      {/* Header + Export Controls */}
      <div className="p-6 rounded-xl panel-surface flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-accent-soft">{incident.incident_id}</span>
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-inset border border-line text-mute font-mono text-xs font-medium">
              <Lock className="w-3 h-3" />
              AUTO-EXECUTION DISABLED
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ink text-canvas font-mono text-xs font-bold">
              {incident.outcomes?.length ? "NOT APPLIED BY NIRNAY" : "NOT APPLIED"}
            </span>
          </div>
          <h1 className="text-xl font-bold text-ink tracking-tight">{incident.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {waiting && (
            <a href="#gate" onClick={(e) => { e.preventDefault(); document.getElementById("gate")?.scrollIntoView({ behavior: "smooth" }); }} className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-canvas">
              Your decision is needed
            </a>
          )}
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `/api/incidents/${encodeURIComponent(incident.incident_id)}/approval-package?format=json`,
                `${incident.incident_id}-approval-package.json`
              )
            }
            className="px-3.5 py-2 rounded-lg bg-inset hover:bg-hover border border-line-strong text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `/api/incidents/${encodeURIComponent(incident.incident_id)}/approval-package?format=markdown`,
                `${incident.incident_id}-approval-package.md`
              )
            }
            className="px-3.5 py-2 rounded-lg bg-inset hover:bg-hover border border-line-strong text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-mute" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `/api/incidents/${encodeURIComponent(incident.incident_id)}/reasoning-trace`,
                `${incident.incident_id}-reasoning-trace.json`
              )
            }
            className="px-3.5 py-2 rounded-lg bg-inset hover:bg-hover border border-line-strong text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-accent-soft" />
            Reasoning Trace
          </button>
        </div>
      </div>

      <div className="p-6 rounded-xl panel-surface space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
          <h2 className="text-base font-bold text-ink">
            One-Screen Pre-Flight Decision Summary
          </h2>
          <span className="font-mono text-xs font-semibold text-accent-soft">
            Confidence: {Math.round(Number(s.confidence ?? 0) * 100)}% ({String(s.uncertainty_level)})
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
          <div className="p-4 rounded-xl panel-inset space-y-2">
            <div className="font-mono text-xs font-bold uppercase text-mute-2">What Broke (Symptom)</div>
            <p className="text-ink leading-relaxed">{String(s.what_broke)}</p>
            <div className="text-xs text-mute-2 font-mono pt-1">
              First affected: {String(s.first_affected_component)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-inset border border-line space-y-2">
            <div className="font-mono text-xs font-bold uppercase text-mute">Why It Broke (Root Cause)</div>
            <p className="text-ink leading-relaxed">{String(s.why_it_broke)}</p>
          </div>
          <div className="md:col-span-2 p-4 rounded-xl bg-inset border border-line space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase text-ink-2">
                Recommended Change (NOT APPLIED)
              </span>
              <span className="font-mono text-xs font-semibold text-mute">change_applied = false</span>
            </div>
            <p className="text-sm text-ink leading-relaxed font-semibold">{String(s.what_to_change)}</p>
          </div>
        </div>

        {rec && plan && (
          <div className="p-4 rounded-xl bg-inset border border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold uppercase text-ink-2">Agent recommendation</span>
              <span className="font-mono text-xs font-bold text-ink">
                {ACTION_LABEL[rec.action]} · {rec.confidence_pct}% · independent review: {plan.review.verdict.replaceAll("_", " ").toLowerCase()}
              </span>
            </div>
            <p className="text-[13px] text-ink-2 leading-relaxed">{rec.summary}</p>
            {rec.conditions.length > 0 && (
              <ul className="space-y-1 text-[13px] text-ink-2">
                {rec.conditions.map((c, i) => <li key={i}>{i + 1}. {c}</li>)}
              </ul>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl panel-inset text-ink flex items-center justify-between"><span>Impacted</span><strong>{plan.impacted_components.length}</strong></div>
              <div className="p-3 rounded-xl panel-inset text-ink flex items-center justify-between"><span>Risks</span><strong>{plan.risks.length}</strong></div>
              <div className="p-3 rounded-xl panel-inset text-ink flex items-center justify-between"><span>Objections</span><strong>{plan.review.objections.length}</strong></div>
              <div className="p-3 rounded-xl panel-inset text-ink flex items-center justify-between"><span>Rollback steps</span><strong>{plan.rollback.steps.length}</strong></div>
            </div>
          </div>
        )}
      </div>

      <Disclosure
        key={incident.incident_id}
        title="Safety checks and evidence"
        hint={`Guardrail results and ${pkg.evidence_citations.length} cited pieces of evidence`}
      >
        <div className="space-y-5 rounded-xl p-6 panel-surface">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs font-mono">
          <div className="p-3.5 rounded-xl bg-inset border border-line text-ink-2 flex items-center justify-between">
            <span>Read-Only</span>
            <strong>{pkg.guardrails.read_only_enforced ? "PASS" : "OFF"}</strong>
          </div>
          <div className="p-3.5 rounded-xl panel-inset text-ink flex items-center justify-between">
            <span>Secrets Masked</span>
            <strong className="text-mute">{pkg.guardrails.secrets_redacted_count}</strong>
          </div>
          <div className="p-3.5 rounded-xl panel-inset text-ink flex items-center justify-between">
            <span>Injections Blocked</span>
            <strong className="text-mute">{pkg.guardrails.prompt_injections_detected}</strong>
          </div>
          <div className="p-3.5 rounded-xl panel-inset text-ink flex items-center justify-between">
            <span>Seed / Loops</span>
            <strong className="text-accent-soft">
              {pkg.reproducibility.seed} / L{pkg.reproducibility.investigation_loops}
            </strong>
          </div>
        </div>

            <div className="space-y-2.5">
              {pkg.evidence_citations.map((ev) => (
                <div key={ev.evidence_id} className="p-3.5 rounded-xl panel-inset text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <EvidencePill evidenceId={ev.evidence_id} evidenceMap={evidenceMap} />
                      <span className="font-semibold text-ink">{ev.title}</span>
                    </div>
                    <span className="font-mono text-mute-3">{ev.source_ref}</span>
                  </div>
                  <p className="font-mono text-ink-2 leading-relaxed">{ev.content}</p>
                </div>
              ))}
            </div>
        </div>
      </Disclosure>

      {/* Human approval gate: the last step of the report. The workflow stops here until a person decides. */}
      <section id="gate" aria-labelledby="gate-title" className={`scroll-mt-24 space-y-5 rounded-xl border-2 p-6 ${waiting ? "border-accent bg-accent/5" : "border-line-strong bg-surface"}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-accent-soft" />
            <div>
              <h2 id="gate-title" className="text-xl font-bold tracking-tight text-ink">Human approval gate</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">
                {waiting
                  ? "The agents have stopped here. Nothing moves forward until a person decides."
                  : "A person has decided. You can still change the decision below; every one is kept on record."}
              </p>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${waiting ? "bg-accent text-canvas" : "border border-line-strong text-ink"}`}>
            {waiting ? "Waiting for your decision" : DECISION_LABEL[latest.decision]}
          </span>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-inset border border-line text-[13px] text-ink-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-mute shrink-0" />
            {feedback}
          </div>
        )}

        {rec && (rec.action === "DO_NOT_APPLY" || rec.action === "INVESTIGATE_FURTHER") && (
          <div className="p-3.5 rounded-xl bg-inset border border-line text-[13px] text-ink-2">
            The agents recommend <strong>{ACTION_LABEL[rec.action].toLowerCase()}</strong>. You can still decide otherwise; your decision and notes are recorded either way.
          </div>
        )}

        {fixes.length > 1 && (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-[13px] font-medium text-mute">Which fix are you approving?</legend>
            {fixes.map((f) => (
              <label key={f.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-[13px] ${fixId === f.id ? "border-accent bg-accent/5" : "border-line-strong bg-inset"}`}>
                <input type="radio" name="fix" checked={fixId === f.id} onChange={() => setPicked({ incident: incident.incident_id, fix: f.id })} className="accent-accent" />
                <span className="flex-1 text-ink">{f.change.title}</span>
                <span className="text-mute-2">{f.recommended ? "Recommended" : "Alternative"} · {f.confidence}%</span>
              </label>
            ))}
            {fixId !== "recommended" && <p className="text-[13px] text-mute-2">This alternative has no test or rollback plan of its own. The conditions above are for the recommended fix.</p>}
          </fieldset>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
          <div>
            <label className="block text-mute font-medium mb-1.5">Your name</label>
            <input
              value={reviewer}
              onChange={(e) => setReviewer(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-inset border border-line-strong text-ink font-mono focus:outline-none focus:border-accent"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-mute font-medium mb-1.5">Reason or guidance (recorded with your decision)</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Tested on staging. Or: check yesterday's deploy first."
              className="w-full px-3.5 py-2 rounded-lg bg-inset border border-line-strong text-ink placeholder:text-mute-3 focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {CHOICES.map(({ decision, label, effect, icon: Icon, primary }) => (
            <button
              key={decision}
              type="button"
              disabled={submitting}
              onClick={() => handleDecision(decision)}
              className={`cursor-pointer space-y-1.5 rounded-xl border p-4 text-left transition-colors disabled:cursor-default disabled:opacity-50 ${
                primary ? "border-ink bg-ink text-canvas hover:bg-ink-hover" : "border-line-strong bg-surface text-ink hover:bg-hover"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Icon className={`h-4 w-4 ${decision === "REJECT" ? "text-rose-400" : ""}`} /> {label}
              </span>
              <span className={`block text-[13px] leading-snug ${primary ? "opacity-75" : "text-mute-2"}`}>{effect}</span>
            </button>
          ))}
        </div>

        {incident.decisions.length > 0 && (
          <div className="pt-4 border-t border-line space-y-2.5">
            <h3 className="text-[13px] font-semibold text-ink">Decisions on record</h3>
            {incident.decisions.map((d) => (
              <div
                key={d.decision_id}
                className="p-3 rounded-xl panel-inset text-[13px] flex flex-wrap justify-between gap-2"
              >
                <div>
                  <strong className="mr-2 text-ink">{DECISION_LABEL[d.decision]}</strong>
                  <span className="text-ink">by {d.reviewer}</span>
                  {d.decision === "APPROVE" && d.fix_id && d.fix_id !== "recommended" && <span className="text-mute"> · {fixes.find((f) => f.id === d.fix_id)?.change.title ?? "an alternative fix"}</span>}
                  {d.notes && <span className="text-mute"> — "{d.notes}"</span>}
                  {d.agent_response && (
                    <p className="mt-2 text-ink-2 leading-relaxed">
                      <strong className="text-ink">Re-run answer:</strong> {d.agent_response}{" "}
                      {d.response_evidence_ids?.map((id) => (
                        <EvidencePill key={id} evidenceId={id} evidenceMap={evidenceMap} />
                      ))}
                    </p>
                  )}
                </div>
                <time className="text-xs text-mute-2">{new Date(d.timestamp).toLocaleString()}</time>
              </div>
            ))}
          </div>
        )}
      </section>

      {incident.status === "APPROVED" && (
        <div className="space-y-4 rounded-xl p-6 panel-surface">
          <h2 className="text-base font-bold text-ink">After the approval</h2>
          <FixCommits key={`commits-${incident.incident_id}`} incident={incident} onSync={onSyncCommits} onRecheck={onRecheck} />
          <FixOutcome key={incident.incident_id} incident={incident} onRecord={onRecordOutcome} />
        </div>
      )}
    </div>
  );
}
