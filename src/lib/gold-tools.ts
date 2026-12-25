// THE GOLD AND DIAMOND TOOLS (owner, 2026-12-25; DECISIONS.md "Bronze, Silver, Gold, Diamond"). One prepared file per market
// (GoldFile), written after each import; every tool is a view over it (viewOf), used by the server for the free preview and by
// the browser for the full list. The same file on every site: a change here is copied to the others.
//
// INPUTS ARE INDEPENDENT STORES' OWN PRICES AND STOCK, never TCGplayer, eBay or Amazon: their terms do not allow a paid tool
// built on their data. Prices stay in the market's own currency. Pure: no file or network access.
import { expand, med7, type Point } from "./insights";

export type GoldKind = "single" | "sealed";

export interface GoldRow {
  id: string;
  name: string;
  /** Path of its page, without the region prefix the site may add. */
  href: string;
  img: string | null;
  set: string | null;
  kind: GoldKind;
  /** Cheapest in-stock store price today, in cents. */
  now: number;
  /** Change of the 7-day middle price over 1, 7 and 30 days, in percent; null while the history is too short. */
  p1: number | null;
  p7: number | null;
  p30: number | null;
  /** Stores with it in stock today and 14 days ago. */
  stores: number;
  s14: number;
  /** Lowest and highest daily price on record (null under 21 priced days). */
  lo: number | null;
  hi: number | null;
  /** How many of the last four weeks ended higher than they started. */
  up: number;
  /** 0 to 100, 50 is flat (scoreOf). */
  score: number;
  /** Middle price across the stores that have it today (null under 4 stores). */
  med: number | null;
  /** Up to 12 points of the last 60 days, oldest first. */
  spark: number[];
}

export interface GoldFile {
  v: 1;
  market: string;
  currency: string;
  through: string;
  days: number;
  rows: GoldRow[];
  /** Each store's price per row index, for the store tools. Stores with STORE_MIN rows or more. */
  stores: { name: string; p: Record<string, number> }[];
}

export const STORE_MIN = 8;
export const PREVIEW_ROWS = 5;
/** A move of 3x or more is a mismatched listing, not a market move. */
const GLITCH = 3;
/**
 * The biggest rise in a week that can be the market. Sealed product does not double in a week, and with 8 stores or more the
 * cheapest price does not jump a third: that is one wrong or removed listing. Falls are kept, a store may well cut its price.
 */
const riseMax = (kind: GoldKind, stores: number) => (kind === "single" ? GLITCH : stores >= 8 ? 1.35 : 1.75);
const r1 = (n: number) => Math.round(n * 10) / 10;
const change = (now: number | null, then: number | null, most = GLITCH): number | null => {
  if (!now || !then) return null;
  const x = now / then;
  return x >= most || x <= 1 / GLITCH ? null : r1((x - 1) * 100);
};

/** Momentum: half the scale is the price's own move (7 and 30 days), the rest how fast stores are running out. */
export function scoreOf(p7: number | null, p30: number | null, stores: number, s14: number): number {
  const supply = s14 >= 3 ? (s14 - stores) / s14 : 0;
  const s = 50 + 20 * Math.tanh((p7 ?? 0) / 12) + 15 * Math.tanh((p30 ?? 0) / 25) + 15 * Math.tanh(supply / 0.35);
  return Math.max(0, Math.min(100, Math.round(s)));
}

export interface GoldMeta {
  name: string;
  href: string;
  img: string | null;
  set: string | null;
  kind: GoldKind;
}

