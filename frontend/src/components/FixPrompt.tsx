import React, { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { api } from "../api";
import type { FixPromptResult } from "../types";

/** A short prompt for the engineer's own coding agent. `version` reloads it after a re-run. */
export function FixPrompt({ incidentId, fixId, version }: { incidentId: string; fixId: string; version: string }) {
  const [data, setData] = useState<FixPromptResult | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState<"" | "yes" | "failed">("");

  useEffect(() => {
    let live = true;
    setError(false);
    api.getFixPrompt(incidentId, fixId).then((d) => live && setData(d)).catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [incidentId, fixId, version]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data?.prompt ?? "");
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied(""), 2500);
  };

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-ink">Prompt for your IDE's agent</h3>
          {data?.available && <p className="mt-0.5 text-[13px] text-mute-2">Paste it into your coding agent. It asks for the incident ID in the commit message, which links the commit here.</p>}
        </div>
        {data?.available && (
          <button type="button" onClick={copy} className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 text-[13px] font-semibold text-canvas hover:bg-ink-hover">
            {copied === "yes" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span aria-live="polite">{copied === "yes" ? "Copied" : "Copy prompt"}</span>
          </button>
        )}
      </div>
      {copied === "failed" && <p role="alert" className="text-[13px] text-rose-400">The browser blocked copying. Open the prompt below and select its text instead.</p>}
      {error && <p role="alert" className="text-[13px] text-rose-400">The prompt could not be loaded.</p>}
      {data && !data.available && <p className="text-[13px] text-mute-2">{data.reason}</p>}
      {data?.available && (
        <details>
          <summary className="cursor-pointer text-[13px] font-medium text-accent-soft">Read the prompt</summary>
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-3.5 font-mono text-xs leading-relaxed text-ink-2">{data.prompt}</pre>
        </details>
      )}
    </div>
  );
}
