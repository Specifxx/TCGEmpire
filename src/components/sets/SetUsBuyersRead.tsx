import Link from "next/link";
import { OutboundLink } from "@/components/OutboundLink";
import { buyButtonClass } from "@/components/CardMarketSection";
import { affiliateUrl } from "@/lib/affiliate";
import { cardHref } from "@/lib/card-url";
import type { UsSetRead } from "@/lib/set-us-read";

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const checked = (h: number | null) => (h == null ? "" : h < 1 ? "checked within the hour" : `checked ${h}h ago`);

/**
 * A released set's US buyer's read (lib/set-us-read.ts): box vs MSRP, the cheapest US stores, the chase cards and one
 * verdict, every figure from our own US prices. In the server HTML for every visitor, and it says it is the US.
 */
export function SetUsBuyersRead({ setName, read }: { setName: string; read: UsSetRead }) {
  if (!read.box && !read.chase.length) return null;
  return (
    <section aria-labelledby="set-us-read-h" className="card-surface p-5 sm:p-6" data-set-us-read>
      <h2 id="set-us-read-h" className="text-xl font-extrabold text-white">
        Buying {setName} in the US: box price vs MSRP
      </h2>
      <p className="mt-2 max-w-3xl text-sm font-semibold leading-relaxed text-slate-200">{read.verdict}</p>

      {read.box && (
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="min-w-0 rounded-lg border border-ink-700 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Cheapest US box</dt>
            <dd className="num mt-1 text-xl font-extrabold text-white">{money(read.box.priceCents)}</dd>
            <dd className="text-xs text-slate-400">
              {read.box.openStores} US {read.box.openStores === 1 ? "store" : "stores"} in stock
            </dd>
          </div>
          <div className="min-w-0 rounded-lg border border-ink-700 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">US MSRP</dt>
            <dd className="num mt-1 text-xl font-extrabold text-white">{read.box.msrpCents ? money(read.box.msrpCents) : "Not published"}</dd>
            {read.box.overMsrpPct != null && (
              <dd className="text-xs text-slate-400">
                {read.box.overMsrpPct === 0
                  ? "At MSRP"
                  : read.box.overMsrpPct < 0
                    ? `${-read.box.overMsrpPct}% under MSRP`
                    : `${read.box.overMsrpPct}% over MSRP`}
              </dd>
            )}
          </div>
          <div className="col-span-2 min-w-0 rounded-lg border border-ink-700 p-3 sm:col-span-1">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Every store, every market</dt>
            <dd className="mt-1 text-sm">
              <Link href={`/sealed/${read.box.slug}`} prefetch={false} className="font-semibold text-brand-400 hover:underline">
                {read.box.name} prices →
              </Link>
            </dd>
          </div>
        </dl>
      )}

      {read.stores.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-slate-300">Cheapest US stores for a box</h3>
          <ul className="mt-2 divide-y divide-ink-800">
            {read.stores.map((s, i) => (
              <li key={s.retailer} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-white">{s.retailerName}</span>
                  <span className="block text-xs text-slate-400">
                    {i === 0 ? "Cheapest" : `${money(s.priceCents - read.stores[0].priceCents)} more than the cheapest`}
                    {s.checkedHoursAgo != null && <> · {checked(s.checkedHoursAgo)}</>}
                  </span>
                </span>
                <span className="num font-bold text-white">{money(s.priceCents)}</span>
                <OutboundLink
                  href={affiliateUrl(s.url, s.retailer, "/sets")}
                  retailer={s.retailer}
                  country="US"
                  kind="sealed"
                  pageType="set"
                  surface="table"
                  inStock
                  positionInList={i + 1}
                  price={s.priceCents / 100}
                  cheapestPrice={read.stores[0].priceCents / 100}
                  className={`${buyButtonClass(s.retailer)} shrink-0 justify-center`}
                >
                  Buy →
                </OutboundLink>
              </li>
            ))}
          </ul>
        </>
      )}

      {read.chase.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-bold uppercase tracking-wide text-slate-300">{setName} chase cards, cheapest US price</h3>
          <ol className="mt-2 divide-y divide-ink-800">
            {read.chase.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <Link href={cardHref(c)} prefetch={false} className="min-w-0 flex-1 truncate font-semibold text-white hover:text-brand-400">
                  {c.name}
                </Link>
                <span className="text-xs text-slate-400">
                  {c.stores} {c.stores === 1 ? "store" : "stores"}
                </span>
                <span className="num font-bold text-white">{money(c.priceCents)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="mt-4 text-xs text-slate-500">
        Item prices in US$, before postage, from the stores we read twice a day. MSRP is the publisher&apos;s US list price where one
        is published.
      </p>
    </section>
  );
}
