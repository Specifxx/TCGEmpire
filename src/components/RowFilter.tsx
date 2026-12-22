"use client";

import { track } from "@vercel/analytics";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { closedLabel, countLabel, type OpenRange, DEFAULT_FILTER, FILTER_STORE, parseStored, serialise, showAllLabel, type RowFilter, type Shown } from "@/lib/row-filter";
import { visitStep } from "@/lib/visit-signals";

// The long price list's tools and fold (lib/row-filter.ts): a search box and two chips above the store rows, "Show all N" under them.
// Rendered on the server with the defaults (in stock, no search), so the HTML holds the pinned rows and the cheapest ten stores; the
// visitor's saved chips apply once the page runs. One event a visit per tool (`rows_tool`, a = all | find | stock | free), to read use.

export function useRowFilter(): { filter: RowFilter; setFilter: (f: RowFilter) => void; expanded: boolean; setExpanded: (on: boolean) => void } {
  const [filter, set] = useState<RowFilter>(DEFAULT_FILTER);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    try {
      const saved = parseStored(window.localStorage.getItem(FILTER_STORE));
      if (saved) set((f) => ({ ...f, ...saved }));
    } catch {
      /* no storage: the defaults */
    }
  }, []);
  const setFilter = (f: RowFilter) => {
    set(f);
    try {
      window.localStorage.setItem(FILTER_STORE, serialise(f));
    } catch {
      /* the choice holds for this page */
    }
  };
  return { filter, setFilter, expanded, setExpanded };
}

/** Once a visit per tool. */
export function rowsTool(a: "all" | "find" | "stock" | "free" | "ceiling" | "closed"): void {
  try {
    const key = `rows_tool:${a}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    track("rows_tool", { a });
    if (a !== "closed") visitStep("filter");
  } catch {
    /* analytics never gets in the way */
  }
}

/** The bar above the store rows: find a store, In stock, Free shipping, and the count. Same height in every state (no layout shift). */
export function RowTools({ filter, setFilter, view, total, preorder, range, stockChip = true }: { filter: RowFilter; setFilter: (f: RowFilter) => void; view: Shown<unknown>; total: number; preorder: boolean; range: OpenRange | null; /** false where every row is in stock already (the card page lists sold-out stores apart) */ stockChip?: boolean }) {
  const id = useId();
  const steps = view.steps ?? [];
  const ceiling = view.applied.maxCents;
  const index = ceiling ? steps.findIndex(s => s.cents === ceiling) : steps.length - 1;
  const [editing, setEditing] = useState(false);
  function choose(i: number) {
    setFilter({ ...filter, maxCents: i === steps.length - 1 ? undefined : steps[i].cents });
    rowsTool("ceiling");
  }
  const chip = (on: boolean, label: string, onClick: () => void, disabled = false) => (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-semibold disabled:opacity-50 ${on ? "border-brand-400 bg-brand-400/15 text-white" : "border-ink-700 text-slate-400 hover:border-brand-400/60 hover:text-white"}`}>
      {on && (
        <svg viewBox="0 0 20 20" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4.5 10.5 3.5 3.5 7.5-8" />
        </svg>
      )}
      {label}
    </button>
  );
  return (
    <div data-row-tools="" className="flex flex-wrap items-center gap-2 border-b border-ink-800 bg-ink-900/60 px-3 py-2.5" role="group" aria-label="Filter the stores">
      <label htmlFor={id} className="sr-only">
        Find a store
      </label>
      <div className="relative min-w-0 flex-1 basis-40">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 3.5 3.5" />
        </svg>
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          placeholder={`Find a store (${total})`}
          value={filter.q}
          onChange={(e) => {
            setFilter({ ...filter, q: e.target.value });
            rowsTool("find");
          }}
          className="h-9 w-full rounded-full border border-ink-700 bg-ink-950 pl-9 pr-3 text-base text-white placeholder:text-slate-500 focus:border-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 sm:text-sm"
        />
      </div>
      <div className="flex items-center gap-1.5">
        {stockChip && chip(view.applied.stock, preorder ? "Available" : "In stock", () => {
          setFilter({ ...filter, stock: !filter.stock });
          rowsTool("stock");
        }, view.open === 0)}
        {view.anyFree &&
          chip(view.applied.free, "Free shipping", () => {
            setFilter({ ...filter, free: !filter.free });
            rowsTool("free");
          })}
      </div>
      {steps.length > 1 && (
        <button type="button" className="ce-limit" aria-expanded={editing} aria-controls={id + "-limit"}
          onClick={() => setEditing(!editing)} data-active={!!ceiling}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M2 6h4m4 0h8M2 14h8m4 0h4"/><circle cx="8" cy="6" r="2"/><circle cx="12" cy="14" r="2"/>
          </svg>
          {ceiling ? "Up to " + steps[index].price : "Max price"}
        </button>
      )}
      <p className="tabular w-full text-xs text-slate-400 sm:ml-auto sm:w-auto" aria-live="polite">
        {countLabel(view, preorder, range)}
      </p>
      {steps.length > 1 && <div className="ce-price-control" id={id + "-limit"} hidden={!editing}>
        <div className="ce-control-title">
          <label htmlFor={id + "-range"}>Item price before shipping</label>
          <button type="button" onClick={() => choose(steps.length - 1)} disabled={!ceiling}>Reset</button>
        </div>
        <input id={id + "-range"} type="range" min={0} max={steps.length - 1} value={index}
          aria-valuetext={ceiling ? "Up to " + steps[index].price : "All prices"}
          onChange={e => choose(Number(e.currentTarget.value))}/>
        <div className="ce-ticks"><span>{steps[0].price}</span><span>{steps[steps.length - 1].price}</span></div>
      </div>}
    </div>
  );
}