export function median(v: readonly number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Every row of one market. `offers` is today's cheapest price per store for each id. */
export function goldRows(
  h: { since: number; through: number; series: Record<string, Record<string, Point[]>> },
  market: string,
  metaOf: (id: string) => GoldMeta | null,
  offers: ReadonlyMap<string, ReadonlyMap<string, number>>,
  minCents: Record<GoldKind, number>,
): GoldRow[] {
  const out: GoldRow[] = [];
  const t = h.through - h.since;
  for (const [id, pts] of Object.entries(h.series[market] ?? {})) {
    const meta = metaOf(id);
    if (!meta) continue;
    const { cents, stores } = expand(pts, h.since, h.through);
    const today = offers.get(id);
    const now = cents[t];
    if (now == null || now < minCents[meta.kind] || stores[t] < 2) continue;
    const m = (d: number) => med7(cents, t - d);
    const m0 = m(0);
    const p7 = change(m0, m(7), riseMax(meta.kind, stores[t]));
    const p30 = change(m0, m(30));
    const y = t >= 1 ? cents[t - 1] : null;
    let up = 0;
    for (let w = 0; w < 4; w++) {
      const a = m(w * 7);
      const b = m(w * 7 + 7);
      if (a && b && a > b) up++;
    }
    const known = cents.filter((c): c is number => c != null);
    // The record ignores days a third of the usual price or less: one wrong listing would be the "record low" for good.
    const usual = known.length ? median(known) : 0;
    // The same for today: a price that far off is the wrong product under the right name, so the product is left out.
    if (now <= usual / GLITCH || now >= usual * GLITCH) continue;
    const sane = known.filter((c) => c > usual / GLITCH && c < usual * GLITCH);
    const spark: number[] = [];
    for (let d = Math.min(t, 55); d >= 0; d -= 5) {
      const v = m(d);
      if (v) spark.push(v);
    }
    const s14 = t >= 14 ? stores[t - 14] : stores[t];
    out.push({
      id,
      ...meta,
      now,
      p1: stores[t - 1] >= 2 ? change(now, y, riseMax(meta.kind, stores[t])) : null,
      p7,
      p30,
      stores: stores[t],
      s14,
      lo: sane.length >= 21 ? Math.min(...sane) : null,
      hi: sane.length >= 21 ? Math.max(...sane) : null,
      up,
      score: scoreOf(p7, p30, stores[t], s14),
      med: today && today.size >= 4 ? median([...today.values()]) : null,
      spark,
    });
  }
  return out;
}

/** The whole file for a market: the best-covered `max` rows and each store's prices on them. */
export function goldFile(market: string, currency: string, through: string, days: number, all: readonly GoldRow[], offers: ReadonlyMap<string, ReadonlyMap<string, number>>, max = 450): GoldFile {
  const rows = [...all].sort((a, b) => b.stores * Math.log(b.now) - a.stores * Math.log(a.now)).slice(0, max);
  const by = new Map<string, Record<string, number>>();
  rows.forEach((r, i) => {
    for (const [store, cents] of offers.get(r.id) ?? []) {
      let p = by.get(store);
      if (!p) by.set(store, (p = {}));
      p[i] = cents;
    }
  });
  const stores = [...by]
    .map(([name, p]) => ({ name, p }))
    .filter((s) => Object.keys(s.p).length >= STORE_MIN)
    .sort((a, b) => Object.keys(b.p).length - Object.keys(a.p).length || a.name.localeCompare(b.name));
  return { v: 1, market, currency, through, days, rows, stores };
}

// ── The tools ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ToolId =
  | "movers"
  | "momentum"
  | "steady-climbers"
  | "budget-risers"
  | "vanishing-stock"
  | "price-gaps"
  | "floor-finder"
  | "set-heat"
  | "store-match-up"
  | "store-report"
  | "stock-gaps";

export type Tone = "up" | "down" | "warn" | "plain" | "mute";
export type Cell = { v: string; tone?: Tone; meter?: number };
export interface ViewRow {
  key: string;
  title: string;
  sub: string | null;
  href: string | null;
  img: string | null;
  spark?: number[];
  cells: Cell[];
}
export interface ToolView {
  cols: string[];
  rows: ViewRow[];
  total: number;
  /** Big figures above the table (the store tools). */
  stats?: { label: string; v: string; tone?: Tone }[];
}
export interface ViewOpts {
  days?: 1 | 7 | 30;
  dir?: "up" | "down";
  kind?: GoldKind | "";
  set?: string;
  a?: string;
  b?: string;
  limit?: number;
}

/** What counts as a small price, per kind, in the market's own currency (cents). */
export const BUDGET_CENTS: Record<GoldKind, number> = { single: 500, sealed: 4000 };

export function money(cents: number, currency: string): string {
  const cur = currency === "USD" ? "US$" : currency === "AUD" ? "A$" : currency === "CAD" ? "C$" : currency === "NZD" ? "NZ$" : currency === "SGD" ? "S$" : currency === "GBP" ? "£" : currency === "EUR" ? "€" : `${currency} `;
  return `${cur}${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export const pctText = (p: number | null) => (p == null ? "–" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toFixed(1)}%`);
const tone = (p: number | null): Tone => (p == null || p === 0 ? "mute" : p > 0 ? "up" : "down");
const pc = (p: number | null): Cell => ({ v: pctText(p), tone: tone(p) });

export function viewOf(tool: ToolId, f: GoldFile, o: ViewOpts = {}): ToolView {
  const $ = (c: number) => money(c, f.currency);
  const pool = f.rows.filter((r) => (!o.kind || r.kind === o.kind) && (!o.set || r.set === o.set));
  const limit = o.limit ?? 100;
  const cut = (cols: string[], rows: GoldRow[], cells: (r: GoldRow) => Cell[]): ToolView => ({
    cols,
    total: rows.length,
    rows: rows.slice(0, limit).map((r) => ({ key: r.id, title: r.name, sub: r.set, href: r.href, img: r.img, spark: r.spark, cells: cells(r) })),
  });
  switch (tool) {
    case "movers": {
      const k = o.days === 1 ? "p1" : o.days === 30 ? "p30" : "p7";
      const sign = o.dir === "down" ? -1 : 1;
      const rows = pool.filter((r) => r.stores >= 3 && (r[k] ?? 0) * sign >= 1).sort((a, b) => sign * ((b[k] ?? 0) - (a[k] ?? 0)));
      return cut(["Cheapest now", o.days === 1 ? "1 day" : o.days === 30 ? "30 days" : "7 days", "Stores"], rows, (r) => [{ v: $(r.now) }, pc(r[k]), { v: String(r.stores), tone: "mute" }]);
    }
    case "momentum": {
      const rows = pool.filter((r) => r.stores >= 3 && r.score >= 58).sort((a, b) => b.score - a.score || b.now - a.now);
      return cut(["Score", "7 days", "30 days", "Stores, 14 days"], rows, (r) => [{ v: String(r.score), meter: r.score }, pc(r.p7), pc(r.p30), { v: `${r.s14} → ${r.stores}`, tone: r.stores < r.s14 ? "warn" : "mute" }]);
    }
    case "steady-climbers": {
      const rows = pool.filter((r) => r.up >= 3 && (r.p30 ?? 0) >= 3).sort((a, b) => b.up - a.up || (b.p30 ?? 0) - (a.p30 ?? 0));
      return cut(["Cheapest now", "Weeks up", "30 days"], rows, (r) => [{ v: $(r.now) }, { v: `${r.up} of 4` }, pc(r.p30)]);
    }
    case "budget-risers": {
      const rows = pool.filter((r) => r.now <= BUDGET_CENTS[r.kind] && r.stores >= 3 && (r.p7 ?? 0) >= 4).sort((a, b) => (b.p7 ?? 0) - (a.p7 ?? 0));
      return cut(["Cheapest now", "7 days", "30 days"], rows, (r) => [{ v: $(r.now) }, pc(r.p7), pc(r.p30)]);
    }
    case "vanishing-stock": {
      const lost = (r: GoldRow) => (r.s14 - r.stores) / r.s14;
      const rows = pool.filter((r) => r.s14 >= 4 && r.s14 - r.stores >= 2 && lost(r) >= 0.25).sort((a, b) => lost(b) - lost(a) || b.s14 - a.s14);
      return cut(["Stores, 14 days", "Gone", "Cheapest now"], rows, (r) => [{ v: `${r.s14} → ${r.stores}`, tone: "warn" }, { v: `${Math.round(lost(r) * 100)}%` }, { v: $(r.now) }]);
    }
    case "price-gaps": {
      const gap = (r: GoldRow) => 1 - r.now / (r.med as number);
      const rows = pool.filter((r) => r.med && gap(r) >= 0.15 && gap(r) <= 0.45).sort((a, b) => gap(b) - gap(a));
      return cut(["Cheapest now", "Middle store", "Under it by"], rows, (r) => [{ v: $(r.now) }, { v: $(r.med as number), tone: "mute" }, { v: `${Math.round(gap(r) * 100)}%`, tone: "up" }]);
    }
    case "floor-finder": {
      const over = (r: GoldRow) => r.now / (r.lo as number) - 1;
      const rows = pool.filter((r) => r.lo && r.hi && r.hi >= r.lo * 1.12 && over(r) <= 0.03).sort((a, b) => over(a) - over(b) || (b.hi as number) / b.now - (a.hi as number) / a.now);
      return cut(["Cheapest now", "Lowest seen", "Highest seen"], rows, (r) => [{ v: $(r.now) }, { v: $(r.lo as number) }, { v: $(r.hi as number), tone: "mute" }]);
    }
    case "set-heat": {
      const sets = new Map<string, GoldRow[]>();
      for (const r of pool) if (r.set) (sets.get(r.set) ?? sets.set(r.set, []).get(r.set)!).push(r);
      const avg = (v: (number | null)[]) => {
        const k = v.filter((x): x is number => x != null);
        return k.length ? r1(k.reduce((a, b) => a + b, 0) / k.length) : null;
      };
      const rows = [...sets]
        .filter(([, v]) => v.length >= 3)
        .map(([name, v]) => {
          const best = [...v].sort((a, b) => (b.p7 ?? -99) - (a.p7 ?? -99))[0];
          return { name, n: v.length, p7: avg(v.map((r) => r.p7)), p30: avg(v.map((r) => r.p30)), up: Math.round((v.filter((r) => (r.p7 ?? 0) > 0).length / v.length) * 100), best };
        })
        .sort((a, b) => (b.p7 ?? -99) - (a.p7 ?? -99));
      return {
        cols: ["7 days", "30 days", "Going up"],
        total: rows.length,
        rows: rows.slice(0, limit).map((s) => ({ key: s.name, title: s.name, sub: `${s.n} products · led by ${s.best.name}`, href: s.best.href, img: s.best.img, cells: [pc(s.p7), pc(s.p30), { v: `${s.up}%`, tone: "mute" }] })),
      };
    }
    case "store-match-up": {
      const A = f.stores.find((s) => s.name === o.a) ?? f.stores[0];
      const B = f.stores.find((s) => s.name === o.b && s !== A) ?? f.stores.find((s) => s !== A);
      if (!A || !B) return { cols: ["", "", ""], rows: [], total: 0 };
      const both = f.rows.map((r, i) => ({ r, a: A.p[i], b: B.p[i] })).filter((x) => x.a && x.b && (!o.kind || x.r.kind === o.kind) && (!o.set || x.r.set === o.set));
      const wins = both.filter((x) => x.a < x.b).length;
      const lose = both.filter((x) => x.b < x.a).length;
      const sum = (k: "a" | "b") => both.reduce((n, x) => n + x[k], 0);
      both.sort((x, y) => Math.abs(y.a - y.b) / Math.min(y.a, y.b) - Math.abs(x.a - x.b) / Math.min(x.a, x.b));
      return {
        cols: [A.name, B.name, "Cheaper by"],
        total: both.length,
        stats: both.length
          ? [
              { label: `Cheaper at ${A.name}`, v: String(wins) },
              { label: `Cheaper at ${B.name}`, v: String(lose) },
              { label: `One of each at ${A.name}`, v: $(sum("a")) },
              { label: `One of each at ${B.name}`, v: $(sum("b")) },
            ]
          : undefined,
        rows: both.slice(0, limit).map(({ r, a, b }) => ({
          key: r.id,
          title: r.name,
          sub: r.set,
          href: r.href,
          img: r.img,
          cells: [{ v: $(a), tone: a < b ? "up" : "mute" }, { v: $(b), tone: b < a ? "up" : "mute" }, { v: a === b ? "Same" : `${Math.round((Math.abs(a - b) / Math.max(a, b)) * 100)}%`, tone: a === b ? "mute" : "plain" }],
        })),
      };
    }
    case "store-report": {
      const S = f.stores.find((s) => s.name === o.a) ?? f.stores[0];
      if (!S) return { cols: ["", "", ""], rows: [], total: 0 };
      const mine = f.rows
        .map((r, i) => {
          const you = S.p[i];
          if (!you) return null;
          const others = f.stores.filter((s) => s !== S && s.p[i]).map((s) => s.p[i]);
          if (!others.length) return null;
          return { r, you, low: Math.min(...others), rank: 1 + others.filter((x) => x < you).length, of: others.length + 1, mid: median(others) };
        })
        .filter((x): x is NonNullable<typeof x> => !!x && (!o.kind || x.r.kind === o.kind) && (!o.set || x.r.set === o.set));
      const first = mine.filter((x) => x.rank === 1).length;
      const vs = mine.length ? r1((mine.reduce((n, x) => n + x.you / x.mid, 0) / mine.length - 1) * 100) : null;
      mine.sort((x, y) => x.you / x.low - y.you / y.low);
      const close = mine.filter((x) => x.rank > 1 && x.you <= x.low * 1.05).length;
      mine.sort((x, y) => y.you / y.low - x.you / x.low);
      return {
        cols: ["Your price", "Lowest rival", "Your place"],
        total: mine.length,
        stats: [
          { label: "Products compared", v: String(mine.length) },
          { label: "You are cheapest on", v: String(first), tone: "up" },
          { label: "Within 5% of cheapest", v: String(close) },
          { label: "Against the middle store", v: pctText(vs) },
        ],
        rows: mine.slice(0, limit).map(({ r, you, low, rank, of }) => ({
          key: r.id,
          title: r.name,
          sub: r.set,
          href: r.href,
          img: r.img,
          cells: [{ v: $(you) }, { v: $(low), tone: low < you ? "warn" : "mute" }, { v: `${rank} of ${of}`, tone: rank === 1 ? "up" : "plain" }],
        })),
      };
    }
    case "stock-gaps": {
      const S = f.stores.find((s) => s.name === o.a) ?? f.stores[0];
      if (!S) return { cols: ["", "", ""], rows: [], total: 0 };
      const rows = f.rows
        .map((r, i) => ({ r, i, n: f.stores.filter((s) => s !== S && s.p[i]).length }))
        .filter((x) => !S.p[x.i] && x.n >= 3 && (!o.kind || x.r.kind === o.kind) && (!o.set || x.r.set === o.set))
        .sort((x, y) => y.n - x.n || y.r.score - x.r.score);
      return {
        cols: ["Stores selling it", "Cheapest now", "Momentum"],
        total: rows.length,
        rows: rows.slice(0, limit).map(({ r, n }) => ({ key: r.id, title: r.name, sub: r.set, href: r.href, img: r.img, cells: [{ v: String(n) }, { v: $(r.now) }, { v: String(r.score), meter: r.score }] })),
      };
    }
  }
}

/** The free preview: the first rows only, so the page never carries the paid list in its HTML. */
export function previewOf(tool: ToolId, f: GoldFile): ToolView {
  return viewOf(tool, f, { limit: PREVIEW_ROWS });
}

export function isGoldFile(x: unknown): x is GoldFile {
  const f = x as GoldFile | null;
  return !!f && f.v === 1 && Array.isArray(f.rows) && Array.isArray(f.stores) && typeof f.currency === "string";
}
