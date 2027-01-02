import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { cardHref } from "@/lib/card-url";
import { cardImageAlt } from "@/lib/image-alt";
import {
  generateRisingSubtitle,
  hotListName,
  isLegacySnapshot,
  rankedFromCount,
  snapshotDateLabel,
  weekMove,
  type RisingSnapshotData,
  type RisingSnapshotPick,
} from "@/lib/rising-snapshot";
import { pageOpenGraph } from "@/lib/seo";
import { MoveBadge } from "@/components/MoveBadge";
import { RisersShop } from "@/components/RisersShop";
import { InlineSignupPrompt } from "@/components/InlineSignupPrompt";
import { weekAgoLabel } from "@/lib/rising-movement";
import { OutboundLink } from "@/components/OutboundLink";
import { AffiliateDisclosure, PaidLinkTag } from "@/components/AffiliateDisclosure";
import { affiliateUrl } from "@/lib/affiliate";
import { ENTRY_TIER_NAME } from "@/lib/site";
import { COUNTRIES } from "@/lib/country";
import { hasSetGallery, newestReleasedSet, nextUpcomingSet } from "@/lib/constants";

export const dynamic = "force-dynamic";

// The PUBLIC face of a minted RiftCompare Hot 40 snapshot. No account, no subscription, no
// paywall of any kind — that is the entire point of the feature (owner,
// 2026-09-22: "a special link for public users to view a snapshot of the rising
// cards at the time of generation so they don't need premium").
//
// NOINDEX, and not as an afterthought. This is a capability URL: unguessable
// token, shared deliberately. Indexing it would (a) put a paid (Plus) tool's output
// in the search results the Premium page itself competes for, and (b) make the
// "special link" meaningless, since the whole value is that the holder was
// given it. robots.ts does not cover /rising/*, so the page declares it here.
//
// NOTHING IS RECOMPUTED. Every number rendered below comes out of the frozen
// `data` column. That is what makes it a snapshot rather than a free mirror of
// the live tool, and it also means a widely-shared link costs one small indexed
// row read per view instead of the heaviest scan in the app.
export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const snap = await prisma.risingSnapshot.findUnique({
    where: { token: params.token },
    select: { title: true },
  });
  // No explicit openGraph.images: the sibling opengraph-image.tsx is picked up
  // by the route automatically, and naming it here as well would override the
  // generated one with a plain URL and lose the #1 card.
  const title = snap?.title ?? "RiftCompare Hot 40";
  return {
    title,
    robots: { index: false, follow: false },
    // Without its own title here a shared list read as the homepage in Discord and on X (2026-12-22).
    openGraph: pageOpenGraph({
      title,
      description: "Riftbound cards ranked by demand and price timing, each with its price and its move since last week.",
      url: `/rising/${params.token}`,
    }),
  };
}

