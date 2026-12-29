import React, { useState } from "react";
import type { IncidentRecord, OutcomeResult } from "../types";

export const OUTCOME_LABEL: Record<OutcomeResult, string> = {
  RESOLVED: "Resolved the incident",
  PARTIALLY_RESOLVED: "Partly resolved it",
  NOT_RESOLVED: "Did not resolve it",
  ROLLED_BACK: "Rolled back",
};

export type RecordOutcome = (id: string, result: OutcomeResult, reportedBy: string, notes: string) => Promise<void>;

/** Sits under the proposed fix: did it work once an engineer applied it? Later investigations read the answer. */
export function FixOutcome({ incident, onRecord }: { incident: IncidentRecord; onRecord: RecordOutcome }) {
  const [result, setResult] = useState<OutcomeResult>("RESOLVED");
  const [by, setBy] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const outcomes = incident.outcomes ?? [];
  const approved = incident.status === "APPROVED";

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onRecord(incident.incident_id, result, by, notes);
      setNotes("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The outcome could not be saved.");
    } finally {
      setSaving(false);
    }
  };
  const field = "rounded-lg border border-line-strong bg-inset px-3 py-2 text-[13px] text-ink placeholder:text-mute-3 focus:border-accent focus:outline-none";

  return (
    <div className="space-y-3 rounded-xl p-4 panel-inset">
      <h3 className="text-[13px] font-semibold text-ink">Fix outcome</h3>
      {outcomes.map((o) => (
        <div key={o.outcome_id} className="flex flex-wrap justify-between gap-2 text-[13px] text-ink-2">
          <span>
            <strong className="text-ink">{OUTCOME_LABEL[o.result]}</strong> · {o.reported_by}
            {o.automatic && <span className="ml-1.5 rounded-md border border-line px-1.5 py-0.5 text-xs text-mute-2">automatic</span>}
            {o.notes && <span className="text-mute-2"> · {o.notes}</span>}
          </span>
          <time className="text-xs text-mute-2">{new Date(o.timestamp).toLocaleString()}</time>
        </div>
      ))}
      {approved ? (
        <>
          <p className="text-[13px] text-mute-2">
            {outcomes.length ? "Something changed, or the automatic result is wrong? Your report replaces it." : "Filled in automatically after CI when the result is clear. You can also record it yourself."}
          </p>
          <details>
            <summary className="cursor-pointer text-[13px] font-medium text-accent-soft">{outcomes.length ? "Correct the outcome" : "Record it yourself"}</summary>
          <div className="mt-3 flex flex-wrap gap-2">
            <select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value as OutcomeResult)} className={field}>
              {(Object.keys(OUTCOME_LABEL) as OutcomeResult[]).map((r) => (
                <option key={r} value={r}>{OUTCOME_LABEL[r]}</option>
              ))}
            </select>
            <input aria-label="Reported by" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Your name" className={field} />
            <input aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What you saw after applying it" className={`${field} min-w-[14rem] flex-1`} />
            <button type="button" disabled={saving || !by.trim()} onClick={save} className="cursor-pointer rounded-lg bg-ink px-3.5 py-2 text-[13px] font-semibold text-canvas hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Saving…" : "Save outcome"}
            </button>
          </div>
          {error && <p role="alert" className="text-[13px] text-rose-400">{error}</p>}
          </details>
        </>
      ) : (
        outcomes.length === 0 && <p className="text-[13px] text-mute-2">Available once a person approves this fix.</p>
      )}
    </div>
  );
}
