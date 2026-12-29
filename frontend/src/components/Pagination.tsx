import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const PAGE_SIZE = 10;

/** Page through a list. `resetKey` (the search text and filters) sends the reader back to page 1 when it changes. */
export function usePagination<T>(items: T[], resetKey = "") {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  useEffect(() => setPage(1), [resetKey]);
  useEffect(() => setPage((p) => Math.min(p, pageCount)), [pageCount]);
  const start = (page - 1) * PAGE_SIZE;
  return { rows: items.slice(start, start + PAGE_SIZE), start, total: items.length, page, pageCount, setPage };
}

export function Pagination({ start, rows, total, page, pageCount, setPage }: ReturnType<typeof usePagination<unknown>>) {
  if (total === 0) return null;
  const button =
    "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line-strong px-3 py-1.5 text-ink hover:bg-inset disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-mute-2">
      <span>
        {start + 1}-{start + rows.length} of {total}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} aria-label="Previous page" className={button}>
          <ChevronLeft className="size-4" /> Prev
        </button>
        <span className="min-w-[80px] text-center font-mono text-xs">
          Page {page} / {pageCount}
        </span>
        <button type="button" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page === pageCount} aria-label="Next page" className={button}>
          Next <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