function Spark({ values, w = 90, h = 26 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return <span className="text-slate-600">—</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - ((v - min) / span) * (h - 4) - 2).toFixed(1)}`);
  const up = values[values.length - 1] >= values[0];
  // Coloured through currentColor from the themed text-brand-400 / text-rose-400
  // tokens (2026-09-23), the same as PriceChart's Sparkline: the old literal
  // #34d17e / #fb7185 were the dark theme's values and measured ~2:1 on the light
  // theme's white rows. Dark is pixel-identical (brand-400 and rose-400 resolve
  // to exactly those two hexes there).
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" className={up ? "text-brand-400" : "text-rose-400"}>
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Pct({ v }: { v: number | null }) {
  if (v == null) return <span className="text-slate-600">—</span>;
  const tone = v > 0 ? "text-up" : v < 0 ? "text-down" : "text-slate-400";
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return (
    <span className={`num ${tone}`}>
      {sign}
      {Math.abs(v).toFixed(1)}%
    </span>
  );
}

// CHEAPEST ON EBAY (2026-09-28): a pick an eBay listing sold for less than any
// store we tracked in its market, when the snapshot was taken — the homepage
// row's rule (lib/arbitrage.ts getCheapestOnEbayFor), frozen at mint time like
// every other number here. The listing's URL is frozen untagged and tagged
// here, so the affiliate rules in force when the page is read are the ones
// applied; its EPN sub-id (`<eBay key>_cheapest` on /rising) keeps these clicks
// apart from the homepage row's. "Paid link" sits beside every one.
function EbayCheapest({ p, rank }: { p: RisingSnapshotPick; rank: number }) {
  const e = p.ebay;
  if (!e) return null;
  return (
    <span className="mt-1 flex flex-col items-end gap-0.5">
      <OutboundLink
        href={affiliateUrl(e.url, `${e.retailer}_cheapest`, "/rising")}
        retailer={e.retailer}
        country={e.market}
        kind="single"
        pageType="rising_snapshot"
        surface="hot40_ebay"
        cardId={p.id}
        cardName={p.displayName}
        price={e.cents / 100}
        positionInList={rank}
        inStock
        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#0064d2]/50 bg-[#0064d2]/10 px-1.5 py-0.5 font-sans text-[10px] font-bold text-white transition-colors duration-fast hover:bg-[#0064d2]/25"
        aria-label={`Cheapest on eBay: ${p.displayName}, ${formatMoney(e.cents, e.currency)}${e.postageKnown ? " delivered" : " plus postage"}`}
      >
        Cheapest on eBay <span aria-hidden>↗</span>
      </OutboundLink>
      <span className="flex max-w-[7rem] flex-wrap items-center justify-end gap-x-1 text-[10px] font-normal text-slate-500 sm:max-w-none sm:flex-nowrap sm:whitespace-nowrap">
        {formatMoney(e.cents, e.currency)} {e.postageKnown ? "delivered" : "+ postage"}
        <PaidLinkTag />
      </span>
    </span>
  );
}

// TWO PAYLOAD SHAPES — see lib/rising-snapshot.ts. A legacy snapshot keeps the
// columns it was minted with (its 7- and 30-day moves were real); a v2 one
// shows "vs last week" (a dash when nothing was comparable, never 0.0%) and the
// 16-week spark, and has no 30-day column.
//
// ON A PHONE THE TABLE IS A CHART (2026-12-22, DECISIONS.md). It was a 720px
// table to scroll sideways, so on a 390px screen the price, the move and the Buy
// button sat off the right edge and the reason was cut mid-word, on the page
// five Reddit posts brought 2,368 phone visitors to. Below sm each <tr> is now
// three columns: the place and how it moved; the picture and the whole name; the
// price, the week's move and Buy, with the whole reason under them. The same
// cells become the table from sm up, where the 16-week line, the stores and the
// score are. No name is `truncate`d: in a table that cannot cut a name, it only
// widens the column, and it pushed Listings and Score off a 1280px screen.
const WIDE_ONLY = "hidden sm:table-cell";
// Listings and Score wait for a laptop: on a tablet they were cut off the right edge, and the reason already says the stock.
const LAPTOP_ONLY = "hidden lg:table-cell";

function Row({ p, rank, legacy, showMove, newTitle }: { p: RisingSnapshotPick; rank: number; legacy: boolean; showMove: boolean; newTitle: string }) {
  return (
    <tr className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] gap-x-2.5 px-3 py-3 sm:table-row sm:align-middle">
      <td className="num font-bold text-white sm:px-3 sm:py-2 sm:font-normal sm:text-slate-500">
        {rank}
        {showMove && (
          <span className="mt-1 block font-sans sm:hidden">
            <MoveBadge move={p.move} newTitle={newTitle} />
          </span>
        )}
      </td>
      {showMove && (
        <td className={`${WIDE_ONLY} px-1 py-2`}>
          <MoveBadge move={p.move} newTitle={newTitle} />
        </td>
      )}
      <td className="min-w-0 sm:px-3 sm:py-2">
        <Link href={cardHref(p)} className="flex items-start gap-2.5 hover:text-brand-400 sm:items-center">
          {p.imageThumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.imageThumbUrl}
              alt={cardImageAlt({ name: p.displayName, setCode: p.setCode, collectorNumber: p.collectorNumber })}
              width={28}
              height={39}
              loading="lazy"
              className="h-14 w-10 shrink-0 rounded-sm object-cover sm:h-[39px] sm:w-7"
            />
          ) : (
            <span className="h-14 w-10 shrink-0 rounded-sm bg-ink-800 sm:h-[39px] sm:w-7" aria-hidden />
          )}
          <span className="min-w-0">
            <span className="block font-medium leading-snug text-white">{p.displayName}</span>
            <span className="num block text-[11px] text-slate-500">
              {p.setCode} · {p.collectorNumber}
            </span>
            {p.reason && <span className="hidden text-[11px] leading-snug text-slate-400 sm:block">{p.reason}</span>}
          </span>
        </Link>
      </td>
      <td className="num text-right font-bold text-white sm:px-3 sm:py-2 sm:font-normal">
        <span className="block">{p.priceCents != null ? formatMoney(p.priceCents, p.currency) : "—"}</span>
        {weekMove(p) != null && (
          <span className="block whitespace-nowrap text-[11px] font-normal text-slate-500 sm:hidden">
            <Pct v={weekMove(p)} /> <span className="font-sans">in a week</span>
          </span>
        )}
        <EbayCheapest p={p} rank={rank} />
        {/* Buy (boardroom 2026-11-20): a plain card link, which the site-wide handler turns into the quick view with
            today's prices, eBay and TCGplayer first. The price beside it stays the frozen one. */}
        <Link href={cardHref(p)} data-snapshot-buy="" className="btn-buy mt-1 inline-flex min-h-8 px-3 py-1 text-xs">
          Buy
        </Link>
      </td>
      {p.reason && <td className="col-span-3 mt-1.5 text-xs leading-snug text-slate-400 sm:hidden">{p.reason}</td>}
      <td className={`${WIDE_ONLY} num px-3 py-2 text-right`}><Pct v={weekMove(p)} /></td>
      {legacy && <td className={`${WIDE_ONLY} num px-3 py-2 text-right`}><Pct v={p.trend30} /></td>}
      <td className={`${WIDE_ONLY} px-3 py-2`}><Spark values={p.spark} /></td>
      <td className={`${LAPTOP_ONLY} num px-3 py-2 text-right text-slate-300`}>{p.listings}</td>
      <td className={`${LAPTOP_ONLY} num px-3 py-2 text-right font-bold text-white`}>{p.score}</td>
    </tr>
  );
}

/** The set being previewed, the week's movers and the newest set's cards: read when the page is served, not frozen with the chart. */
function nextPages(): { href: string; label: string }[] {
  const next = nextUpcomingSet();
  const newest = newestReleasedSet();
  return [
    ...(next && hasSetGallery(next) ? [{ href: `/sets/${next.slug}/gallery`, label: `${next.name}: every card shown so far` }] : []),
    { href: "/movers", label: "This week's risers and drops" },
    ...(newest ? [{ href: `/sets/${newest.slug}/gallery`, label: `${newest.name}: every card with its price` }] : []),
  ];
}

export default async function RisingSnapshotPage({ params }: { params: { token: string } }) {
  const snap = await prisma.risingSnapshot.findUnique({ where: { token: params.token } });
  // 404, not a "link expired" page: an invalid token must not confirm that the
  // route exists or that any snapshot does.
  if (!snap) notFound();

  const data = snap.data as unknown as RisingSnapshotData;
  const taken = new Date(snap.createdAt);
  const legacy = isLegacySnapshot(data);
  const rankedFrom = rankedFromCount(data);
  // Movement exists only on snapshots minted since 2026-09-28 that had a chart to compare with.
  // Movement exists on snapshots minted since 2026-09-28 that had something to
  // compare with: the ranking a week earlier (`weekAgo`), or — only on the few
  // minted that morning — an earlier Hot 40 (`previousChart`).
  const showMove = !legacy && (!!data.weekAgo || !!data.previousChart);
  const newTitle = data.weekAgo ? "No searches 7 days before" : "Not on the previous chart";
  const ebayCount = data.picks.filter((p) => p.ebay).length;
  const ebayNote = (
    <>
      <span className="font-semibold text-white">Cheapest on eBay</span> marks {ebayCount === 1 ? "the card" : `the ${ebayCount} cards`}{" "}
      where an eBay listing cost less than any store we tracked in {ebayCount === 1 ? "its" : "their"} market when this
      snapshot was taken. The listing may have sold since.
    </>
  );

  return (
    <div className="mx-auto max-w-5xl py-2 sm:px-4 sm:py-10">
      {/* The list has a name as of 2026-09-22 — see lib/rising-snapshot.ts's
          HOT_LIST_BRAND comment for why, and why the number is the real count
          rather than a flat 40 on a thin run. */}
      <p className="hidden text-[11px] font-bold uppercase tracking-wide text-brand-400 sm:block">
        {data.picks.length > 0 ? hotListName(data.picks.length) : "RiftCompare Hot 40"} · snapshot
      </p>
      <h1 className="mt-1 text-2xl font-extrabold leading-tight text-white sm:text-3xl">{snap.title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
        <span className="sm:hidden">The cards players search for most, ranked by demand and price timing.</span>
        <span className="hidden sm:inline">{generateRisingSubtitle(data)}</span>
      </p>

      {/* SAYS PLAINLY THAT IT IS FROZEN. A reader who assumes these are live
          prices would be misled by the page's own accuracy — every number was
          true when it was taken and none has moved since. */}
      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-ink-700 bg-ink-900 px-3 py-1 text-xs text-slate-400 sm:mt-3">
        <span aria-hidden>📌</span>
        Frozen on {snapshotDateLabel(taken)} — prices have moved since
      </p>
      <InlineAds at="top" pageType="rising" className="mt-4" />

      {/* From sm up: on a phone the chart itself is the first thing under the title, and its first three rows are
          these three cards with their own Buy buttons. */}
      {data.picks.length > 0 && (
        <div className="mt-5 hidden sm:block">
          <RisersShop
            seeds={data.picks.slice(0, 3).map((p) => ({
              slug: p.slug ?? p.id,
              name: p.displayName,
              image: p.imageThumbUrl,
              setCode: p.setCode,
              collectorNumber: p.collectorNumber,
            }))}
          />
        </div>
      )}

      {data.picks.length === 0 ? (
        <div className="card-surface mt-6 grid place-items-center p-12 text-center text-sm text-slate-400">
          <div>
            <p className="font-semibold text-white">No cards were ranked in this run</p>
            <p className="mx-auto mt-1 max-w-lg">
              {legacy
                ? `Ranking needed ${data.minPointsRequired} days of price history per card. This snapshot was taken before enough had built up.`
                : "No card in this market had both search activity and a live price when this snapshot was taken."}
            </p>
          </div>
        </div>
      ) : (
        <div className="card-surface mt-4 overflow-x-auto sm:mt-6">
          {/* Above the table, not under it: the first eBay link can be row 1,
              and the disclosure has to be on screen beside it. */}
          {ebayCount > 0 && (
            <div className="border-b border-ink-800 px-3 py-2">
              <p className="hidden text-xs text-slate-400 sm:block">{ebayNote}</p>
              <AffiliateDisclosure partner="ebay" tight />
            </div>
          )}
          <table className="block w-full text-sm sm:table sm:min-w-[600px]">
            <thead className="hidden text-left text-[11px] uppercase tracking-wide text-slate-500 sm:table-header-group">
              <tr className="border-b border-ink-800">
                <th className="px-3 py-2 font-semibold">#</th>
                {showMove && (
                  <th className="px-1 py-2 font-semibold" title={data.weekAgo ? "Place against the same ranking 7 days before" : "Place against the previous chart"}>
                    Move
                  </th>
                )}
                <th className="px-3 py-2 font-semibold">Card</th>
                <th className="px-3 py-2 text-right font-semibold">Price</th>
                <th className="px-3 py-2 text-right font-semibold">vs last week</th>
                {legacy && <th className="px-3 py-2 text-right font-semibold">30 days</th>}
                <th className="px-3 py-2 font-semibold">{legacy ? "Trend" : "16 wk"}</th>
                <th className={`${LAPTOP_ONLY} px-3 py-2 text-right font-semibold`}>Listings</th>
                <th className={`${LAPTOP_ONLY} px-3 py-2 text-right font-semibold`}>Score</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-ink-800 sm:table-row-group">
              {data.picks.map((p, i) => (
                <Row key={p.id} p={p} rank={i + 1} legacy={legacy} showMove={showMove} newTitle={newTitle} />
              ))}
            </tbody>
          </table>
          {/* On a phone the note goes under the chart (the disclosure stays above it): every row says "Cheapest on eBay" itself. */}
          {ebayCount > 0 && <p className="border-t border-ink-800 px-3 pt-3 text-xs text-slate-400 sm:hidden">{ebayNote}</p>}
          <p className="p-3 text-[11px] leading-relaxed text-slate-600">
            {legacy ? (
              <>
                Score is a 0–100 percentile of a weighted composite (demand, velocity, room to run, scarcity, momentum,
                volatility) across the {rankedFrom.toLocaleString()} most-searched priced cards of{" "}
                {data.universeSize.toLocaleString()} scanned.
              </>
            ) : (
              <>
                Score is a 0–100 percentile of a weighted composite (demand, velocity, room to run, scarcity, momentum,
                volatility) across the {rankedFrom.toLocaleString()} most-searched priced cards.{" "}
                {data.qualifying < rankedFrom &&
                  `${data.qualifying.toLocaleString()} of them had the ${data.minPointsRequired} weekly prices the price-timing signals need; the rest were ranked on demand and stores in stock alone. `}
                &ldquo;vs last week&rdquo; and the 16-week line follow the cheapest tracked price across AU/US/UK/SG, converted.
              </>
            )}{" "}
            A research signal, not financial advice — always check the card&apos;s own price history before buying.
            {data.weekAgo ? (
              <>
                {" "}
                <span className="text-emerald-400">▲</span>/<span className="text-rose-400">▼</span> compare each card&apos;s
                place with its place 7 days before ({weekAgoLabel(data.weekAgo)}), ranked the same way on that day&apos;s
                demand and prices; <span className="font-semibold text-amber-300">NEW</span> means it had no searches by then.
              </>
            ) : data.previousChart ? (
              <>
                {" "}
                <span className="text-emerald-400">▲</span>/<span className="text-rose-400">▼</span> compare each card&apos;s
                place with the {hotListName(data.previousChart.count)} of {snapshotDateLabel(new Date(data.previousChart.createdAt))};{" "}
                <span className="font-semibold text-amber-300">NEW</span> means it wasn&apos;t on that chart.
              </>
            ) : data.weekAgo === null ? (
              " The ranking a week before this one couldn't be rebuilt, so no movement is shown."
            ) : data.previousChart === null ? (
              " There was no earlier chart to compare with, so no movement is shown."
            ) : null}
          </p>
        </div>
      )}

      {/* Where to go next (2026-12-22): most visits to a shared chart are one page long. Three free pages, straight after it. */}
      <nav aria-label="More Riftbound prices" className="mt-4 grid gap-2 sm:grid-cols-3">
        {nextPages().map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="card-surface flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-brand-500"
          >
            {l.label}
            <span aria-hidden className="text-brand-400">→</span>
          </Link>
        ))}
      </nav>

      {/* Owned audience (2026-11-20): Reddit lands here and rarely buys; a free account's watchlist emails them when a card
          drops, a way back that is not Reddit. Signed-out only, a client island after the chart, never above it. */}
      <InlineSignupPrompt
        className="mt-8"
        surface="inline_rising"
        title="Get an email when a card on this chart gets cheaper"
        body="With a free account you can watch any card here, and we email you when its price drops. Alerts only, and every email has a stop link."
      />

      {data.drops && data.drops.length > 0 && (
        <section className="mt-8" aria-labelledby="drops">
          <h2 id="drops" className="text-lg font-bold text-white">Biggest drops this week</h2>
          <p className="mt-1 text-xs text-slate-400">
            Frozen with this snapshot: the cards worth $3 or more whose cheapest tracked price fell most against about seven days
            before{data.dropsMarket ? ` (${COUNTRIES[data.dropsMarket].label})` : ""}, the same list as{" "}
            <Link href="/movers" className="underline hover:text-white">Price movers</Link>. A fall of 80% or more is left out as a misread price.
          </p>
          <ol className="mt-3 divide-y divide-ink-800 rounded-xl border border-ink-800">
            {data.drops.map((d, i) => (
              <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="num w-5 text-slate-500">{i + 1}</span>
                <Link href={cardHref(d)} className="flex min-w-0 flex-1 items-center gap-2.5 hover:text-brand-400">
                  {d.imageThumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.imageThumbUrl} alt={cardImageAlt({ name: d.displayName, setCode: d.setCode, collectorNumber: d.collectorNumber })} width={28} height={39} loading="lazy" className="h-[39px] w-7 shrink-0 rounded-sm object-cover" />
                  ) : (
                    <span className="h-[39px] w-7 shrink-0 rounded-sm bg-ink-800" aria-hidden />
                  )}
                  <span className="font-medium leading-snug text-white">{d.displayName}</span>
                </Link>
                {/* Side by side from sm up; on a phone the three figures left the name one letter wide. */}
                <span className="num shrink-0 text-right sm:flex sm:items-center sm:gap-3">
                  <span className="hidden text-slate-400 sm:inline">{formatMoney(d.refCents, d.currency)} →</span>
                  <span className="block font-bold text-white sm:font-normal">{formatMoney(d.nowCents, d.currency)}</span>
                  <span className="block text-[11px] sm:w-16 sm:text-sm">
                    <Pct v={d.pct} /> <span className="text-slate-500 sm:hidden">from {formatMoney(d.refCents, d.currency)}</span>
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* The upsell, and it is an honest one: what this page withholds is not
          rows (it shows every one) but RECENCY, which is exactly what the
          subscription buys. No countdown, no fake scarcity. */}
      <div className="mt-8 rounded-xl border border-gold/35 bg-gold/[0.07] px-5 py-4">
        <p className="text-sm font-bold text-white">These numbers stopped moving when this snapshot was taken.</p>
        <p className="mt-1 text-sm leading-relaxed text-slate-300">
          Rising Cards re-ranks every day as search demand and stock change; price history updates weekly. Every price
          on RiftCompare is free to browse, a free account shows the top three picks, and the full list is
          part of {ENTRY_TIER_NAME}.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/tools/rising" className="btn-primary text-sm">See today&apos;s rising cards →</Link>
          <Link href="/browse" className="btn-ghost text-sm">Browse every card free</Link>
        </div>
      </div>
    </div>
  );
}
