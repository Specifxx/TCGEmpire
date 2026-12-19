// Winners & losers (owner, 2026-12-19: "Hubs + weekly movers + Reddit", the MTGStocks habit loop): one named, dated post a week
// of the Riftbound cards whose price rose and fell most, at /winners-losers/<yyyy-mm-dd>. The home page already has its daily
// movers (the "Biggest movers" tab and "Recently updated prices", lib/price-history.ts); this is the weekly post they point to.
//
// A week ends on a THURSDAY (a Sydney day of the card history, data/price-history/cards/<day>.json): complete by Thursday's
// import, so Friday's weekly email and Discord roundup (the weekend earns most) carry the finished week. A week compares each
// card's day point on its Thursday with the Thursday before; both points must exist (the card priced in stock both days). Past
// weeks never change: a day file is only rewritten on its own day. The series is the GLOBAL one (the cheapest across AU/US/UK/SG,
// converted), shown in US dollars, and the page says so.
//
// What counts (the same guards as computePriceMovers): at least MIN_PCT% either way, not a +300% / −80% one-step jump (a
// mismatched listing), not across a methodology break (methodology-breaks.ts), and the card worth featuring today (the US card
// floor, featured-floor.ts) so a 10-cent common is never a "winner". Nothing estimated, nothing about why.
import { cachedOrDirect } from "./price-history";
import { cardHistoryRows, cardHistoryVersion, historyDays, CARD_HISTORY_SUBDIR } from "./price-history-store";
import { cardTileSelect, withStoreCounts } from "./cards";
import { dropBreakWindow } from "./methodology-breaks";
import { FEATURE_FLOOR_CENTS } from "./featured-floor";
import { prisma } from "./db";
import { HISTORY_TAG } from "./revalidate-content";
import type { CardTileData } from "@/components/CardTile";

export const MIN_PCT = 10;
export const OUTLIER_SPIKE = 300;
export const OUTLIER_DROP = 80;
export const TAKE = 10;
/** A week with fewer moves than this (both sides together) is noindex and out of the sitemap: a near-empty week is thin. */
export const EDITION_MIN_MOVES = 6;
export const BASIS_CURRENCY = "USD";

const DAY_MS = 86_400_000;
const dayMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** A real yyyy-mm-dd that falls on a Thursday. */
export function isEditionIso(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const t = dayMs(iso);
  return Number.isFinite(t) && isoOf(t) === iso && new Date(t).getUTCDay() === 4;
}

export const weekBefore = (iso: string): string => isoOf(dayMs(iso) - 7 * DAY_MS);

/** The weeks the history holds in full, newest first: Thursdays whose own day file and the one a week before both exist. */
export function editionIsos(days: readonly string[]): string[] {
  const have = new Set(days);
  return [...have].filter((d) => isEditionIso(d) && have.has(weekBefore(d))).sort().reverse();
}

export interface WeekMove {
  cardId: string;
  before: number;
  after: number;
  /** Whole percent, + up, − down. */
  pct: number;
}

/** The moves between two days' prices (US cents by card id), by the rules at the top. Biggest first, ties by id. Pure. */
export function weekMoves(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>, { floor = FEATURE_FLOOR_CENTS.US.card, take = TAKE } = {}) {
  const all: WeekMove[] = [];
  let compared = 0;
  for (const [cardId, a] of before) {
    const b = after.get(cardId);
    if (b == null || a <= 0 || b <= 0) continue;
    compared++;
    const pct = ((b - a) / a) * 100;
    if (Math.abs(pct) < MIN_PCT || pct >= OUTLIER_SPIKE || pct <= -OUTLIER_DROP) continue;
    if (Math.max(a, b) < floor) continue;
    all.push({ cardId, before: a, after: b, pct: Math.round(pct) });
  }
  return {
    compared,
    winners: all.filter((m) => m.pct > 0).sort((x, y) => y.pct - x.pct || x.cardId.localeCompare(y.cardId)).slice(0, take),
    losers: all.filter((m) => m.pct < 0).sort((x, y) => x.pct - y.pct || x.cardId.localeCompare(y.cardId)).slice(0, take),
  };
}

export const editionIndexable = (e: { winners: unknown[]; losers: unknown[] }): boolean => e.winners.length + e.losers.length >= EDITION_MIN_MOVES;

export function editionName(iso: string): string {
  const d = new Date(dayMs(iso));
  return `Week to ${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
}

export const editionPath = (iso: string): string => `/winners-losers/${iso}`;

/** The weeks the card history holds, newest first (a directory listing, no file read). */
export const editions = (): string[] => editionIsos(historyDays(CARD_HISTORY_SUBDIR));

export interface EditionCard {
  card: CardTileData;
  move: WeekMove;
}
export interface Edition {
  iso: string;
  from: string;
  held: boolean;
  compared: number;
  winners: EditionCard[];
  losers: EditionCard[];
}

/** A week's moves from the card history alone (no card read): the sitemap and the page share it. Null when the week is not held. */
export function rawEdition(iso: string): (ReturnType<typeof weekMoves> & { from: string }) | null {
  const from = weekBefore(iso);
  if (!editions().includes(iso)) return null;
  const a = dayMs(from);
  const b = dayMs(iso);
  // Each card's points from the week before to the Thursday, through the methodology-break filter, then its two ends.
  const series = new Map<string, { t: number; v: number }[]>();
  for (const r of cardHistoryRows({ since: new Date(a) })) {
    const t = r.day.getTime();
    if (t > b) continue;
    const arr = series.get(r.cardId) ?? [];
    arr.push({ t, v: r.lowestPriceCents });
    series.set(r.cardId, arr);
  }
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  for (const [id, raw] of series) {
    const pts = dropBreakWindow(raw);
    const x = pts.find((p) => p.t === a);
    const y = pts.find((p) => p.t === b);
    if (x && y) {
      before.set(id, x.v);
      after.set(id, y.v);
    }
  }
  return { from, ...weekMoves(before, after) };
}

async function computeEdition(iso: string): Promise<Edition> {
  const m = rawEdition(iso);
  if (!m) return { iso, from: weekBefore(iso), held: false, compared: 0, winners: [], losers: [] };
  const ids = [...m.winners, ...m.losers].map((x) => x.cardId);
  const cards = ids.length ? await withStoreCounts(await prisma.card.findMany({ where: { id: { in: ids } }, select: cardTileSelect("US") })) : [];
  const byId = new Map(cards.map((c) => [c.id, c as unknown as CardTileData]));
  const join = (list: WeekMove[]) => list.flatMap((move) => (byId.get(move.cardId) ? [{ card: byId.get(move.cardId)!, move }] : []));
  return { iso, from: m.from, held: true, compared: m.compared, winners: join(m.winners), losers: join(m.losers) };
}

/**
 * One week's edition, cached per (week, history version): a past week costs one compute per release that brings history, and
 * none after. Never call it inside another unstable_cache (tests/nested-cache.test.ts).
 */
export function getEdition(iso: string): Promise<Edition> {
  return cachedOrDirect(() => computeEdition(iso), ["rc-winners-v1", iso, cardHistoryVersion()], { revalidate: 8 * 86400, tags: [HISTORY_TAG] });
}
