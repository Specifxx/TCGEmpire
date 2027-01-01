// Builds Market Insights' prepared files (src/lib/insights-file.ts) from the store-only day files (src/lib/store-history.ts)
// and adds today's calls to the public call logs. refresh-prices.yml runs it right after record-store-history.ts; never fatal.
//   npx tsx scripts/build-insights.ts
import fs from "node:fs";
import path from "node:path";
import { readStoreSeries, STORE_CARDS_SUBDIR, STORE_SEALED_SUBDIR } from "../src/lib/store-history";
import {
  toHistory,
  setMinCents,
  signalsAt,
  backtest,
  marketIndex,
  recordCalls,
  scoreCalls,
  isCallLog,
  SIGNAL_KINDS,
  type SignalKind,
} from "../src/lib/insights";
import { marketMoves, movesPath } from "../src/lib/market-moves";
import { INSIGHT_KINDS, LIST_MAX, MIN_CENTS_BY_KIND, insightsPath, callsPath, type InsightsFile, type InsightRow, type MarketInsights } from "../src/lib/insights-file";

const MARKETS = ["US", "AU", "UK", "CA", "EU", "SG"];
const isoOf = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);

type CardInfo = { name: string; slug: string | null; thumb: string | null; set: string | null; num: string | null };
function cardInfo(): Map<string, CardInfo> {
  try {
    const cards = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "public", "cards.json"), "utf8")) as {
      id: string;
      name: string;
      slug: string | null;
      imageThumbUrl: string | null;
      setName: string | null;
      collectorNumber: string | null;
    }[];
    return new Map(cards.map((c) => [c.id, { name: c.name, slug: c.slug, thumb: c.imageThumbUrl, set: c.setName, num: c.collectorNumber }]));
  } catch {
    return new Map();
  }
}

function writeJson(file: string, body: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(body)}\n`);
  fs.renameSync(tmp, file);
}

try {
  const info = cardInfo();
  for (const kind of INSIGHT_KINDS) {
    setMinCents(MIN_CENTS_BY_KIND[kind]);
    const files = readStoreSeries(kind === "cards" ? STORE_CARDS_SUBDIR : STORE_SEALED_SUBDIR);
    // The market report's figures (/market/report): each market's own shops, from the same day files.
    const moves = kind === "cards" ? marketMoves(files, info, MARKETS) : null;
    if (moves) writeJson(movesPath(), moves);
    const h = toHistory(files);
    if (!h) {
      console.log(`Insights ${kind}: no store history.`);
      continue;
    }
    let prev = null;
    try {
      const x = JSON.parse(fs.readFileSync(callsPath(kind), "utf8"));
      if (isCallLog(x)) prev = x;
    } catch {
      /* first run */
    }
    const log = recordCalls(prev, h, MARKETS);
    writeJson(callsPath(kind), log);

    const markets: Record<string, MarketInsights> = {};
    for (const m of MARKETS) {
      const sigs = signalsAt(h, m);
      const lists = {} as Record<SignalKind, InsightRow[]>;
      const counts = {} as Record<SignalKind, number>;
      for (const k of SIGNAL_KINDS) {
        const all = sigs.filter((s) => s.kind === k && (kind === "sealed" || info.has(s.slug)));
        counts[k] = all.length;
        lists[k] = all.slice(0, LIST_MAX).map((s) => ({
          id: s.slug,
          now: s.now,
          before: s.before,
          pct: s.pct,
          stores: s.stores,
          storesBefore: s.storesBefore,
          ...(kind === "cards" ? info.get(s.slug) : {}),
        }));
      }
      markets[m] = { counts, lists, test: backtest(h, m), index: marketIndex(h, m), calls: scoreCalls(log, h, m) };
    }
    const file: InsightsFile = { v: 1, kind, built: new Date().toISOString(), since: isoOf(h.since), through: isoOf(h.through), days: h.through - h.since + 1, markets };
    writeJson(insightsPath(kind), file);
    console.log(`Insights ${kind}: ${file.days} days to ${file.through}; US dip/thin/spike ${SIGNAL_KINDS.map((k) => markets.US?.counts[k] ?? 0).join("/")}; ${log.calls.length} calls logged.`);
  }
} catch (e) {
  console.warn("Insights: not built:", e);
}
