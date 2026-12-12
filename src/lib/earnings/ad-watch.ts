// AD TEST WATCH (owner, 2026-12-11: "the analytics, we want to look after this"). From 11 Dec MTG Compare
// runs an intrusive eBay pop-up, DexCompare an intrusive TCGplayer pop-up and OP Compare subtler ad
// formats; RiftCompare is the untouched control. The daily scoreboard (a scheduled agent task, see
// DECISIONS.md 2026-12-11 "Ad test watch") needs each of those sites' tagged earnings and orders per
// day, and their Search Console clicks and impressions, next to Vercel's visitors (read in the
// browser, not here). This file only reshapes what /admin/earnings already holds: no new source,
// no new call to a network. Amounts are private: GET /api/admin/earnings/ad-test-watch, admin only.
import { addDays, tagGroup, toDisplay, type SourceResult } from "./core";
import type { GscDay } from "@/lib/ops/gsc-daily";

/** The watched sites: tag-group keys (lib/earnings/core.ts tagGroup) and Search Console hosts. */
export const WATCH_SITES = [
  { key: "rift", label: "RiftCompare (control)", tags: ["rc", "pkmn"], host: "riftcompare.com" },
  { key: "mtg", label: "MTG Compare (eBay takeover)", tags: ["mtg"], host: "mtgcompare.app" },
  { key: "dex", label: "DexCompare (TCGplayer takeover)", tags: ["dex"], host: "dexcompare.io" },
  { key: "op", label: "OP Compare (subtle formats)", tags: ["oc", "op"], host: "opcompare.app" },
  // TCG Prices joined 12 Dec 2026 (owner: the takeover test with eBay and TCGplayer, 12-17 Dec; tcgcompare PR 373).
  { key: "tcgp", label: "TCG Prices (eBay + TCGplayer takeover)", tags: ["tcgprices"], host: "tcgprices.app" },
] as const;

export const WATCH_NETWORKS = ["ebay", "tcgplayer", "amazon"] as const;
type Net = (typeof WATCH_NETWORKS)[number];

export interface WatchDay {
  day: string;
  /** Display cents (AUD) per network, tagged sales only. */
  cents: Record<Net, number>;
  orders: Record<Net, number>;
  gscClicks: number | null;
  gscImpr: number | null;
}

const zero = (): Record<Net, number> => ({ ebay: 0, tcgplayer: 0, amazon: 0 });

/** One row per watched site and day from..to (inclusive). A day with no data is a row of zeros (GSC: null). */
export function adWatchRows(
  sources: readonly Pick<SourceResult, "key" | "tags">[],
  gsc: Record<string, { days?: GscDay[] } | undefined>,
  from: string,
  to: string,
  display = "AUD",
): Record<string, WatchDay[]> {
  const out: Record<string, WatchDay[]> = {};
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  for (const s of WATCH_SITES) {
    const gscDays = new Map((gsc[s.host]?.days ?? []).map((g) => [g.d, g]));
    out[s.key] = days.map((day) => {
      const g = gscDays.get(day);
      return { day, cents: zero(), orders: zero(), gscClicks: g ? g.clicks : null, gscImpr: g ? g.impr : null };
    });
  }
  const index = new Map<string, string>();
  for (const s of WATCH_SITES) for (const t of s.tags) index.set(t, s.key);
  for (const src of sources) {
    if (!(WATCH_NETWORKS as readonly string[]).includes(src.key)) continue;
    const net = src.key as Net;
    for (const t of src.tags ?? []) {
      if (t.day < from || t.day > to) continue;
      const site = index.get(tagGroup(t.tag).key);
      if (!site) continue;
      const row = out[site][days.indexOf(t.day)];
      row.cents[net] += toDisplay(t.cents, t.currency, display);
      row.orders[net] += t.sales;
    }
  }
  return out;
}
