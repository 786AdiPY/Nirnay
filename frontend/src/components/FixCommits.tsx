import React, { useState } from "react";
import { GitCommitHorizontal, RefreshCcw } from "lucide-react";
import type { FixCommitSync, FixRecheck, IncidentRecord } from "../types";

export type SyncCommits = () => Promise<FixCommitSync>;
export type RecheckFix = (id: string) => Promise<void>;

const VERDICT: Record<FixRecheck["verdict"], string> = {
  "": "",
  RESOLVED: "Resolved",
  PARTIALLY_RESOLVED: "Cause fixed, cleanup left",
  NOT_RESOLVED: "Not resolved",
  ROLLED_BACK: "Rolled back",
  NEEDS_REVIEW: "Needs a person",
};
const CI: Record<FixRecheck["ci"], string> = { PENDING: "Running", PASSED: "Passed", FAILED: "Failed", NONE: "No results" };
const CAUSE: Record<FixRecheck["cause_addressed"], string> = { YES: "Yes", PARTLY: "Partly", NO: "No", UNKNOWN: "Not judged" };
const RISK: Record<FixRecheck["regression_risk"], string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", UNKNOWN: "Not judged" };

/** The check NIRNAY runs on the latest fix commit once CI has finished. */
function Recheck({ state, busy, onRun }: { state: FixRecheck; busy: boolean; onRun: () => void }) {
  const done = state.stage === "DONE";
  const facts: Array<[string, string]> = [
    ["CI", CI[state.ci]],
    ["Same issue again", done && state.ci !== "FAILED" ? (state.repeats.length ? "Yes" : "No new alert") : "Not checked"],
    ["Cause removed", CAUSE[state.cause_addressed]],
    ["Regression risk", RISK[state.regression_risk]],
  ];
  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-ink">Re-check after CI{done && `: ${VERDICT[state.verdict]}`}</h4>
        {state.stage !== "WAITING_FOR_CI" && (
          <button type="button" onClick={onRun} disabled={busy} className="cursor-pointer rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover disabled:opacity-50">
            {busy ? "Checking…" : done ? "Check again" : "Check now"}
          </button>
        )}
      </div>
      {state.stage === "WAITING_FOR_CI" && <p className="text-[13px] text-mute-2">Waiting for the CI/CD run on this commit to finish.</p>}
      {state.stage === "SETTLING" && (
        <p className="text-[13px] text-mute-2">
          {state.ci === "PASSED" ? "CI passed. " : ""}Letting the pipeline settle{state.due_at && `, then checking at ${new Date(state.due_at).toLocaleTimeString()}`}.
        </p>
      )}
      {done && (
        <>
          <p className="text-[13px] text-ink-2">{state.reason}</p>
          {state.verdict !== "ROLLED_BACK" && (
            <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-mute-2">{k}</dt>
                  <dd className="font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {state.summary && <p className="text-[13px] text-ink-2">{state.summary}</p>}
          {[...state.repeats, ...state.regressions].length > 0 && (
            <ul className="space-y-1 text-[13px] text-ink-2">{[...state.repeats, ...state.regressions].map((r) => <li key={r}>• {r}</li>)}</ul>
          )}
          {state.follow_up.length > 0 && <p className="text-[13px] text-mute-2">Still to do: {state.follow_up.join(" ")}</p>}
        </>
      )}
    </div>
  );
}

/** Commits in the pipeline repository whose message names this incident. */
export function FixCommits({ incident, onSync, onRecheck }: { incident: IncidentRecord; onSync: SyncCommits; onRecheck: RecheckFix }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const commits = incident.fix_commits ?? [];

  const latest = commits.at(-1);

  const recheck = async () => {
    setBusy(true);
    setMessage("");
    try {
      await onRecheck(incident.incident_id);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The re-check could not run.");
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    setMessage("");
    try {
      const r = await onSync();
      const found = r.linked.filter((l) => l.incident_id === incident.incident_id).length;
      setMessage(
        !r.configured
          ? "No pipeline repository is connected. Add one on the Connectors page."
          : found
          ? `${found} new commit${found > 1 ? "s" : ""} linked.`
          : `No new commit in ${r.repository} names this incident.`
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The repository could not be checked.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl p-4 panel-inset">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink">Fix commits</h3>
        <button type="button" onClick={check} disabled={busy} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover disabled:opacity-50">
          <RefreshCcw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> {busy ? "Checking…" : "Check for commits"}
        </button>
      </div>
      {commits.length === 0 ? (
        <p className="text-[13px] text-mute-2">None yet. A commit appears here when its message includes {incident.incident_id}.</p>
      ) : (
        <ul className="space-y-2">
          {commits.map((c) => (
            <li key={c.sha} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px]">
              <span className="min-w-0 text-ink-2">
                <GitCommitHorizontal className="mr-1.5 inline h-4 w-4 text-mute" />
                <a href={c.url} target="_blank" rel="noreferrer" className="font-mono font-semibold text-accent-soft hover:underline">{c.sha.slice(0, 7)}</a>{" "}
                <span className="text-ink">{c.message}</span> · {c.author}
                {c.is_revert && <strong className="text-ink"> · Revert</strong>}
                {!c.after_approval && <span className="text-mute-2"> · committed without a prior approval</span>}
              </span>
              <time className="text-xs text-mute-2">{new Date(c.committed_at).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      )}
      {latest?.recheck && <Recheck state={latest.recheck} busy={busy} onRun={recheck} />}
      {latest && !latest.recheck && incident.status !== "APPROVED" && <p className="text-[13px] text-mute-2">The re-check starts once a person approves this fix.</p>}
      {message && <p role="status" className="text-[13px] text-ink-2">{message}</p>}
    </div>
  );
}
