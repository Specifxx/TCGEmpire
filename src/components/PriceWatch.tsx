"use client";

import { useState } from "react";
import Link from "next/link";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import type { Mover, PriceMovers } from "@/lib/price-history";
import { useQuickView } from "./QuickView";
import { Sparkline } from "./PriceChart";
import { cardImageAlt } from "@/lib/image-alt";
import { cardThumbProps } from "@/lib/card-image-url";
import { EbayCardSearchRow } from "./EbayCountryLink";

// "Price Watch" — this week's biggest movers and best-value buys in the viewer's
// market (its own currency). Rows open the quick-view (with its interactive chart).
// Built to feel analytical (sparklines + signed % deltas), à la Steam. Used both as
// the homepage teaser (showHeader, with a "see all" link to the full /movers page)
// and as the body of the dedicated /movers page (showHeader off — that page brings
// its own <h1>).
export function PriceWatch({
  movers,
  currency,
  place,
  showHeader = true,
  ebaySearch = false,
  weekTo = null,
}: {
  movers: PriceMovers;
  currency: string;
  place: string;
  showHeader?: boolean;
  /** A "Search eBay" row under each panel naming its top three cards — the
   *  /movers page (2026-09-27, "Popular pages tuned for eBay" in DECISIONS.md).
   *  A row per panel, not a button per card: a button beside every row squeezed
   *  the names to ~44px on a 390px phone. The rows themselves still open the
   *  quick view, whose first block is the card's eBay listings. */
  ebaySearch?: boolean;
  /** Set when the lists are the last week before a price-basis switch
   *  (getPriceMovers' pre-switch fallback): the panels then name that week
   *  instead of saying "this week" (2026-09-27). */
  weekTo?: string | null;
}) {
  const { spiking, plummeting, value } = movers;
  if (!spiking.length && !plummeting.length && !value.length) return null;

  return (
    <section>
      {showHeader && (
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
              Price Watch
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              This week&apos;s biggest movers across {place} — tap any card for its full price chart.
            </p>
          </div>
          <Link href="/movers" className="btn-ghost text-xs shrink-0">
            See all movers →
          </Link>
        </div>
      )}

      {/* `grid-cols-1` is load-bearing (2026-09-23). With no base column the
          grid gets one implicit `auto` track as wide as its longest UNWRAPPED
          name ('Rengar, Pridestalker (Showcase, Signature)'), so the rows'
          `truncate` never engaged and Chrome Android laid /movers out at a
          693px viewport on every phone, zooming the whole site out.
          grid-cols-1 is minmax(0,1fr), capped at the container. Three columns
          from xl, not lg: beside the 17rem rail, main is ~704px at 1024 and
          three 224px panels left every name 0px wide. */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel id="risers" noun="risers" title={weekTo ? "Biggest risers" : "Spiking this week"} accent="text-up" subtitle={weekTo ? `Up the most, week to ${weekTo}` : "Up the most (7 days)"} movers={spiking} kind="up" currency={currency} empty="No notable risers yet." ebaySearch={ebaySearch} />
        <Panel id="drops" noun="drops" title={weekTo ? "Biggest drops" : "Biggest drops this week"} accent="text-down" subtitle={weekTo ? `Down the most, week to ${weekTo}` : "Down the most (7 days)"} movers={plummeting} kind="down" currency={currency} empty="No notable fallers yet." ebaySearch={ebaySearch} />
        <Panel id="value" noun="best-value cards" title={weekTo ? "Best value" : "Best value right now"} accent="text-gold" subtitle={weekTo ? `Off the recent high, to ${weekTo}` : "Largest discount off recent high"} movers={value} kind="down" currency={currency} empty="No standout deals yet." ebaySearch={ebaySearch} />
      </div>
    </section>
  );
}

// Stacked on a phone, fifty risers put the drops some 3,500px down (2026-12-22), so a phone shows each list's first ten and a
// button for the rest. Hidden by CSS below sm only: every row is in the HTML, and from sm up nothing changes.
const PHONE_ROWS = 10;

/** `id` is the list's own address, e.g. /movers#drops, for a link that means that list. */
function Panel({ id, noun, title, subtitle, accent, movers, kind, currency, empty, ebaySearch }: { id: string; noun: string; title: string; subtitle: string; accent: string; movers: Mover[]; kind: "up" | "down"; currency: string; empty: string; ebaySearch: boolean }) {
  const [all, setAll] = useState(false);
  return (
    <div id={id} className="card-surface scroll-mt-header p-4">
      {/* Title over subtitle, always. Side by side, the longer titles wrapped
          and the shorter didn't, so the three panels' first rows started at
          different heights (465/489/489px at 1280, measured 2026-09-23). */}
      <div className="mb-2 flex flex-col items-start gap-0.5">
        <h3 className={`font-bold ${accent}`}>{title}</h3>
        <span className="text-[10px] uppercase tracking-wide text-slate-600">{subtitle}</span>
      </div>
      {movers.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-600">{empty}</p>
      ) : (
        <ul className="divide-y divide-ink-800">
          {movers.map((m, i) => (
            <MoverRow key={m.card.id} m={m} up={kind === "up"} currency={currency} buy={ebaySearch} className={!all && i >= PHONE_ROWS ? "max-sm:hidden" : undefined} />
          ))}
        </ul>
      )}
      {!all && movers.length > PHONE_ROWS && (
        <button type="button" onClick={() => setAll(true)} className="btn-ghost mt-2 min-h-11 w-full text-sm sm:hidden">
          Show all {movers.length} {noun}
        </button>
      )}
      {/* The plain card name, not the display name: eBay reads "(A, B)" in a
          query as an OR group, and a search for the name finds every printing. */}
      {ebaySearch && movers.length >= 2 && (
        <EbayCardSearchRow names={movers.slice(0, 3).map((m) => m.card.name)} source="movers-panel" pageType="movers" />
      )}
    </div>
  );
}

