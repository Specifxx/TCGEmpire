// The free public price file, /prices.json, in the shape the sister sites have had since 8 Nov 2026 (TCG Prices, Dex, MTG, OP):
// each card's cheapest in-stock price per market, free to reuse with a visible link (DECISIONS.md, 2026-12-28).
//
// It reads the STORE-ONLY day file (lib/store-history.ts), never /api/v1/cards.json's series: that one takes the cheapest row of any
// retailer, TCGplayer and eBay included, and their terms do not let us hand their prices on.
import fs from "node:fs";
import path from "node:path";
import { cardHref } from "./card-url";
import { COUNTRIES, type Country } from "./country";
import { PRICE_HISTORY_DIR } from "./price-history-store";
import { SITE_URL } from "./site";
import { STORE_CARDS_SUBDIR, type StoreDayFile } from "./store-history";

export interface PriceFileCard {
  id: string;
  slug: string | null;
  name: string;
  setCode: string;
  setName: string;
  collectorNumber: string;
}

export interface PriceFile {
  version: 1;
  source: string;
  home: string;
  licence: string;
  attribution: { text: string; url: string; html: string };
  generatedAt: string;
  /** The day the prices were read (Sydney). */
  pricesOn: string;
  /** market code to ISO 4217 currency */
  currency: Record<string, string>;
  products: { id: string; kind: "card"; name: string; set: string; number: string; prices: Record<string, { cents: number; url: string }> }[];
}

/** Pure: the file from one store-only day and the card list. A card no store has in stock is left out. */
export function priceFileFrom(day: StoreDayFile, cards: readonly PriceFileCard[], now: Date): PriceFile {
  const products: PriceFile["products"] = [];
  for (const c of cards) {
    const lows = day.prices[c.id];
    if (!lows) continue;
    const url = `${SITE_URL}${cardHref(c)}`;
    products.push({
      // The slug, not the database id: it is the card's address and never changes.
      id: c.slug ?? c.id,
      kind: "card",
      name: c.name,
      set: c.setName,
      number: `${c.setCode} ${c.collectorNumber}`,
      prices: Object.fromEntries(Object.entries(lows).map(([m, [cents]]) => [m, { cents, url }])),
    });
  }
  products.sort((a, b) => a.name.localeCompare(b.name) || a.number.localeCompare(b.number));
  return {
    version: 1,
    source: "RiftCompare",
    home: SITE_URL,
    licence: `Free for any use, including commercial, if you show a visible link to ${SITE_URL} wherever the prices appear.`,
    attribution: { text: "Prices from RiftCompare", url: SITE_URL, html: `<a href="${SITE_URL}">Prices from RiftCompare</a>` },
    generatedAt: now.toISOString(),
    pricesOn: day.day,
    currency: Object.fromEntries((Object.keys(COUNTRIES) as Country[]).map((m) => [m, COUNTRIES[m].currency])),
    products,
  };
}

/** Reads the newest store-only day and the exported card list. Build time only: neither is in a function's bundle. */
export function buildPriceFile(now = new Date(), historyDir = PRICE_HISTORY_DIR, publicDir = path.join(process.cwd(), "data", "public")): PriceFile {
  const dir = path.join(historyDir, STORE_CARDS_SUBDIR);
  const newest = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().at(-1);
  if (!newest) throw new Error(`prices.json: no store-only day file in ${dir}`);
  const day = JSON.parse(fs.readFileSync(path.join(dir, newest), "utf8")) as StoreDayFile;
  const cards = JSON.parse(fs.readFileSync(path.join(publicDir, "cards.json"), "utf8")) as PriceFileCard[];
  return priceFileFrom(day, cards, now);
}