/** Under the store rows: "Show all N" / "Show fewer", the sold-out line, or "No store matches". */
export function RowFold({
  view,
  filter,
  setFilter,
  expanded,
  setExpanded,
  preorder,
  anchor,
}: {
  view: Shown<unknown>;
  filter: RowFilter;
  setFilter: (f: RowFilter) => void;
  expanded: boolean;
  setExpanded: (on: boolean) => void;
  preorder: boolean;
  /** The tools bar: "Show fewer" brings it back into view, so the visitor is not left far down the page. */
  anchor: RefObject<HTMLElement>;
}) {
  const lines: ReactNode[] = [];
  if (view.matches === 0) {
    lines.push(
      <p key="none" className="text-sm text-slate-400">
        No store matches{filter.q.trim() ? <> &ldquo;{filter.q.trim()}&rdquo;</> : null}.{" "}
        <button type="button" className="font-semibold text-white underline underline-offset-2" onClick={() => setFilter({ ...filter, q: "", free: false, maxCents: undefined })}>
          Clear
        </button>
      </p>,
    );
  }
  if (view.hidden > 0) {
    lines.push(
      <button
        key="all"
        type="button"
        aria-expanded={false}
        className="btn-ghost min-h-11 w-full justify-center gap-1"
        onClick={() => {
          setExpanded(true);
          rowsTool("all");
        }}
      >
        {showAllLabel(view.matches, view.applied.stock, preorder)}
        <Chev />
      </button>,
    );
  } else if (expanded && !view.applied.maxCents && !filter.q && !view.applied.free && view.matches > 0) {
    lines.push(
      <button
        key="fewer"
        type="button"
        aria-expanded={true}
        className="btn-ghost min-h-11 w-full justify-center gap-1"
        onClick={() => {
          setExpanded(false);
          anchor.current?.scrollIntoView({ block: "nearest" });
        }}
      >
        Show fewer
        <Chev up />
      </button>,
    );
  }
  if (view.closedHidden > 0 && (view.hidden === 0 || view.matches === 0)) {
    lines.push(
      <button
        key="closed"
        type="button"
        className="min-h-11 w-full text-center text-xs font-semibold text-slate-400 underline-offset-2 hover:text-white hover:underline"
        onClick={() => {
          setFilter({ ...filter, stock: false });
          setExpanded(true);
          rowsTool("closed");
        }}
      >
        + {closedLabel(view.closedHidden)}
      </button>,
    );
  }
  if (!lines.length) return null;
  return <div className="space-y-1 px-3 py-1.5">{lines}</div>;
}

function Chev({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${up ? "rotate-180" : ""}`}>
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
}

export const useAnchor = () => useRef<HTMLDivElement>(null);
