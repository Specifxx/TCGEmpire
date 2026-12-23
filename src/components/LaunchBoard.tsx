import type { SealedGroup } from "@/lib/sealed-import";
import { offerStock } from "@/lib/sealed-offers";
import { formatMoney } from "@/lib/format";
import { productAnchor } from "./PreorderPriceTable";

// The launch-day board (2026-12-21, launch fortnight): for each sealed product of
// a set that just released, how many tracked stores have it IN STOCK, how many
// are SOLD OUT, and whether the cheapest in-stock price is at MSRP or above it.
// Every number is the last price run's (real stores only: never an eBay row or
// TCGplayer's market-price reference), and the board says when that run read
// them. It renders nothing new on its own: it is a summary of the price table
// under it, in the order buyers ask ("can I get a box at retail today?").
//
// On a phone a row is the product with its stock line and its MSRP under the
// name, and the price at the right (2026-12-23): as a table 520 px wide the
// price and the MSRP lay beyond the screen's edge. A new column needs a place
// in both (tests/launch-fortnight.test.ts).

// lib/sealed-watch.ts isRealSealedStore, copied so this component never imports the database module.
const isRealSealedStore = (retailer: string) => !/^ebay(_|$)/i.test(retailer) && retailer.toLowerCase() !== "tcgplayer";

export interface LaunchBoardRow {
  groupKey: string;
  name: string;
  inStock: number;
  soldOut: number;
  lowestCents: number | null;
  msrpCents: number | null;
}

/** Board rows from a set's sealed groups (one market). Pure. */
export function launchBoardRows(groups: SealedGroup[], now: number = Date.now()): { rows: LaunchBoardRow[]; checkedAt: number | null } {
  let checkedAt: number | null = null;
  const rows = groups.map((g) => {
    let inStock = 0;
    let soldOut = 0;
    let lowest: number | null = null;
    for (const l of g.listings) {
      if (!isRealSealedStore(l.retailer)) continue;
      const seen = Date.parse(l.lastSeen);
      if (Number.isFinite(seen)) checkedAt = Math.max(checkedAt ?? 0, seen);
      const s = offerStock(l, now);
      if (s === "open") {
        inStock++;
        lowest = lowest == null ? l.priceCents : Math.min(lowest, l.priceCents);
      } else if (s === "soldout") soldOut++;
    }
    return { groupKey: g.groupKey, name: g.name, inStock, soldOut, lowestCents: lowest, msrpCents: g.msrpCents };
  });
  return { rows: rows.filter((r) => r.inStock + r.soldOut > 0), checkedAt };
}

/** "In stock at 5 stores · 2 sold out": a row's stock in words, the phone's line under the name. Pure. */
export function stockLine(r: Pick<LaunchBoardRow, "inStock" | "soldOut">): string {
  if (!r.inStock) return `Sold out at ${r.soldOut === 1 ? "the one store that lists it" : `all ${r.soldOut} stores`}`;
  return `In stock at ${r.inStock} ${r.inStock === 1 ? "store" : "stores"}${r.soldOut ? ` · ${r.soldOut} sold out` : ""}`;
}

function Status({ r, currency }: { r: LaunchBoardRow; currency: string }) {
  if (r.lowestCents == null) return <span className="chip bg-red-500/15 font-semibold text-red-300">Sold out everywhere</span>;
  if (r.msrpCents == null) return <span className="chip bg-white/5 text-slate-400">No MSRP published here</span>;
  const pct = ((r.lowestCents - r.msrpCents) / r.msrpCents) * 100;
  if (r.lowestCents <= Math.round(r.msrpCents * 1.02)) {
    return <span className="chip bg-emerald-500/15 font-semibold text-emerald-400">At or under MSRP ({formatMoney(r.msrpCents, currency)})</span>;
  }
  return (
    <span className="chip bg-amber-500/15 font-semibold text-amber-300">
      {Math.round(pct)}% above MSRP ({formatMoney(r.msrpCents, currency)})
    </span>
  );
}

export function LaunchBoard({
  setName,
  groups,
  currency,
  place,
  className = "",
}: {
  setName: string;
  groups: SealedGroup[];
  currency: string;
  place: string;
  className?: string;
}) {
  const { rows, checkedAt } = launchBoardRows(groups);
  if (!rows.length) return null;
  const checked = checkedAt
    ? new Date(checkedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"
    : null;
  return (
    <section id="launch-board" data-launch-board className={`card-surface p-5 sm:p-6 ${className}`}>
      <h2 className="text-xl font-extrabold text-white">{setName} launch board: who has stock in {place}</h2>
      <p className="mt-1 text-sm text-slate-400">
        In stock, sold out and MSRP for every product, from our last price run{checked ? ` (${checked})` : ""}. It refreshes
        with every run; stock moves fast at launch, so check the store before you pay.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-[11px] uppercase tracking-wide text-slate-400">
              <th className="py-2 pr-3 font-semibold">Product</th>
              <th className="hidden py-2 pr-3 font-semibold sm:table-cell">In stock</th>
              <th className="hidden py-2 pr-3 font-semibold sm:table-cell">Sold out</th>
              <th className="py-2 text-right font-semibold sm:pr-3 sm:text-left">Cheapest</th>
              <th className="hidden py-2 font-semibold sm:table-cell">vs MSRP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.groupKey} className="border-b border-white/5">
                <td className="py-2 pr-3">
                  <a href={`#${productAnchor(r)}`} className="font-semibold text-white hover:underline">
                    {r.name}
                  </a>
                  <p className="mt-0.5 text-xs text-slate-400 sm:hidden">{stockLine(r)}</p>
                  {r.lowestCents != null && (
                    <p className="mt-1.5 sm:hidden">
                      <Status r={r} currency={currency} />
                    </p>
                  )}
                </td>
                <td className="num hidden py-2 pr-3 text-emerald-400 sm:table-cell">{r.inStock} {r.inStock === 1 ? "store" : "stores"}</td>
                <td className="num hidden py-2 pr-3 text-slate-400 sm:table-cell">{r.soldOut}</td>
                <td className="num whitespace-nowrap py-2 text-right align-top font-bold text-white sm:pr-3 sm:text-left">
                  {r.lowestCents != null ? (
                    formatMoney(r.lowestCents, currency)
                  ) : (
                    <>
                      <span className="font-semibold text-slate-400 sm:hidden">Sold out</span>
                      <span className="hidden sm:inline">—</span>
                    </>
                  )}
                </td>
                <td className="hidden py-2 sm:table-cell">
                  <Status r={r} currency={currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
