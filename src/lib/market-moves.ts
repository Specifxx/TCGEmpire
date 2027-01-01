// How far single-card prices really moved in each market (/market/report, DECISIONS.md 2027-01-01). Our chart history keeps ONE price a
// day per card, the cheapest in any market, so an index drawn from it moves alike in every country. These figures come from the
// store-only day files (lib/store-history.ts) instead: each market's own independent shops, in its own currency, no marketplace.
// scripts/build-insights.ts writes the small file each import; pages read that, never the day files. Pure but for the reader.
import fs from "node:fs";
import path from "node:path";
import { PRICE_HISTORY_DIR } from "./price-history-store";
import type { StoreDayFile, StorePoint } from "./store-history";

/** A card counts when 2+ shops had it in stock on both days and its two prices average 5.00 or more, in the market's own money. */
export const MOVE_MIN_STORES = 2;
export const MOVE_MIN_CENTS = 500;
/** A single card's move is named only when 3+ shops had it on both days: one shop's sale is not a market. */
const NAMED_MIN_STORES = 3;
/** A move past this is likelier one wrong or odd listing than the card: counted in the median, never named. */
const NAMED_MAX_PCT = 60;
/** Fewer cards than this is too few to speak for a market: no figure. */
export const MOVE_MIN_CARDS = 40;
const NAMED = 3;

export interface Move {
  from: string;
  /** Median change of the cards compared, percent. */
  pct: number;
  cards: number;
  up: number;
  down: number;
}
export interface MovedCard {
  id: string;
  name: string;
  slug: string | null;
  num: string | null;
  set: string | null;
  now: number;
  pct: number;
}
export interface MarketMoves {
  d7: Move | null;
  d30: Move | null;
  risers: MovedCard[];
  fallers: MovedCard[];
}
export interface MovesFile {
  v: 1;
  through: string;
  markets: Record<string, MarketMoves>;
}
export type CardNames = ReadonlyMap<string, { name: string; slug: string | null; set: string | null; num: string | null }>;

const DAY = 86_400_000;
const isoBefore = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * DAY).toISOString().slice(0, 10);
const round1 = (n: number) => Math.round(n * 10) / 10 || 0;

/** The file `days` before the newest, or the nearest earlier one within two days; null when the history has no such day. */
function dayBefore(files: readonly StoreDayFile[], through: string, days: number): StoreDayFile | null {
  const want = isoBefore(through, days);
  const oldest = isoBefore(want, 2);
  return files.filter((f) => f.day <= want && f.day >= oldest).at(-1) ?? null;
}

/** True when the day's price is no one-day blip: the median of that day and the two files before it is within 10% of it. */
function held(files: readonly StoreDayFile[], at: StoreDayFile, id: string, market: string): boolean {
  const i = files.indexOf(at);
  const c = files.slice(Math.max(0, i - 2), i + 1).flatMap((f) => f.prices[id]?.[market]?.[0] ?? []);
  const mid = c.slice().sort((a, b) => a - b)[c.length >> 1];
  return Math.abs(mid / c[c.length - 1] - 1) <= 0.1;
}

function changes(then: StoreDayFile, now: StoreDayFile, market: string): { id: string; now: number; pct: number; stores: number }[] {
  const out = [];
  for (const [id, byMarket] of Object.entries(now.prices)) {
    const b: StorePoint | undefined = byMarket[market];
    const a: StorePoint | undefined = then.prices[id]?.[market];
    if (!a || !b) continue;
    const stores = Math.min(a[1], b[1]);
    // Both days' prices decide the floor, not the first day's alone: that would pick cards on their way down.
    if (stores < MOVE_MIN_STORES || Math.sqrt(a[0] * b[0]) < MOVE_MIN_CENTS) continue;
    out.push({ id, now: b[0], pct: (b[0] / a[0] - 1) * 100, stores });
  }
  return out;
}

function summary(rows: readonly { pct: number }[], from: string): Move | null {
  if (rows.length < MOVE_MIN_CARDS) return null;
  const p = rows.map((r) => r.pct).sort((x, y) => x - y);
  const m = p.length >> 1;
  return {
    from,
    pct: round1(p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2),
    cards: p.length,
    up: p.filter((x) => x >= 1).length,
    down: p.filter((x) => x <= -1).length,
  };
}

/** Pure: every market's moves from the store-only day files, oldest first. */
export function marketMoves(files: readonly StoreDayFile[], names: CardNames, markets: readonly string[]): MovesFile | null {
  const now = files.at(-1);
  if (!now) return null;
  const week = dayBefore(files, now.day, 7);
  const month = dayBefore(files, now.day, 30);
  const out: MovesFile = { v: 1, through: now.day, markets: {} };
  for (const m of markets) {
    const w = week ? changes(week, now, m) : [];
    const named = w
      .filter((r) => r.stores >= NAMED_MIN_STORES && Math.abs(r.pct) >= 1 && Math.abs(r.pct) <= NAMED_MAX_PCT && names.has(r.id))
      .filter((r) => held(files, week!, r.id, m) && held(files, now, r.id, m))
      .map((r) => {
        const { name, slug, num, set } = names.get(r.id)!;
        return { id: r.id, name, slug, num, set, now: r.now, pct: round1(r.pct) };
      });
    out.markets[m] = {
      d7: week && summary(w, week.day),
      d30: month && summary(changes(month, now, m), month.day),
      risers: named.filter((r) => r.pct > 0).sort((a, b) => b.pct - a.pct).slice(0, NAMED),
      fallers: named.filter((r) => r.pct < 0).sort((a, b) => a.pct - b.pct).slice(0, NAMED),
    };
  }
  return out;
}

export const movesPath = (root = PRICE_HISTORY_DIR) => path.join(root, "insights", "market-moves.json");

export function readMarketMoves(root = PRICE_HISTORY_DIR): MovesFile | null {
  try {
    const f = JSON.parse(fs.readFileSync(movesPath(root), "utf8")) as MovesFile;
    return f && f.v === 1 && f.markets ? f : null;
  } catch {
    return null;
  }
}
