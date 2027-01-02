"use client";

// The sale pages' ONE deal list (lib/sale-deals.ts; owner's review, 2026-11-24): /black-friday, /cyber-monday and, since 2026-12-23,
// /boxing-day, /january-sales and /lunar-new-year. The server renders it with the default filters, so the first screen of the HTML
// already holds deal rows; the toggle, filters and sort then run in the browser over the same rows (no request). Every row: a photo on
// a white tile, the name, a discount badge, today's price with the reference price struck through, "checked N h ago" (flagged past 12
// hours), the store's buy button (primary) and an eBay text link (secondary); from md up also the product type, from lg up a 30-day sparkline.
// ON A PHONE A ROW IS TWO LINES HIGH (2026-12-23): photo, name and price side by side, then the button. The tabs scroll sideways and
// the filters share one line, so deals stand on the first screen. After the fifth row, one slim bar of alerts (Discord, Telegram).
// Buy clicks carry the buy-click beacon's data-* attributes, surface "bf_list".
import { buyButtonClass } from "@/lib/buy-button-class";
import Link from "next/link";
import { useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { formatMoney } from "@/lib/format";
import { dropDate } from "@/lib/real-drops";
import { OutboundLink } from "@/components/OutboundLink";
import { applyFilters, basisOn, DEFAULT_FILTERS, isStale, PRICE_BANDS, sortOf, sparkPath, typesOf, type SaleBasis, type SaleDealRow, type SaleFilters, type SaleView } from "@/lib/sale-deals";

const PAGE = 20;
const ALERT_AFTER = 5;
const BASES = ["typical", "median", "msrp"] as const;

const TAB: Record<SaleView, string> = {
  all: "All deals",
  typical: "Biggest price drops",
  median: "Under other stores today",
  msrp: "Under MSRP",
};

const REFERENCE: Record<SaleBasis, { name: string; tip: string }> = {
  typical: {
    name: "30-day typical",
    tip: "Against the product's own typical price: the median of its cheapest in-stock price in your market on each of the last 30 days we recorded (two weeks of records at least; a day far under the rest is left out as a wrong listing).",
  },
  median: {
    name: "median store",
    tip: "Against the middle price of the stores that have it open in your market today (three or more stores, at least 10% under, never half: that is a wrong listing).",
  },
  msrp: {
    name: "MSRP",
    tip: "Against its MSRP in your market: at least 5% under.",
  },
};

function ago(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (!Number.isFinite(m)) return "";
  if (m < 2) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)} days ago`;
}

export function SaleDeals({ rows, country, currency, page, discordHref, telegramHref }: { rows: SaleDealRow[]; country: string; currency: string; page: string; discordHref: string | null; telegramHref: string }) {
  const [f, setF] = useState<SaleFilters>(DEFAULT_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(() => applyFilters(rows, f), [rows, f]);
  const types = useMemo(() => typesOf(rows, f.basis), [rows, f.basis]);
  const fmt = (c: number) => formatMoney(c, currency);
  const set = (patch: Partial<SaleFilters>) => {
    setF((x) => ({ ...x, ...patch }));
    setShown(PAGE);
    trackEvent("bf_filter", { page, key: Object.keys(patch)[0] ?? "", value: String(Object.values(patch)[0] ?? "") });
  };
  const count = (view: SaleView) => (view === "all" ? rows.length : rows.filter((r) => r[view]).length);
  const measured = BASES.filter((b) => count(b) > 0);
  // One way of measuring only: "All deals" would be the same list twice.
  const views: SaleView[] = measured.length > 1 ? ["all", ...measured] : [];
  // On a phone the filters share one line, each about as wide as its own first words.
  const sel = "min-h-11 min-w-0 grow rounded-lg border border-ink-700 bg-ink-900 px-1.5 text-sm text-slate-200 md:grow-0 md:basis-auto md:px-2.5";

  return (
    <div>
      {views.length > 0 ? (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
          <div role="tablist" aria-label="Compare against" className="inline-flex whitespace-nowrap rounded-xl border border-ink-700 p-1">
            {views.map((v) => (
              <button
                key={v}
                role="tab"
                type="button"
                aria-selected={f.basis === v}
                onClick={() => set({ basis: v, sort: f.sort === "price" ? "price" : sortOf(v) })}
                className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${f.basis === v ? "bg-brand-500 text-white" : "text-slate-400 hover:text-white"}`}
              >
                {TAB[v]} <span className="font-normal tabular-nums opacity-80">({count(v)})</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        measured.length > 0 && <p className="text-sm font-semibold">{TAB[measured[0]]}</p>
      )}

      <div className="mt-3 flex gap-1.5 md:flex-wrap md:items-center md:gap-2" aria-label="Filter and sort the deals">
        {types.length > 1 && (
          <select aria-label="Product type" className={`${sel} basis-24`} value={f.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        )}
        <select aria-label="Price" className={`${sel} basis-[6.25rem]`} value={f.band} onChange={(e) => set({ band: e.target.value as SaleFilters["band"] })}>
          <option value="">Any price</option>
          {PRICE_BANDS.map((b) => (
            <option key={b.key} value={b.key}>
              {b.max === Infinity ? `${fmt(b.min)}+` : b.min === 0 ? `Under ${fmt(b.max)}` : `${fmt(b.min)}–${fmt(b.max)}`}
            </option>
          ))}
        </select>
        {rows.some((r) => r.preorder) && (
          <select aria-label="Availability" className={`${sel} basis-28`} value={f.stock} onChange={(e) => set({ stock: e.target.value as SaleFilters["stock"] })}>
            <option value="all">In stock and pre-order</option>
            <option value="now">In stock</option>
            <option value="pre">Pre-order</option>
          </select>
        )}
        <select aria-label="Sort" className={`${sel} basis-28`} value={f.sort} onChange={(e) => set({ sort: e.target.value as SaleFilters["sort"] })}>
          <option value="boxes">Boxes first</option>
          <option value="pct">Biggest saving</option>
          <option value="price">Lowest price</option>
        </select>
      </div>

      {list.length ? (
        <ol className="mt-3 grid gap-2">
          {list.slice(0, shown).map((row, i) => (
            <SaleRow key={row.slug} row={row} view={f.basis} fmt={fmt} page={page} country={country} position={i + 1} alertBar={i === ALERT_AFTER - 1} discordHref={discordHref} telegramHref={telegramHref} />
          ))}
        </ol>
      ) : (
        <p className="mt-4 rounded-xl border border-ink-800 px-4 py-6 text-sm text-slate-400">No deal matches these filters right now. Try another product type or price.</p>
      )}
      {list.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-3 min-h-11 w-full rounded-lg border border-ink-700 px-4 text-sm font-semibold hover:bg-ink-800 md:w-auto">
          Show {Math.min(PAGE, list.length - shown)} more of {list.length}
        </button>
      )}
    </div>
  );
}

