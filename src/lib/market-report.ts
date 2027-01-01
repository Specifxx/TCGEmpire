import { COUNTRY_LIST } from "./country";
import { readMarketMoves, type MarketMoves, type MovesFile } from "./market-moves";

// The monthly market report's figures (/market/report) and its free file (/market/report.csv): each market's own independent shops
// (lib/market-moves.ts). The file holds percentage changes and counts only, never a price.

export type ReportMarket = { info: (typeof COUNTRY_LIST)[number]; moves: MarketMoves };
export type MarketReport = { day: Date; markets: ReportMarket[] };

/** Every market with enough cards to speak for it, or null with nothing to report. */
export function loadMarketReport(file: MovesFile | null = readMarketMoves()): MarketReport | null {
  const markets = COUNTRY_LIST.flatMap((info) => {
    const moves = file?.markets[info.code];
    return moves && (moves.d30 || moves.d7) ? [{ info, moves }] : [];
  });
  return file && markets.length ? { day: new Date(`${file.through}T00:00:00Z`), markets } : null;
}

export const longDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const moved = (n: number) => (n === 0 ? "level" : `${n > 0 ? "up" : "down"} ${Math.abs(n).toFixed(1)}%`);

/** The report's first sentence, which is all an assistant's index keeps: the answer, the market and the day. */
export function reportLead({ markets, day }: MarketReport): string {
  const said = markets.flatMap((m) => (m.moves.d30 ? [`${moved(m.moves.d30.pct)} in ${m.info.place}`] : []));
  if (!said.length) return `Riftbound single-card prices in every market we track, read on ${longDay(day)}.`;
  const list = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : said[0];
  return `The typical Riftbound single card is ${list} over the 30 days to ${longDay(day)}, at independent card shops.`;
}

export function reportCsv({ markets, day }: MarketReport, source: string): string {
  const iso = day.toISOString().slice(0, 10);
  const rows = markets.map(({ info, moves: { d7, d30 } }) =>
    [info.code, iso, d7?.pct.toFixed(1) ?? "", d30?.pct.toFixed(1) ?? "", d30?.cards ?? "", d30?.up ?? "", d30?.down ?? "", source].join(","),
  );
  return ["market,read_on,median_change_7d_pct,median_change_30d_pct,cards_compared_30d,cards_up_30d,cards_down_30d,source", ...rows].join("\n") + "\n";
}
