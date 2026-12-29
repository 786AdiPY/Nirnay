import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

/** A labelled dropdown row for detail that most readers can skip. Closed by default. */
export function Disclosure({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="space-y-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl p-5 text-left transition-colors panel-surface hover:border-accent/60"
      >
        <span>
          <span className="block text-base font-bold text-ink">{title}</span>
          {hint && <span className="mt-0.5 block text-[13px] text-mute-2">{hint}</span>}
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div id={id} className="space-y-6">{children}</div>}
    </div>
  );
}
