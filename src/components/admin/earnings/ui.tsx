import type { ReactNode } from "react";
import { SYMBOL, formatMoney } from "@/lib/format";
import { RANGES, type RangeKey, type SourceResult } from "@/lib/earnings/core";
import type { CostLine } from "@/lib/earnings/costs";
import type { ViewKey } from "@/lib/earnings/overview";
import { NavLink } from "./EarningsNav";

// The shared pieces of /admin/earnings (2026-12-22): built for a 360px phone first. A row is a name that may wrap and a
// figure that never does; a table that needs side-scroll keeps its first column in view (Scroll).

export interface EarningsCtx {
  sources: SourceResult[];
  /** The sources that are set up or have figures. */
  live: SourceResult[];
  costs: CostLine[];
  today: string;
  display: string;
  range: RangeKey;
  /** ADMIN_TOKEN, only when the visit is by key; the forms post it back. */
  adminKey: string | null;
  href: (p: { view?: ViewKey; range?: RangeKey; cur?: string; fresh?: boolean}) => string;
  productsHref: string;
}

export const rangeLabel = (r: RangeKey) => RANGES.find((x) => x.key === r)!.label;

/** "last 30 days", for a title. The visitor counts go back 12 months, so that is their all time. */
export const rangeWords = (r: RangeKey, year = false) => (r === "1d" ? "today" : r === "all" ? (year ? "last 12 months" : "all time") : `last ${rangeLabel(r)}`);

/** Exact to the cent: for tables that get checked against a network. */
export const exactMoney = (display: string) => (c: number) => formatMoney(c, display);

/** Whole units, for everything read at a glance ("A$1,234"). Under ten, the cents stay. */
export const wholeMoney = (display: string) => (c: number) => {
  if (c !== 0 && Math.abs(c) < 1000) return formatMoney(c, display);
  return `${c < 0 ? "−" : ""}${SYMBOL[display] ?? "$"}${Math.round(Math.abs(c) / 100).toLocaleString("en-US")}`;
};

/** "1,234". */
export const count = (n: number) => Math.round(n).toLocaleString("en-US");

