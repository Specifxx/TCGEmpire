# RiftCompare price history

The public price history behind the charts, movers, records and the RiftCompare
Index on [riftcompare.com](https://riftcompare.com). One file per Sydney calendar
day; the site reads these files directly (`src/lib/price-history-store.ts`).

## `cards/YYYY-MM-DD.json`

```json
{
  "day": "2026-10-03",
  "currency": "USD",
  "basis": "Cheapest in-stock price for the card across the AU, US, UK and SG markets on this Sydney calendar day, converted to US cents.",
  "prices": { "<card id>": 3000 }
}
```

`prices` maps a card's id to its cheapest in-stock price that day, in US cents.
Daily from 2026-10-03; earlier days are whatever the database held when it was
exported (daily until late August 2026, then about weekly).

On 2026-12-23 one correction took 2,731 wrong points out of 145 of these files and
changed nothing else (`scripts/correct-card-history.ts`): metal prize cards at a
shop's filler price, promos at the ordinary card's price, and chase cards at another
printing's price. The rules that refuse such prices at the import are in
`src/lib/price-sanity.ts`, `src/lib/metal-cards.ts` and `src/lib/ebay.ts`.

## `tcg-market/YYYY-MM-DD.json`

The same shape as `cards/`: `prices` maps a card's id to TCGplayer's US market price that day (recent sales, its own
TCGplayer product), in US cents. Daily from 2026-11-19; the dashed line on each card's price history chart.

## `sealed/YYYY-MM-DD.json`

```json
{
  "day": "2026-10-03",
  "basis": "Cheapest in-stock price for the sealed product group in each market on this Sydney calendar day, in that market's own currency (cents).",
  "prices": { "<product group>": { "AU": 29900, "US": 14999 } }
}
```

Files are written by the price import (`.github/workflows/refresh-prices.yml`)
and only ever rewritten by a later run on the same day.

## `graded/YYYY-MM-DD.json`

```json
{
  "day": "2026-10-09",
  "currency": "USD",
  "basis": "Cheapest live eBay listing for each grader and grade of the card (PSA 10, BGS 9.5, ...) across the markets searched that day, converted to US cents. Keyed by card id, then by grade.",
  "prices": { "<card id>": { "PSA 10": 48000, "BGS 9.5": 39500 } }
}
```

Graded slabs, from 2026-10-09. Only cards worth searching on eBay are covered,
and the UK, Singapore and EU markets are searched every third day.


## `store-cards/YYYY-MM-DD.json` and `store-sealed/YYYY-MM-DD.json`

Independent stores only (`src/lib/store-history.ts`): per card id (or sealed group key) and market, `[cents, stores]`, the
cheapest in-stock price at independent stores in that market's own currency and how many independent stores had it in stock.
TCGplayer, eBay, Amazon, Cardmarket and CardTrader rows are left out. Daily from 2026-10-09 (rebuilt from the git history of
`data/public/`); raw daily minima, so smooth or flag one-day glitches when reading.
