import React, { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import type { IncidentRecord } from "../types";
import { EmptyState } from "./EmptyState";
import { SeverityBadge, StatusBadge } from "./EvidenceBadge";
import { Pagination, usePagination } from "./Pagination";

/** The list a page opens on before one investigation is picked (Resolution, Approvals). */
export function IncidentRows({
  incidents,
  onOpen,
  openLabel,
  summary,
  facts,
  empty,
}: {
  incidents: IncidentRecord[];
  onOpen: (id: string) => void;
  openLabel: string;
  summary: (i: IncidentRecord) => string;
  facts: (i: IncidentRecord) => string[];
  empty: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return q ? incidents.filter((i) => `${i.incident_id} ${i.title} ${i.status.replaceAll("_", " ")} ${summary(i)}`.toLowerCase().includes(q)) : incidents;
  }, [incidents, query, summary]);
  const pager = usePagination(filtered, query);

  if (incidents.length === 0) return <EmptyState title="Nothing here yet" hint={empty} />;
  return (
    <div className="space-y-3">
      <div className="relative rounded-xl p-4 panel-surface">
        <Search className="absolute left-7.5 top-6.5 h-4 w-4 text-mute-3" />
        <input
          aria-label="Search investigations"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by ID, title or status…"
          className="w-full rounded-lg border border-line-strong bg-inset py-2 pl-10 pr-3.5 text-[13px] text-ink placeholder:text-mute-3 focus:border-accent focus:outline-none"
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="Nothing matches" hint="Try a different search." />
      ) : (
        <ul className="space-y-3">
          {pager.rows.map((i) => (
            <li key={i.incident_id}>
              <button
                type="button"
                onClick={() => onOpen(i.incident_id)}
                className="group w-full cursor-pointer space-y-2 rounded-xl p-5 text-left transition-colors panel-surface hover:border-accent/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-accent-soft">{i.incident_id}</span>
                    <SeverityBadge severity={i.severity} />
                    <StatusBadge status={i.status} />
                  </div>
                  <span className="font-mono text-xs text-mute-3">{i.created_at.replace("T", " ").slice(0, 19)}Z</span>
                </div>
                <h3 className="text-base font-semibold leading-snug text-strong">{i.title}</h3>
                <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-2">{summary(i)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mute-2">
                  <span>{facts(i).join(" · ")}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-accent-soft">
                    {openLabel} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Pagination {...pager} />
    </div>
  );
}