/** "2026-10-27" → "27 Oct". */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function Card({ title, aside, children, className = "", ...rest }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <section {...rest} className={`card-surface mt-3 min-w-0 rounded-2xl border border-ink-700 p-3 sm:mt-4 sm:p-4 ${className}`}>
      {(title || aside) && (
        <div className="flex items-baseline justify-between gap-3">
          {title && <h2 className="min-w-0 text-sm font-extrabold text-white">{title}</h2>}
          {aside && <div className="shrink-0 text-xs text-slate-400">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** One figure of a view's headline row. */
export function Tile({ label, value, tone = "text-white", children, ...rest }: { label: string; value: string; tone?: string; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  return (
    <div {...rest} className="card-surface min-w-0 rounded-2xl border border-ink-700 p-3 sm:p-4">
      <div className="truncate text-xs font-semibold text-slate-400">{label}</div>
      <div className={`num mt-1 truncate text-2xl font-extrabold ${tone}`}>{value}</div>
      <div className="mt-1 truncate text-xs text-slate-400">{children}</div>
    </div>
  );
}

/** A section that opens on a tap, with its one figure on the closed line. */
export function Fold({ title, aside, open, children, id, ...rest }: { title: ReactNode; aside?: ReactNode; open?: boolean; children: ReactNode; id?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <details {...rest} id={id} open={open} className="card-surface group mt-3 min-w-0 scroll-mt-24 rounded-2xl border border-ink-700 sm:mt-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2.5 sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 text-sm font-extrabold text-white">{title}</span>
        {aside && <span className="num shrink-0 text-sm font-bold text-slate-200">{aside}</span>}
        <span aria-hidden className="shrink-0 text-slate-400 transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="border-t border-ink-800 px-3 pb-3 pt-3 sm:px-4 sm:pb-4">{children}</div>
    </details>
  );
}

/** Side-scroll for a table too wide for a phone, with its first column pinned so a row never loses its name. */
export function Scroll({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0 [&_td:first-child]:sticky [&_td:first-child]:left-0 [&_td:first-child]:min-w-[6.5rem] [&_td:first-child]:max-w-[9.5rem] [&_td:first-child]:whitespace-normal [&_td:first-child]:bg-ink-900 [&_td:first-child]:pr-3 [&_th:first-child]:sticky [&_th:first-child]:left-0 [&_th:first-child]:bg-ink-900 sm:[&_td:first-child]:max-w-none sm:[&_td:first-child]:whitespace-nowrap ${className}`}
    >
      {children}
    </div>
  );
}

const SHORT_RANGE: Record<RangeKey, string> = { "1d": "Today", "7d": "7d", "30d": "30d", "90d": "90d", all: "All" };

const RANGE_BAR = "flex gap-1 rounded-xl border border-ink-700 bg-ink-900/70 p-1";
export const rangeTabClass = (on: boolean) => `flex min-h-10 flex-1 items-center justify-center rounded-lg px-1 text-sm font-bold ${on ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`;

/** The range picker of a view whose figures all came with the page: a tap asks the server nothing. */
export function RangeButtons({ range, onPick }: { range: RangeKey; onPick: (range: RangeKey) => void }) {
  return (
    <RangeBar
      tab={(key, label, text) => (
        <button key={key} type="button" aria-label={label} aria-pressed={key === range} onClick={() => onPick(key)} className={rangeTabClass(key === range)}>
          {text}
        </button>
      )}
    />
  );
}

/** The range picker: one line at any width. Each view says what a tap does (`tab`). */
export function RangeBar({ tab }: { tab: (range: RangeKey, label: string, text: ReactNode) => ReactNode }) {
  return (
    <nav aria-label="Range" className={RANGE_BAR}>
      {RANGES.map((r) =>
        tab(
          r.key,
          r.label,
          <>
            <span className="sm:hidden">{SHORT_RANGE[r.key]}</span>
            <span className="hidden sm:inline">{r.label}</span>
          </>,
        ),
      )}
    </nav>
  );
}

/** Sites and Selling: the server draws the picked range. The other views switch in the browser (RangeButtons). */
export function RangeTabs({ ctx }: { ctx: EarningsCtx }) {
  return (
    <RangeBar
      tab={(key, label, text) => (
        <NavLink key={key} kind="range" active={key === ctx.range} aria-label={label} href={ctx.href({ range: key })} on={rangeTabClass(true)} off={rangeTabClass(false)}>
          {text}
        </NavLink>
      )}
    />
  );
}

/** "▲ 12%" with its direction in the shape and the words, not only the colour. */
export function Change({ pct, suffix }: { pct: number | null; suffix?: string }) {
  if (pct == null) return <span className="text-slate-500">new</span>;
  const tone = pct > 0 ? "text-up" : pct < 0 ? "text-rose-400" : "text-slate-400";
  return (
    <span className="whitespace-nowrap">
      <span className={`num ${tone}`} aria-label={`${pct > 0 ? "up" : pct < 0 ? "down" : "no change"} ${Math.abs(pct)}%`}>
        {pct > 0 ? "▲" : pct < 0 ? "▼" : "="} {Math.abs(pct)}%
      </span>
      {suffix ? <span className="text-slate-400"> {suffix}</span> : null}
    </span>
  );
}

/** A trend at a glance beside a figure; decoration, so hidden from screen readers. */
export function Spark({ values, className = "h-5 w-16" }: { values: readonly number[]; className?: string }) {
  if (values.length < 2 || !values.some(Boolean)) return <span aria-hidden className={`shrink-0 ${className}`} />;
  const peak = Math.max(...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(22 - (v / peak) * 20).toFixed(1)}`).join(" ");
  return (
    <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className={`shrink-0 text-slate-500 ${className}`}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/** A bar under a row's name: its share of the longest row. Decoration beside the figure, so hidden from screen readers. */
export function Meter({ value, max, color = "var(--ea)", className = "mt-1" }: { value: number; max: number; color?: string; className?: string }) {
  return (
    <span aria-hidden className={`block h-1.5 w-full overflow-hidden rounded-sm bg-ink-800 ${className}`}>
      <span className="block h-full rounded-sm" style={{ width: `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%`, background: color }} />
    </span>
  );
}

/** Name on the left, figure on the right. */
export function Line({ name, value, sub, strong, tone = "" }: { name: ReactNode; value: ReactNode; sub?: ReactNode; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 text-sm ${strong ? "font-extrabold text-white" : "text-slate-300"}`}>
      <span className="min-w-0 break-words">
        {name}
        {sub ? <span className="block text-xs font-normal text-slate-500">{sub}</span> : null}
      </span>
      <span className={`num shrink-0 ${tone || (strong ? "" : "text-slate-200")}`}>{value}</span>
    </div>
  );
}

/** Detail behind one line, inside a card. */
export function Reveal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="mt-1 text-sm">
      <summary className="inline-flex min-h-9 cursor-pointer items-center text-xs font-bold text-slate-400 hover:text-white">{label} ›</summary>
      {children}
    </details>
  );
}