function SaleRow({ row, view, fmt, page, country, position, alertBar, discordHref, telegramHref }: { row: SaleDealRow; view: SaleView; fmt: (c: number) => string; page: string; country: string; position: number; alertBar: boolean; discordHref: string | null; telegramHref: string }) {
  const basis = basisOn(row, view);
  const saving = basis && row[basis];
  const stale = isStale(row.checkedAt);
  const path = sparkPath(row.spark, 72, 22);
  const pageType = page.replace(/^\//, "").replace(/-/g, "_");
  return (
    <>
      {/* The two `contents` boxes: on a phone their lines sit in the row's own grid (badge under the name, price beside both), from md up
          each is one cell of the wide row. */}
      <li className="grid grid-cols-[64px_minmax(0,1fr)_auto] gap-x-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3 md:grid-cols-[72px_minmax(0,1fr)_11.5rem_11rem] md:items-center md:gap-x-4 lg:grid-cols-[72px_minmax(0,1fr)_72px_11.5rem_11rem]">
        <div className="row-span-3 grid h-16 w-16 place-items-center overflow-hidden rounded-lg bg-[#fff] md:row-span-1 md:h-[72px] md:w-[72px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- store photos are hotlinked, no image optimisation (cost) */}
          {row.imageUrl ? <img src={row.imageUrl} alt={row.name} width={72} height={72} loading="lazy" decoding="async" className="h-full w-full object-contain p-1" /> : null}
        </div>
        <div className="contents md:block md:min-w-0">
          <Link href={`/sealed/${row.slug}`} prefetch={false} className="col-start-2 row-start-1 min-w-0 font-semibold leading-snug text-white hover:text-brand-400 md:block">
            {row.name}
          </Link>
          <span className="mt-0.5 hidden text-xs text-slate-400 md:block">
            {row.productType}
            {row.preorder ? " · Pre-order" : ""}
            {basis === "typical" && row.typical?.lowest ? ` · lowest since ${dropDate(row.typical.sinceDay)}` : ""}
          </span>
          <span className={`col-start-2 row-start-3 mt-1 self-end text-xs md:mt-0.5 md:block ${stale ? "font-semibold text-amber-400" : "text-slate-400"}`}>
            {stale ? "Price checked " : "Checked "}
            <time dateTime={row.checkedAt} suppressHydrationWarning>
              {ago(row.checkedAt)}
            </time>
            {stale ? ": check the store before you buy" : ""}
          </span>
        </div>
        <div className="hidden lg:block" aria-hidden={!path}>
          {path ? (
            <svg width="72" height="22" viewBox="0 0 72 22" role="img" aria-label={`${row.name}: cheapest listing over the last 30 days`} className="text-brand-400">
              <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          ) : null}
        </div>
        <div className="contents md:block md:text-right">
          {basis && saving && (
            <span title={REFERENCE[basis].tip} className="col-start-2 row-start-2 mt-1 justify-self-start rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-white md:mb-1 md:mt-0 md:inline-block md:text-xs">
              {saving.pct}% under {REFERENCE[basis].name}
            </span>
          )}
          <div className="col-start-3 row-span-3 row-start-1 text-right">
            <b className="num block text-lg font-extrabold leading-6 text-gold md:inline md:text-xl">{fmt(row.priceCents)}</b>
            {basis && saving && (
              <s className="block text-xs tabular-nums text-slate-400 md:ml-1 md:inline md:text-sm" title={REFERENCE[basis].name}>
                <span className="sr-only">{REFERENCE[basis].name} </span>
                {fmt(saving.cents)}
              </s>
            )}
            <span className="block text-xs text-slate-400">+ shipping</span>
          </div>
        </div>
        <div className="col-span-3 mt-2.5 flex items-center gap-3 md:col-span-1 md:mt-0 md:flex-col md:items-stretch md:gap-1">
          <OutboundLink
            href={row.buyHref}
            retailer={row.retailer}
            country={country}
            kind="sealed"
            cardName={row.name}
            price={row.priceCents / 100}
            positionInList={position}
            inStock
            pageType={pageType}
            surface="bf_list"
            className={`${buyButtonClass(row.retailer)} min-h-11 min-w-0 flex-1 px-3 py-1.5 text-center text-sm leading-tight md:flex-none`}
            aria-label={`Buy ${row.name} at ${row.storeName}`}
          >
            View deal
          </OutboundLink>
          <OutboundLink
            href={row.ebayHref}
            retailer="ebay_search"
            country={country}
            kind="sealed"
            cardName={row.name}
            pageType={pageType}
            surface="bf_list"
            className="min-h-11 shrink-0 content-center text-center text-xs font-semibold text-slate-400 underline underline-offset-2 hover:text-white md:min-h-0"
            aria-label={`${row.name} on eBay (paid link)`}
          >
            or on eBay
          </OutboundLink>
        </div>
      </li>
      {alertBar && (discordHref || telegramHref) && (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-dashed border-ink-700 px-3 py-2 text-sm" aria-label="Deal alerts">
          <span className="font-semibold">Get new deals free:</span>
          {discordHref && (
            <a href={discordHref} target="_blank" rel="noopener noreferrer" className="min-h-11 content-center font-semibold text-[#8ea1ff] underline underline-offset-2">
              Discord
            </a>
          )}
          <a href={telegramHref} target="_blank" rel="noopener noreferrer" className="min-h-11 content-center font-semibold text-[#5fc3f0] underline underline-offset-2">
            Telegram
          </a>
          <a href="/alerts" className="min-h-11 content-center font-semibold text-brand-400 underline underline-offset-2">
            Email
          </a>
        </li>
      )}
    </>
  );
}
