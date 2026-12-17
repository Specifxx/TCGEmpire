// Market Insights' prepared files (data/price-history/insights/, DECISIONS.md 2026-12-17 "Market Insights on Rift"):
// scripts/build-insights.ts reads the store-only day files once per import and writes, per kind (singles, sealed), each
// market's signals, back-test, typical move and scored call log. The page reads only these small files, never the
// day files themselves (those stay out of every function bundle, next.config.js). Server-only (fs).
import fs from "node:fs";
import path from "node:path";
import { PRICE_HISTORY_DIR } from "./price-history-store";
import type { Backtest, SignalKind, Tally } from "./insights";

export const INSIGHTS_SUBDIR = "insights";
export const INSIGHT_KINDS = ["cards", "sealed"] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];
/** Rows kept per signal per market. Free visitors see the first FREE_ROWS (components/InsightsGate.tsx). */
export const LIST_MAX = 24;
/** Cheapest-price floor per kind, in the market's own currency (cents). */
export const MIN_CENTS_BY_KIND: Record<InsightKind, number> = { cards: 500, sealed: 1000 };

export interface InsightRow {
  id: string;
  now: number;
  before: number;
  pct: number;
  stores: number;
  storesBefore: number;
  /** Cards only, from the public snapshot: the page needs no database read for them. */
  name?: string;
  slug?: string | null;
  thumb?: string | null;
  set?: string | null;
  num?: string | null;
}

export interface MarketInsights {
  counts: Record<SignalKind, number>;
  lists: Record<SignalKind, InsightRow[]>;
  test: Backtest;
  index: { day: number; pct: number; n: number }[];
  calls: { open: number; by: Record<SignalKind, Tally> };
}

export interface InsightsFile {
  v: 1;
  kind: InsightKind;
  built: string;
  /** First and last Sydney day of the store history read, and how many days it spans. */
  since: string;
  through: string;
  days: number;
  markets: Record<string, MarketInsights>;
}

export const insightsPath = (kind: InsightKind, root = PRICE_HISTORY_DIR) => path.join(root, INSIGHTS_SUBDIR, `${kind}.json`);
export const callsPath = (kind: InsightKind, root = PRICE_HISTORY_DIR) => path.join(root, INSIGHTS_SUBDIR, `calls-${kind}.json`);

/** The prepared file for a kind, or null when it is missing or unreadable (the page then says so). */
export function readInsights(kind: InsightKind, root = PRICE_HISTORY_DIR): InsightsFile | null {
  try {
    const f = JSON.parse(fs.readFileSync(insightsPath(kind, root), "utf8")) as InsightsFile;
    return f && f.v === 1 && f.markets ? f : null;
  } catch {
    return null;
  }
}
