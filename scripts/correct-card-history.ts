/**
 * Take wrong points out of the public card price history (2026-12-23).
 *
 * WHY: a day's point is the cheapest price the import held that day, so a price
 * the import should have refused is still in the chart after the rule that
 * refuses it. Three kinds were left behind, and each has its rule now:
 *   1. a metal prize card at a shop's filler price ("US$0.50", lib/price-sanity.ts).
 *      The market records page led with "Ahri Metal Best Of now US$90, peak US$4,274";
 *   2. a promo at the ordinary card's price, from before eBay and shop titles were
 *      told apart by the word promo (Heimerdinger's US$380 promo at 24 cents);
 *   3. another printing's price on a chase card or promo, on a day TCGplayer's market
 *      price for the card is recorded: under a quarter of it, which no shop's price may
 *      be either (Riven's signature print, US$998, at US$17.73 for twelve days).
 *
 * WHAT: removes points and nothing else. No point is moved, filled in or invented,
 * and a line with a gap is what the chart draws for a day without a price. Safe to
 * run again: a second run finds nothing.
 *
 *   npx tsx scripts/correct-card-history.ts            what it would take out
 *   npx tsx scripts/correct-card-history.ts --write    take it out
 */
import fs from "node:fs";
import path from "node:path";
import { metalKindOf } from "../src/lib/metal-cards";
import { METAL_REF_USD_CENTS, TOO_CHEAP_SHARE } from "../src/lib/price-sanity";
import { CARD_HISTORY_SUBDIR, historyDays, PRICE_HISTORY_DIR, TCG_MARKET_HISTORY_SUBDIR, writeCardHistoryDay } from "../src/lib/price-history-store";

type Card = { id: string; slug: string; setCode: string; collectorNumber: string; isPromo: boolean; tags?: string | null };
type DayFile = { prices: Record<string, number> };
type Rule = "metal card at a filler price" | "promo at the ordinary card's price" | "under a quarter of TCGplayer's market that day";

/** Nothing lies between US$167 and US$719 on any metal card's line, so half the reference price parts them cleanly. */
const METAL_FLOOR = METAL_REF_USD_CENTS / 2;
/** What a promo must be worth for rule 2 to judge it. */
const MIN_TWIN_MARKET = 2_00;
/**
 * And a card for rule 3. The bar is high for an ordinary number because its price can
 * really fall that fast: Unleashed's alternate runes went from about US$12 to US$1 in the
 * first ten days of December, and TCGplayer's market price took two weeks to follow.
 */
const minMarket = (card: Card) => (card.isPromo ? 10_00 : 100_00);

const read = (sub: string, day: string) => (JSON.parse(fs.readFileSync(path.join(PRICE_HISTORY_DIR, sub, `${day}.json`), "utf8")) as DayFile).prices;
const cards = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "public", "cards.json"), "utf8")) as Card[];
const byId = new Map(cards.map((c) => [c.id, c]));
const numberKey = (c: Card) => `${c.setCode}|${c.collectorNumber}`;
const ordinary = new Map(cards.filter((c) => !c.isPromo).map((c) => [numberKey(c), c.id]));

const market = new Map(historyDays(TCG_MARKET_HISTORY_SUBDIR).map((day) => [day, read(TCG_MARKET_HISTORY_SUBDIR, day)]));
const lowestMarket = new Map<string, number>();
for (const prices of market.values()) for (const [id, cents] of Object.entries(prices)) lowestMarket.set(id, Math.min(cents, lowestMarket.get(id) ?? Infinity));

function wrong(card: Card, cents: number, day: string, prices: Record<string, number>): Rule | null {
  if (metalKindOf(card.tags)) return cents < METAL_FLOOR ? "metal card at a filler price" : null;
  const lowest = lowestMarket.get(card.id) ?? 0;
  const twin = card.isPromo ? prices[ordinary.get(numberKey(card)) ?? ""] : undefined;
  if (twin && lowest >= MIN_TWIN_MARKET && cents < lowest * TOO_CHEAP_SHARE && cents <= twin * 2) return "promo at the ordinary card's price";
  const that = market.get(day)?.[card.id] ?? 0;
  return that >= minMarket(card) && cents < that * TOO_CHEAP_SHARE ? "under a quarter of TCGplayer's market that day" : null;
}

const write = process.argv.includes("--write");
const taken = new Map<Rule, { points: number; cards: Set<string> }>();
let files = 0;
for (const day of historyDays(CARD_HISTORY_SUBDIR)) {
  const prices = read(CARD_HISTORY_SUBDIR, day);
  const kept = Object.entries(prices).filter(([id, cents]) => {
    const card = byId.get(id);
    const rule = card ? wrong(card, cents, day, prices) : null;
    if (!rule) return true;
    const t = taken.get(rule) ?? taken.set(rule, { points: 0, cards: new Set() }).get(rule)!;
    t.points++;
    t.cards.add(card!.slug);
    return false;
  });
  if (kept.length === Object.keys(prices).length) continue;
  files++;
  if (write) writeCardHistoryDay(new Date(`${day}T00:00:00.000Z`), kept);
}
for (const [rule, t] of taken) console.log(`${rule}: ${t.points} points on ${t.cards.size} cards`);
console.log(`${files} day files ${write ? "corrected" : "would change; add --write to correct them"}.`);
