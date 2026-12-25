// Where the Gold tools' prepared files live (lib/gold-tools.ts), one per market, written by scripts/build-gold.ts after each
// import and committed with the price history. Server-only (fs).
import fs from "node:fs";
import path from "node:path";
import { PRICE_HISTORY_DIR } from "./price-history-store";
import { INSIGHTS_SUBDIR } from "./insights-file";
import { isGoldFile, type GoldFile } from "./gold-tools";

export const goldPath = (market: string, root = PRICE_HISTORY_DIR) => path.join(root, INSIGHTS_SUBDIR, `gold-${market}.json`);

const memo = new Map<string, GoldFile | null>();

/** One market's file, or null when there is none (the page then says the history is still being built). */
export function readGold(market: string): GoldFile | null {
  if (!/^[A-Z]{2}$/.test(market)) return null;
  if (memo.has(market)) return memo.get(market)!;
  let f: GoldFile | null = null;
  try {
    const j = JSON.parse(fs.readFileSync(goldPath(market), "utf8")) as unknown;
    f = isGoldFile(j) ? j : null;
  } catch {
    f = null;
  }
  memo.set(market, f);
  return f;
}
