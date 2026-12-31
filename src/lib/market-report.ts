import { getMarketIndex, type MarketIndex } from "./market-index";
import { COUNTRY_LIST, type Country } from "./country";

// The monthly market report's figures (/market/report) and its free file (/market/report.csv): one reading of every market's index.
// The file holds index levels, percentage changes and counts only, never a price: a market's cheapest price can be a marketplace's,
// and those are not ours to give away (2026-12-29).

export type ReportMarket = { info: (typeof COUNTRY_LIST)[number]; idx: MarketIndex };

export async function loadMarketReport(): Promise<ReportMarket[]> {
  const read = await Promise.all(COUNTRY_LIST.map(async (info) => ({ info, idx: await getMarketIndex(info.code as Country).catch(() => null) })));
  return read.filter((r): r is ReportMarket => !!r.idx);
}

/** The newest day any market's index was read, or null with nothing to report. */
export function reportDay(markets: readonly ReportMarket[]): Date | null {
  const t = Math.max(0, ...markets.map((m) => m.idx.points[m.idx.points.length - 1]?.t ?? 0));
  return t ? new Date(t) : null;
}

export const longDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const moved = (n: number) => (Math.abs(n) < 0.05 ? "level" : `${n > 0 ? "up" : "down"} ${Math.abs(n).toFixed(1)}%`);

/** The report's first sentence, which is all an assistant's index keeps: the answer, the market and the day. */
export function reportLead(markets: readonly ReportMarket[], day: Date): string {
  const said = markets.filter((m) => m.idx.d30 != null).map((m) => `${moved(m.idx.d30!)} in ${m.info.place}`);
  if (!said.length) return `Riftbound single-card prices in every market we track, read on ${longDay(day)}.`;
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : said[0];
  return `Riftbound single-card prices are ${list} over the 30 days to ${longDay(day)}.`;
}

export function reportCsv(markets: readonly ReportMarket[], source: string): string {
  const n = (v: number | null) => (v == null ? "" : v.toFixed(1));
  const rows = markets.map(({ info, idx }) => {
    const last = idx.points[idx.points.length - 1]?.t;
    return [info.code, last ? new Date(last).toISOString().slice(0, 10) : "", idx.startDay, n(idx.latest), n(idx.d7), n(idx.d30), n(idx.d90),
      idx.stats.constituentCount, idx.stats.advancing, idx.stats.declining, source].join(",");
  });
  return ["market,read_on,index_100_on,index,change_7d_pct,change_30d_pct,change_90d_pct,cards_in_basket,cards_up_7d,cards_down_7d,source", ...rows].join("\n") + "\n";
}
