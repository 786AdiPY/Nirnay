import React, { useState } from "react";
import { GitCommitHorizontal, RefreshCcw } from "lucide-react";
import type { FixCommitSync, IncidentRecord } from "../types";

export type SyncCommits = () => Promise<FixCommitSync>;

/** Commits in the pipeline repository whose message names this incident. */
export function FixCommits({ incident, onSync }: { incident: IncidentRecord; onSync: SyncCommits }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const commits = incident.fix_commits ?? [];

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
      {commits.length > 0 && <p className="text-xs text-mute-2">A commit shows the code changed. Record the fix outcome to say whether it worked.</p>}
      {message && <p role="status" className="text-[13px] text-ink-2">{message}</p>}
    </div>
  );
}
