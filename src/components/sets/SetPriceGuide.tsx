import type { CSSProperties } from "react";
import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { rarityInfo } from "@/lib/constants";
import type { SetPriceGuideRow } from "@/lib/set-price-guide";
import { ChecklistButton } from "./ChecklistButton";

// Server-rendered price list for every card in a set, dearest first, under
// the H2 "Riftbound {Set} price guide" (#price-guide). See lib/set-price-guide.ts.
// On a phone a row is two lines (.sg-t in globals.css): the name over the rarity,
// the price over the number of stores. A 480px table cut the prices at the edge.
export function SetPriceGuide({
  setName,
  rows,
  currency,
  adjective,
  ticks = false,
}: {
  setName: string;
  rows: SetPriceGuideRow[];
  currency: string;
  adjective: string;
  /** Mark the tbody so SetTickLayer (components/SetOwned.tsx) can portal a tick into each row on the client (a released set). */
  ticks?: boolean;
}) {
  if (!rows.length) return null;
  const priced = rows.filter((r) => r.priceCents != null).length;
  return (
    <section id="price-guide" aria-labelledby="price-guide-h" className="card-surface scroll-mt-header overflow-hidden">
      <div className="p-4 sm:p-5">
        <h2 id="price-guide-h" className="text-xl font-extrabold text-white">
          Riftbound {setName} price guide
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          All {rows.length} {setName} cards, most expensive first — the cheapest in-stock price we track in {currency},
          from {adjective} stores or eBay ({priced} with a live price today). Updated twice a day.
        </p>
        <ChecklistButton setName={setName} rows={rows} />
      </div>
      <div className="max-h-[70vh] overflow-auto">
        <table className="sg-t w-full text-left text-sm">
          <thead className="sticky top-0 border-y border-ink-800 bg-ink-900 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-2 font-semibold">Card</th>
              <th scope="col" className="px-3 py-2 font-semibold">Rarity</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Cheapest</th>
              <th scope="col" className="px-4 py-2 text-right font-semibold">Stores</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800" {...(ticks ? { "data-tick-rows": "" } : {})}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-1.5">
                  <Link href={cardHref(r)} className="text-slate-100 hover:text-brand-300 hover:underline">
                    {r.name}
                  </Link>{" "}
                  <span className="num text-xs text-slate-500">{r.collectorNumber}</span>
                </td>
                {/* --data-ink, not `color`, so the light theme can darken it (globals.css .data-ink): the raw rarity hexes
                    read 2.0-3.9:1 on the light theme's white row (measured 2026-11-14). */}
                <td className="data-ink whitespace-nowrap px-3 py-1.5" style={{ "--data-ink": rarityInfo(r.rarity).color } as CSSProperties}>
                  {rarityInfo(r.rarity).label}
                </td>
                <td className="num whitespace-nowrap px-3 py-1.5 text-right font-semibold text-white">
                  {r.priceCents != null ? formatMoney(r.priceCents, currency) : <span className="font-normal text-slate-600">—</span>}
                </td>
                {/* The count sits in its own span: SetTickLayer (components/SetOwned.tsx)
                    appends the owned tick to this cell, and React rewrites a cell whose
                    only child is text with textContent when the number changes (the
                    visitor's market landing, 2026-11-05), which would drop the tick. */}
                <td className="num px-4 py-1.5 text-right text-slate-300">
                  <span className={r.stores === 1 ? "sg-1" : r.stores ? "sg-n" : undefined}>{r.stores || "—"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* The site-wide guide (2026-10-02): every set's cards in one sortable,
          filterable table. The set-scoped "<set> price guide" stays here. */}
      <p className="border-t border-ink-800 px-4 py-3 text-sm sm:px-5">
        <Link href="/price-guide" className="tap-link font-semibold text-brand-400 hover:underline">
          Every set in one price guide →
        </Link>
      </p>
    </section>
  );
}
