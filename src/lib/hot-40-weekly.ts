import type { Movement } from "./demand-movement";
import { formatMoney } from "./format";
import { weekMove, type RisingSnapshotData, type RisingSnapshotPick } from "./rising-snapshot";

// The weekly Hot 40 (2026-12-22): what the Sunday job (/api/cron/hot-40, .github/workflows/hot-40.yml) hands the person who
// writes Monday's Reddit post. A link, its generated title, and the few rows a post's table needs, already worded. The page
// behind the link shows all forty; this never carries more than the first ten.

/** Below this many ranked cards nothing is minted: a chart of a dozen is not the list people come for. */
export const WEEKLY_MIN_PICKS = 30;

/** A global snapshot younger than this is handed back instead of a second one: a retry, or a run by hand on the same day. */
export const REUSE_HOURS = 24;

const TOP = 10;
const CLIMBERS = 3;
/** A climb of a place or two is noise, not a line in a post. */
const MIN_CLIMB = 3;

export interface WeeklyRow {
  place: number;
  card: string;
  /** "VEN 044": the set and number a reader checks the card by. */
  number: string;
  /** In the market the ranking priced it in; null when no store had one. */
  price: string | null;
  /** Against the same price a week before: "+8.2%", or null when there was nothing to compare with. */
  week: string | null;
  /** "up 3", "down 2", "same", "new", or null when the week before could not be rebuilt. */
  move: string | null;
}

export interface WeeklyHot40 {
  title: string;
  url: string;
  /** When the prices were taken, ISO. The chart never changes after it. */
  takenAt: string;
  /** The day the places are compared with, or null. */
  comparedWith: string | null;
  cards: number;
  top: WeeklyRow[];
  /** The biggest climbs anywhere on the chart, biggest first. */
  climbers: WeeklyRow[];
  drops: { card: string; number: string; from: string; now: string; change: string }[];
}

export function moveWords(move: Movement | null | undefined): string | null {
  if (!move) return null;
  if (move.kind === "new" || move.kind === "same") return move.kind;
  return `${move.kind} ${move.by}`;
}

/** "+8.2%" / "−3.0%"; the minus is the page's own sign. */
export function changeWords(pct: number | null): string | null {
  if (pct == null) return null;
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%`;
}

function row(p: RisingSnapshotPick, place: number): WeeklyRow {
  return {
    place,
    card: p.displayName,
    number: `${p.setCode} ${p.collectorNumber}`,
    price: p.priceCents == null ? null : formatMoney(p.priceCents, p.currency),
    week: changeWords(weekMove(p)),
    move: moveWords(p.move),
  };
}

export function weeklyHot40(snap: { title: string; url: string; createdAt: Date; data: RisingSnapshotData }): WeeklyHot40 {
  const ranked = snap.data.picks.map((p, i) => ({ p, place: i + 1 }));
  const climb = (p: RisingSnapshotPick) => (p.move?.kind === "up" ? p.move.by : 0);
  return {
    title: snap.title,
    url: snap.url,
    takenAt: snap.createdAt.toISOString(),
    comparedWith: snap.data.weekAgo?.asOf ?? null,
    cards: ranked.length,
    top: ranked.slice(0, TOP).map((x) => row(x.p, x.place)),
    climbers: ranked
      .filter((x) => climb(x.p) >= MIN_CLIMB)
      .sort((a, b) => climb(b.p) - climb(a.p) || a.place - b.place)
      .slice(0, CLIMBERS)
      .map((x) => row(x.p, x.place)),
    drops: (snap.data.drops ?? []).map((d) => ({
      card: d.displayName,
      number: `${d.setCode} ${d.collectorNumber}`,
      from: formatMoney(d.refCents, d.currency),
      now: formatMoney(d.nowCents, d.currency),
      change: changeWords(d.pct)!,
    })),
  };
}
