import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { scanAccess, scanConfig } from "@/lib/scan/caps";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getPortfolio, isPremium, premiumCheckoutEnabled, premiumTierOf, PORTFOLIO_FREE, type Portfolio } from "@/lib/premium";
import { PremiumRiseLine } from "@/components/PremiumRiseLine";
import { getPremiumNudge, nudgeCopy } from "@/lib/premium-nudge";
import { PremiumNudgeCard } from "@/components/PremiumNudgeCard";
import { getCountry } from "@/lib/get-country";
import { headers } from "next/headers";
import { regionFromGeo } from "@/lib/shipping";
import { COUNTRIES } from "@/lib/country";
import { ADSENSE_REVIEW_MODE } from "@/lib/adsense";
import { formatMoney } from "@/lib/format";
import { CONDITION_MULTIPLIER, SETS } from "@/lib/constants";
import { PriceChart } from "@/components/PriceChart";
import { MyCollection } from "@/components/MyCollection";
import { PortfolioBinder } from "@/components/binder/PortfolioBinder";
import type { BinderItem } from "@/lib/binder";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { cardImageSrc, cardThumbProps } from "@/lib/card-image-url";
import { CollectionShare } from "@/components/CollectionShare";
import { HoldingsGrid } from "@/components/HoldingsGrid";
import { PortfolioReplacementCost } from "@/components/PortfolioReplacementCost";
import { PortfolioQuickAdd } from "@/components/PortfolioQuickAdd";
import { NavIcon } from "@/components/NavIcon";
import { CheckupOffer } from "@/components/CheckupOffer";
import { CHECKUP_MIN_ITEMS } from "@/lib/checkup";
import { wrappedPhase, WRAPPED_YEAR } from "@/lib/wrapped-card";
import { portfolioMovers, type Mover } from "@/lib/portfolio-movers";
import { RegionLine } from "@/components/RegionLine";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My binder — track your Riftbound collection",
  robots: { index: false, follow: false }, // personal page, never indexed
};

// ── Why this page stopped talking like a trading desk (2026-09-16) ───────────
// It was "My portfolio", with Profit & Loss, Invested, Return and holdings. That
// is finance vocabulary for a shoebox of cardboard, and a reader told us more
// than once that the site reads as "too greedy/capitalistic/money focused ... for
// a card GAME". Every number on this page is unchanged — what changed is that it
// now says "what you paid" and "worth now" rather than borrowing the language of
// an asset class. "Binder" is what a player calls the place they keep cards, and
// it is already the word this site's own share copy uses ("<name>'s binder", see
// app/c/[token]/opengraph-image.tsx).
//
// The ROUTE stays /portfolio: it is noindex, so nothing SEO rides on it, and
// changing it would break every bookmark for no gain. "portfolio" also stays a
// ⌘K search keyword in nav-groups.ts, so typing the old word still lands here.

function Delta({ label, pct }: { label: string; pct: number | null }) {
  if (pct == null) return null;
  const up = pct > 0;
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2 text-center">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-sm font-extrabold ${pct === 0 ? "text-slate-300" : up ? "text-brand-400" : "text-rose-400"}`}>
        {pct === 0 ? "—" : `${up ? "▲" : "▼"} ${Math.abs(pct)}%`}
      </div>
    </div>
  );
}

// "Movers in your binder" (Premium, backlog #8): the member's own cards that moved most this week. The whole-binder
// 7/30-day chips and the value chart stay free; a free account sees one line saying what this adds, linked to /premium.
function BinderMovers({ up, down, currency }: { up: Mover[]; down: Mover[]; currency: string }) {
  const row = (m: Mover) => (
    <li key={`${m.holding.cardId}-${m.holding.condition}-${m.holding.isFoil}`} className="flex items-center justify-between gap-2 py-1.5 text-sm">
      <span className="min-w-0 truncate text-slate-200" title={m.holding.name}>
        {m.holding.name} <span className="text-[11px] text-slate-500">{m.holding.setCode} · {m.holding.collectorNumber}</span>
      </span>
      <span className={`num shrink-0 font-bold ${m.pct > 0 ? "text-brand-400" : "text-rose-400"}`}>
        {m.pct > 0 ? "▲" : "▼"} {Math.abs(m.pct)}% · {m.moveCents >= 0 ? "+" : "−"}{formatMoney(Math.abs(m.moveCents), currency)}
      </span>
    </li>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Up most</div>
        {up.length ? <ul className="divide-y divide-ink-800">{up.map(row)}</ul> : <p className="py-1.5 text-sm text-slate-500">Nothing rose this week.</p>}
      </div>
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Down most</div>
        {down.length ? <ul className="divide-y divide-ink-800">{down.map(row)}</ul> : <p className="py-1.5 text-sm text-slate-500">Nothing fell this week.</p>}
      </div>
    </div>
  );
}

