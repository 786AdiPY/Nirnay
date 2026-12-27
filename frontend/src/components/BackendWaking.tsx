import { useEffect, useState } from "react";

/** Typical cold start of the hosted backend. Only used for the countdown; the real signal is /api/health. */
const TYPICAL_START_S = 60;
/** A warm backend answers well within this, so the notice never flashes for it. */
const SHOW_AFTER_S = 2;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Notice with a countdown, shown while the hosted backend is starting up. */
export function BackendWaking({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = Math.max(0, Math.floor((now - since) / 1000));
  if (elapsed < SHOW_AFTER_S) return null;
  const left = TYPICAL_START_S - elapsed;

  return (
    <div className="page-enter mb-6 overflow-hidden rounded-xl border border-amber-500/30 bg-amber-500/10">
      <div className="flex items-center gap-4 px-4 py-3">
        <div role="status" className="min-w-0 flex-1 text-[13px]">
          <p className="font-semibold text-amber-500">The backend is starting up. Please wait.</p>
          <p className="mt-0.5 text-ink-2">
            {left > 0
              ? "It sleeps when nobody is using it and usually takes about a minute to start. Your data will load on its own."
              : "This is taking longer than usual. Still trying; your data will load on its own."}
          </p>
        </div>
        <div className="shrink-0 text-right" aria-hidden="true">
          <div className="font-mono text-lg font-semibold tabular-nums text-amber-500">{clock(left > 0 ? left : elapsed)}</div>
          <div className="text-[11px] text-ink-2">{left > 0 ? "about left" : "waited"}</div>
        </div>
      </div>
      <div className="h-0.5 bg-amber-500/15" aria-hidden="true">
        <div
          className="h-full bg-amber-500 transition-[width] duration-500 ease-linear"
          style={{ width: `${Math.min(100, (elapsed / TYPICAL_START_S) * 100)}%` }}
        />
      </div>
    </div>
  );
}