// `buy` (the /movers page, boardroom 2026-11-20): a "Buy" pill under the move, inside the row's own link, so a tap
// opens the same quick view (eBay and TCGplayer first). Under the price, not beside it: a button beside every row
// squeezed names to ~44px at 390px (2026-09-27), and the price column is already wide enough for the pill.
export function MoverRow({ m, up, currency, spark = true, buy = false, className }: { m: Mover; up: boolean; currency: string; spark?: boolean; buy?: boolean; className?: string }) {
  const { open } = useQuickView();
  const c = m.card;
  const pos = m.pct > 0;
  return (
    <li className={className}>
      {/* Real href for crawlers, sharing and middle/ctrl-click; a plain left-click
          still opens the instant quick view (same pattern as CardTile). */}
      <Link
        href={cardHref(c)}
        prefetch={false}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          open(c);
        }}
        className="flex w-full items-center gap-2.5 py-2 text-left hover:bg-ink-800/50"
      >
        <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-ink-900">
          {c.imageThumbUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...cardThumbProps({ imageThumbUrl: c.imageThumbUrl }, "36px")} alt={cardImageAlt(c)} width={36} height={48} className="h-full w-full object-cover" loading="lazy" decoding="async" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {/* The whole name, on as many lines as it takes (2026-12-22): "Lillia, Prote…" named no card, and the price
              column beside it is three lines tall already, so a second line adds no height. */}
          <div className="text-sm font-semibold leading-snug text-white">{cardDisplayName(c.name, c)}</div>
          <div className="text-[11px] text-slate-500">{c.setCode} · {c.collectorNumber}</div>
        </div>
        {/* The sparkline goes wherever it would squeeze the name to a stub
            (2026-09-23): on phones (it left names 84px at 390, eight to eleven
            letters: 2026-12-22) and in the three-column 1280–1535
            band (names 45px with it, 135–189px without). The quick view keeps
            the full chart. `upIsGood`: these panels use the MARKET convention
            like their titles and the % beside it, so a riser is green here,
            not the per-card buyer red that drew red lines next to "+170%". */}
        {spark && (
          <div className="hidden shrink-0 sm:block xl:hidden 2xl:block">
            <Sparkline points={m.points} up={up} upIsGood />
          </div>
        )}
        {/* A floor, not a fixed width: the old w-16 (64px) overflowed for 19
            of 60 prices ('US$1,099.99' is 84px), and a 5-digit price must
            grow the column rather than spill across the panel edge. */}
        <div className="min-w-[5.25rem] shrink-0 whitespace-nowrap text-right">
          <div className="num text-sm font-bold text-white">{formatMoney(m.nowCents, currency)}</div>
          <div className={`num text-[11px] font-semibold ${pos ? "text-up" : "text-down"}`}>
            {pos ? "+" : "−"}{Math.abs(m.pct)}%
          </div>
          {buy && (
            <span data-movers-buy="" className="btn-buy mt-1 inline-flex min-h-0 px-3 py-0.5 text-[11px]">
              Buy
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}