const pctText = (p: number | null) => (p == null ? "—" : `${p > 0 ? "+" : ""}${p}%`);
const pctClass = (p: number | null) => (p == null || p === 0 ? "text-slate-300" : p > 0 ? "text-brand-400" : "text-rose-400");

// The "Since you bought" panel: cost-basis P&L for the cards with a recorded
// price, and the portfolio's move beside the RiftCompare Index over the same windows.
function PnlView({
  pnl,
  index,
  d7,
  d30,
  currency,
}: {
  pnl: NonNullable<Portfolio["pnl"]>;
  index: Portfolio["index"];
  d7: number | null;
  d30: number | null;
  currency: string;
}) {
  // 2026-09-29 (the personas pass): the panel used to say "Beating the market by
  // X%" / "Trailing the market by X%" under each window, the most flipper-sounding
  // line left in the binder. It now says what it is: the cards you recorded a price
  // for, "Since you bought", and the two plain numbers (yours, the index's) with no
  // verdict between them.
  return (
    <div className="mt-3 space-y-4">
      <div>
        <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">Since you bought</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="You paid" value={formatMoney(pnl.investedCents, currency)} />
          <Stat label="Worth now" value={formatMoney(pnl.valueCents, currency)} />
          <Stat label="Up / down" value={`${pnl.plCents >= 0 ? "+" : "−"}${formatMoney(Math.abs(pnl.plCents), currency)}`} cls={pctClass(pnl.plCents)} />
          <Stat label="Change" value={pctText(pnl.plPct)} cls={pctClass(pnl.plPct)} />
        </div>
      </div>
      {index && (index.d7 != null || index.d30 != null) && (
        <div className="rounded-lg border border-ink-700 bg-ink-900/60 p-3 text-sm">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">vs the market (RiftCompare Index)</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { w: "7-day", port: d7, idx: index.d7 },
              { w: "30-day", port: d30, idx: index.d30 },
            ].map(({ w, port, idx }) => (
              <div key={w} className="flex flex-col">
                <span className="text-xs text-slate-500">{w}: you <span className={pctClass(port)}>{pctText(port)}</span> · index <span className={pctClass(idx)}>{pctText(idx)}</span></span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-[11px] text-slate-600">
        This covers the {pnl.costedRows} card{pnl.costedRows === 1 ? "" : "s"} you&apos;ve recorded a price for. Add a
        &quot;paid&quot; price on any card in <a href="#collection" className="text-brand-400 hover:underline">My Collection</a> to include it.
      </p>
    </div>
  );
}

function Stat({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-base font-extrabold ${cls ?? "text-white"}`}>{value}</div>
    </div>
  );
}

export default async function PortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/portfolio");

  const country = getCountry();
  // The delivery region the visitor's location suggests, for the replacement-
  // cost panel (this page is already dynamic, so reading headers costs nothing).
  const h = headers();
  const geoRegion = regionFromGeo(country, h.get("x-vercel-ip-country"), h.get("x-vercel-ip-country-region"));
  const info = COUNTRIES[country];
  const portfolio = await getPortfolio(user.id, country);
  const premium = isPremium(user); // session user carries premiumUntil + isAdmin
  // Portfolio analytics are free for now (PORTFOLIO_FREE); `pro` gates the
  // value-history chart, P&L panel and CSV export so re-gating is one flag.
  // ADSENSE REVIEW MODE also lifts the gate here. This page is noindex (it is a
  // personal account view), but "noindex" is not "unreachable" — an AdSense
  // reviewer following links from the header lands on it. With the flag off a
  // gated panel simply doesn't render: the blurred Premium previews that used to
  // stand in for it were deleted (2026-09-25) because their copy was false, so
  // re-gating means writing a new, true pitch first.
  const pro = premium || PORTFOLIO_FREE || ADSENSE_REVIEW_MODE;
  // Which of the cards they OWN are Rising Cards picks right now — a Plus
  // upsell for a free account, a link to the picks for a member; accounts with
  // a collection only (lib/premium-nudge.ts). Never fails the page.
  const nudge =
    (premium || premiumCheckoutEnabled()) && portfolio.holdings.length > 0
      ? await getPremiumNudge(user.id, country).catch(() => null)
      : null;
  const canScan = scanAccess(scanConfig(), { isAdmin: user.isAdmin, premium }).ok;
  const movers = portfolioMovers(portfolio.holdings, 3);
  const binder: BinderItem[] = portfolio.holdings.map((h) => ({
    id: `${h.cardId}-${h.condition}-${h.isFoil}`,
    name: cardDisplayName(h.name, h.card),
    sub: `${h.setCode} · ${h.collectorNumber} · ${h.condition}`,
    image: cardThumbProps({ imageThumbUrl: h.imageThumbUrl }, "").src ?? null,
    photo: cardImageSrc(h.card, { full: true }),
    group: SETS.find((x) => x.code === h.setCode)?.name ?? h.setCode,
    kind: "card",
    qty: h.quantity,
    foil: h.isFoil,
    value: h.unitCents != null ? formatMoney(h.unitCents, info.currency) : null,
    cents: h.unitCents,
    links: [{ label: "See prices", href: cardHref(h.card) }],
  }));
  const hasMovers = movers.up.length + movers.down.length > 0;
  const ownedNudge = nudge ? nudgeCopy(nudge, "owned", premium ? "member" : "free") : null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white">
            <NavIcon name="collection" className="h-6 w-6 text-brand-400" />
            My binder
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Your cards, and what they&apos;d cost at today&apos;s lowest {info.adjective} prices, adjusted for condition.
            {!premium && (
              <> A free account tracks every card you own, with no limit.</>
            )}{" "}
            Want to know what a set is missing?{" "}
            <Link href="/portfolio/sets" className="font-semibold text-brand-300 underline-offset-2 hover:underline">Open the set checklist</Link>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Scan a card (owner, 2026-11-19: "the scan a card should be within the collection page on mobile"): first, as the page's
              main action, whenever the scanner is open to this account (lib/scan/caps.ts: admins in the beta, everyone signed in
              once SCAN_PUBLIC=1). */}
          {canScan && (
            <Link href="/scan" prefetch={false} className="btn-primary text-sm" data-binder-scan>
              <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                <rect x="9" y="7.5" width="6" height="9" rx="1" />
              </svg>
              Scan a card
            </Link>
          )}
          {/* The set tracker (2026-09-29): what the binder is missing, per set. Free. */}
          <Link href="/portfolio/sets" className="btn-ghost text-sm">Set checklist</Link>
        {premium && (
          <span
            className={`chip text-xs font-bold ${
              premiumTierOf(user) === "plus" ? "bg-slate-500/15 text-slate-200" : "bg-gold/15 text-gold"
            }`}
          >
            ★ {premiumTierOf(user) === "plus" ? "PLUS" : "PREMIUM"}
          </span>
        )}
        </div>
      </div>
      <RegionLine />
      <InlineAds at="top" pageType="portfolio" />

      {/* Collector 2026 Wrapped (owner, 2026-12-14; lib/wrapped-card.ts): only while it runs, 18 Dec to 5 Jan, and only with
          cards in the binder to make it from. */}
      {portfolio.holdings.length > 0 && wrappedPhase(Date.now(), user.isAdmin) === "open" && (
        <Link
          href="/portfolio/wrapped"
          prefetch={false}
          data-wrapped-entry
          className="card-surface flex items-center justify-between gap-3 border border-brand-500/40 bg-gradient-to-r from-brand-600/25 to-gold/10 p-4 hover:border-brand-400"
        >
          <span>
            <span className="block font-display text-lg font-extrabold text-white">Your {WRAPPED_YEAR} Wrapped is ready</span>
            <span className="block text-sm text-slate-300">Your collector year in one picture, made for your story.</span>
          </span>
          <span className="btn-primary shrink-0 text-sm">See it</span>
        </Link>
      )}

      {/* The cards as a binder with pages that turn (owner, 2026-12-31), above the numbers. */}
      <PortfolioBinder items={binder} total={portfolio.totalCents > 0 ? formatMoney(portfolio.totalCents, info.currency) : null} site="RiftCompare" />

      <PremiumRiseLine member={premium || !premiumCheckoutEnabled()} className="" />

      {/* Headline value — always shown, even before the first card is added,
          so a brand-new free account has a reason to come back. */}
      <section className="card-surface overflow-hidden bg-gradient-to-br from-brand-600/15 via-ink-850 to-gold/10 p-5">
        {portfolio.holdings.length > 0 ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Collection value · {info.code} market
                </div>
                <div className="font-display text-5xl font-extrabold text-white">
                  {formatMoney(portfolio.totalCents, info.currency)}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {portfolio.pricedCount} card{portfolio.pricedCount === 1 ? "" : "s"} with a live price
                  {portfolio.unpricedCount > 0 && <> · {portfolio.unpricedCount} awaiting a live price</>}
                </p>
                {/* The moment of pride (growth plan 2026-11-03): the share panel sits at
                    the foot of the page, so point at it from the number people are proud of. */}
                <a href="#share-binder" className="mt-2 inline-block text-xs font-semibold text-brand-300 hover:underline">
                  Show off your binder →
                </a>
              </div>
              {/* No "1 day" chip: PriceHistory is written weekly, so the previous
                  snapshot is a week back and that chip was the 7-day move under
                  another label. */}
              <div className="grid grid-cols-2 gap-2">
                <Delta label="7 days" pct={portfolio.d7} />
                <Delta label="30 days" pct={portfolio.d30} />
              </div>
            </div>

            {/* Value-over-time (free via PORTFOLIO_FREE). The blurred "Premium
                feature" gate that used to sit in the else-branch is gone: it could
                only render with PORTFOLIO_FREE off, and it advertised "daily
                history" and "unlimited price alerts" — history is weekly and alerts
                were never paid. Re-gating would need new copy anyway. */}
            {pro && (
              <div className="mt-4">
                {portfolio.series.length >= 2 ? (
                  <>
                    <PriceChart points={portfolio.series} currency={info.currency} />
                    <p className="mt-2 text-[11px] text-slate-500">
                      Your cards at each price snapshot (daily; weekly between 31 Aug and 3 Oct 2026). A card starts
                      counting toward a move once it has a price at both ends of a step, so a newly priced card never
                      shows up as a gain, and a change
                      in how we source prices (TCGplayer&apos;s, on 23 Sep 2026) is held flat, as on the{" "}
                      <Link href="/market" className="text-brand-400 hover:underline">RiftCompare Index</Link>.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">
                    Your value history starts charting after the next daily snapshot.
                  </p>
                )}
              </div>
            )}

            {pro && (
              <div className="mt-3 text-right">
                <a href="/api/portfolio/export" className="btn-ghost text-xs">⬇ Export CSV</a>
              </div>
            )}
          </>
        ) : (
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Collection value · {info.code} market
            </div>
            <div className="font-display text-5xl font-extrabold text-white">{formatMoney(0, info.currency)}</div>
            <p className="mt-1 text-sm text-slate-400">Add your first card to start valuing your collection.</p>
            <div className="mt-4 max-w-sm">
              <PortfolioQuickAdd />
            </div>
          </div>
        )}
      </section>

      {ownedNudge && <PremiumNudgeCard {...ownedNudge} member={premium} surface="nudge:portfolio" />}

      {portfolio.holdings.length > 0 && (
        <>
          {/* What re-buying the collection would actually cost, postage included.
              Sits directly under the headline because it answers the question the
              headline raises: that number prices each card at the cheapest listing
              in the market and says nothing about getting them to your door. */}
          {/* geoRegion: the visitor's region, used until they pick one in Best Basket. */}
          {pro && <PortfolioReplacementCost currency={info.currency} geoRegion={geoRegion} />}

          {/* Cost basis vs. today, and how that tracks the market. Free via
              PORTFOLIO_FREE; the blurred Premium gate that sat in the else-branch
              could never render and is gone (see the chart note above). */}
          {pro && (
            <section className="card-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-white">
                  <NavIcon name="chart" className="h-5 w-5 text-brand-400" />
                  Since you bought
                </h2>
              </div>
              {portfolio.pnl ? (
                <PnlView pnl={portfolio.pnl} index={portfolio.index} d7={portfolio.d7} d30={portfolio.d30} currency={info.currency} />
              ) : (
                <p className="mt-2 text-sm text-slate-400">
                  Record what you paid for a card (the <strong className="text-slate-200">paid</strong> field in My Collection below) and
                  how it&apos;s done since — plus how that tracks the wider market — appears here.
                </p>
              )}
            </section>
          )}

          {/* Free binder check-up (lib/checkup.ts, 2026-11-19 test): members with 10+ cards. */}
          {portfolio.holdings.length >= CHECKUP_MIN_ITEMS && (
            <CheckupOffer
              market={info.code}
              items={portfolio.holdings.map(
                (h) =>
                  `${h.quantity}x ${h.name} (${h.setCode} ${h.collectorNumber}${h.isFoil ? ", foil" : ""}, ${h.condition})` +
                  (h.unitCents != null ? ` ${formatMoney(h.unitCents, info.currency)} each` : "") +
                  (h.costBasisCents != null ? `, paid ${formatMoney(h.costBasisCents, info.currency)}` : ""),
              )}
            />
          )}

          {hasMovers && (
            <section className="card-surface p-5" data-binder-movers>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-lg font-extrabold text-white">
                  <NavIcon name="chart" className="h-5 w-5 text-brand-400" />
                  Movers in your binder
                </h2>
                <span className="text-xs text-slate-500">last 7 days</span>
              </div>
              {premium ? (
                <BinderMovers up={movers.up} down={movers.down} currency={info.currency} />
              ) : (
                <p className="text-sm text-slate-400">
                  {movers.up.length + movers.down.length} of your cards moved this week. Premium shows which ones rose and fell most, and by how much.{" "}
                  <Link href="/premium" prefetch={false} data-premium-cta="portfolio-movers" className="font-semibold text-brand-300 hover:underline">
                    See Premium →
                  </Link>
                </p>
              )}
            </section>
          )}

          {/* Your cards — a visual showcase, dearest first. */}
          <section>
            <div className="mb-3 flex items-end justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white">Your cards</h2>
              <span className="text-xs text-slate-500">{portfolio.holdings.length} {portfolio.holdings.length === 1 ? "entry" : "entries"} · dearest first</span>
            </div>
            <HoldingsGrid holdings={portfolio.holdings} currency={info.currency} />
            <p className="mt-3 text-[11px] text-slate-600">
              Values are the live lowest in-stock store price × the standard condition multiplier
              ({Object.entries(CONDITION_MULTIPLIER).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(" · ")}).
              The green/red chip shows how a card has moved since you paid for it, where you&apos;ve recorded that.
            </p>
          </section>
        </>
      )}

      {/* Add & edit your collection: quantity, condition, foil and what you paid
          (the "paid" price powers the profit/loss above). Handles its own empty
          state and "add a card" guidance, so it shows for new users too. */}
      {/* refreshPage: an edit re-renders this server page (debounced), so the
          headline, the holdings grid and "Since you bought" follow the edit
          instead of waiting for a manual reload. */}
      <MyCollection refreshPage />

      {/* Below the collection editor on purpose: sharing is something you do
          once the binder is worth showing, not the first thing you meet. */}
      <CollectionShare />
    </div>
  );
}
