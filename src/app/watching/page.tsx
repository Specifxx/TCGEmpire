import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Watchlist } from "@/components/Watchlist";
import { NavIcon } from "@/components/NavIcon";
import { PremiumNudgeCard } from "@/components/PremiumNudgeCard";
import { getPremiumNudge, nudgeCopy as watchedNudgeCopy } from "@/lib/premium-nudge";
import { isPremium, premiumCheckoutEnabled, premiumTierOf } from "@/lib/premium";
import { PremiumRiseLine } from "@/components/PremiumRiseLine";
import { PLUS_ON_SALE, ENTRY_TIER_NAME } from "@/lib/site";
import { DECK_WATCH_LIMIT, FREE_SEALED_WATCH_LIMIT, FREE_TARGET_ALERT_LIMIT, PLUS_TARGET_ALERT_LIMIT, SEALED_CHECK_CADENCE, SEALED_RRP_ONLY, SEALED_WATCH_LIMIT_PLUS, sealedWatchLimit } from "@/lib/alert-limits";
import { getCountry } from "@/lib/get-country";

import { getSealedGroups } from "@/lib/sealed-import";
import { DeckWatchList } from "@/components/DeckWatchList";
import { SealedWatchList, type SealedWatchName } from "@/components/SealedWatchList";
import { PremiumButton } from "@/components/PremiumButton";
import { WatchDigestToggle } from "@/components/WatchDigestToggle";
import { watchDigestArm } from "@/lib/watch-digest";
import { RegionLine } from "@/components/RegionLine";

// getCurrentUser() reads cookies(), so this route can never be cached. Declared
// explicitly rather than left to inference — a stray session read is what once
// killed ISR site-wide here.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My watchlist — cards you're tracking",
  description: "Every Riftbound card you're watching for a price drop, with the price you started tracking at.",
  // Personal page: never indexed. Deliberately NOT disallowed in robots.txt
  // either — a Disallow would stop Google seeing this noindex, which is exactly
  // how pages end up in the "Indexed, though blocked by robots.txt" bucket.
  robots: { index: false, follow: false },
};

// THE PATH IS /watching, NOT /watchlist, AND THAT IS DELIBERATE.
//
// next.config.js has redirected /watchlist -> /alerts (the price-alerts
// explainer) since long before this page existed, because "watchlist" is a
// keyword that page targets. Redirects in next.config.js are matched BEFORE
// routing, so a page at src/app/watchlist/ never renders at all — this one
// shipped dead, and every nav link pointing at it sent signed-in users to a
// marketing page instead of their own list.
//
// The obvious fix — delete the redirect — is the wrong one. It is
// `permanent: true`, i.e. a 308, which browsers cache indefinitely and which
// cannot be revoked from the server. Anyone who already hit /watchlist would
// keep being bounced to /alerts no matter what we serve there afterwards. So
// the personal page moves to a path that has never issued a redirect, and
// /watchlist keeps its SEO job pointing at the explainer.
//
// tests/watchlist.test.ts asserts no next.config.js redirect ever shadows an
// app route again.
export default async function WatchingPage() {
  const user = await getCurrentUser();
  // A redirect, not a blurred/gated page: an account wall rendered as content is
  // what the AdSense audit flags as a paywall.
  if (!user) redirect("/login?next=/watching");

  // What Deal Finder and Rising Cards say about THIS account's watched cards —
  // a Plus upsell for a free account, a link into the list for a member
  // (lib/premium-nudge.ts). Never fails the page.
  const member = isPremium(user);
  const onPlus = member && premiumTierOf(user) === "plus";
  // Quote Plus's limits only while Plus is sold, or to a member who has it
  // (Plus is off sale since 2026-10-23, PLUS_ON_SALE).
  const quotePlus = PLUS_ON_SALE || onPlus;
  const country = getCountry();
  const nudge =
    isPremium(user) || premiumCheckoutEnabled() ? await getPremiumNudge(user.id, getCountry()).catch(() => null) : null;
  const nudgeCopy = nudge ? watchedNudgeCopy(nudge, "watched", isPremium(user) ? "member" : "free") : null;
  const onPremium = member && premiumTierOf(user) === "premium";
  const sealedLimit = sealedWatchLimit(premiumTierOf(user));
  // A FREE or LAPSED owner keeps their sealed and deck watches (a free account's
  // oldest sealed watch is still checked, 2026-10-23; the rest are not), and
  // must be able to see and stop them: two cheap indexed counts, only for an
  // account that is not entitled to the section.
  const [lapsedSealed, lapsedDecks] = await Promise.all([
    member ? 0 : prisma.sealedWatch.count({ where: { userId: user.id } }).catch(() => 0),
    onPremium ? 0 : prisma.deckWatch.count({ where: { userId: user.id } }).catch(() => 0),
  ]);
  // Names for the sealed watches, from the self-cached groups read (called
  // directly — it caches itself; never wrapped). Only when there is a sealed
  // section to name: a member, or a free account holding a watch.
  const sealedNames: Record<string, SealedWatchName> = {};
  if (member || lapsedSealed > 0) {
    const groups = await getSealedGroups(country).catch(() => []);
    for (const g of groups) sealedNames[g.groupKey] = { name: g.name, lowestPriceCents: g.lowestPriceCents, msrpCents: g.msrpCents };
  }

  // The weekly watched-cards email (retention lever 3, lib/watch-digest.ts): offered to half the accounts only.
  const digestArm = watchDigestArm(user.id);
  const digestOn =
    digestArm === "offer"
      ? await prisma.watchDigestSub
          .findUnique({ where: { userId: user.id }, select: { optedOutAt: true } })
          .then((r) => Boolean(r && !r.optedOutAt))
          .catch(() => false)
      : false;

  return (
    <div className="mx-auto max-w-5xl">
      {/* LIST FIRST, PROSE FOLDED (owner, 2026-11-24: "I hate text heavy pages
          like this"). The page opens on the cards being watched; what triggers
          an email is four short chips, and the full rules (every word that used
          to sit above the list) live in "How alerts work" below, closed by
          default but in the server HTML. */}
      <div className="mb-4">
        <nav className="mb-3 flex items-center gap-1.5 text-xs text-slate-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-slate-300">Home</Link>
          <span>/</span>
          <span className="text-slate-300">My watchlist</span>
        </nav>
        <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
          <NavIcon name="heart" className="h-6 w-6 shrink-0 text-brand-400" />
          My watchlist
        </h1>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-300" aria-label="We email you when">
          {["New low", member ? "Your price" : `Your price · ${FREE_TARGET_ALERT_LIMIT} card`, "Back in stock", "Max 1 email a week"].map((c) => (
            <li key={c} className="rounded-full border border-ink-700 bg-ink-900/60 px-2.5 py-1">
              {c}
            </li>
          ))}
          <li>
            <a href="#how-alerts" className="inline-flex px-1 py-1 text-brand-400 hover:underline">
              How it works
            </a>
          </li>
        </ul>
      </div>
      <RegionLine />
      <InlineAds at="top" pageType="watching" className="mt-4" />

      <Watchlist />

      <PremiumRiseLine member={member || !premiumCheckoutEnabled()} className="mt-6" />

      {digestArm === "offer" && <WatchDigestToggle initialOn={digestOn} />}

      {(member || lapsedSealed > 0) && (
        <section id="sealed" aria-labelledby="sealed-h" className="card-surface mt-8 scroll-mt-header p-5">
          <h2 id="sealed-h" className="font-display text-lg font-bold text-white">
            Sealed
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Checked after every price update: back in stock after selling out everywhere, at RRP, at your target, or a real drop.
          </p>
          <div className="mt-3">
            <SealedWatchList names={sealedNames} limit={Number.isFinite(sealedLimit) ? sealedLimit : null} lapsed={!member} />
          </div>
        </section>
      )}

      {(onPremium || lapsedDecks > 0) && (
        <section id="decks" aria-labelledby="decks-h" className="card-surface mt-8 scroll-mt-header p-5">
          <h2 id="decks-h" className="font-display text-lg font-bold text-white">
            Decks
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Each list is re-priced delivered — cards and postage, across every store — after every price update, the way Best Basket
            prices it.
          </p>
          <div className="mt-3">
            <DeckWatchList lapsed={!onPremium} />
          </div>
        </section>
      )}

      {nudgeCopy && <PremiumNudgeCard {...nudgeCopy} member={isPremium(user)} surface="nudge:watchlist" className="mt-8" />}

      <details id="how-alerts" className="card-surface group mt-8 scroll-mt-header p-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold text-white">
          How alerts work
          <span aria-hidden className="text-slate-500 transition-transform group-open:rotate-180">⌄</span>
        </summary>
        {/* Matches the code (lib/price-alerts.ts, lib/alert-price.ts): the
            price is the cheapest in-stock Near Mint copy at a store we track,
            never eBay (an eBay or TCGplayer copy well under the shops is its own,
            labelled notice: lib/cheaper-watch.ts); "watching from" is PriceAlert.startPriceCents (older
            watches show their last-checked price, labelled as such); the free
            email is the weekly digest — a new low at least 5% and 50 minor
            units under the price we last emailed (for 30 days, then the drop
            anchor: where the price stood before the slide), a first listing (labelled pre-order before release) or a
            restock; the paid triggers — a target (free: FREE_TARGET_ALERT_LIMIT
            card, checked by the daily run; Plus: PLUS_TARGET_ALERT_LIMIT cards,
            Premium: any), a card at least 15% below TCGplayer market,
            and restocks — send after each price update, without the weekly
            wait. Snooze and pause are lib/alert-actions.ts and
            lib/alert-mute.ts. Plus is described by its real features wherever it is
            described (lineup marketing rule). */}
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-400">
          <li>
            A new low: the cheapest Near Mint copy at a store, at least 5% under the price we last told you. Also when a card is
            first listed, opens for pre-order or is back in stock. At most one email a week, naming the stores and postage.
          </li>
          <li>
            A much cheaper copy elsewhere: when eBay (postage counted), or TCGplayer in the US, is at least 15% under the cheapest
            shop, we show it on the card here and can add it to that same weekly email. Those links pay us a commission.
          </li>
          <li>
            {member ? (
              <>
                Set your own price on {onPlus ? `up to ${PLUS_TARGET_ALERT_LIMIT} cards` : "any card"} and we email you as soon as
                it&apos;s met — and when a card drops at least 15% below TCGplayer market, or is back in stock, after every price
                update.
              </>
            ) : (
              <>
                Your free account sets its own price on {FREE_TARGET_ALERT_LIMIT} card, and watches as many cards as you like.{" "}
                {PLUS_ON_SALE ? (
                  <>With Plus, set your own price on up to {PLUS_TARGET_ALERT_LIMIT} cards and hear as soon as</>
                ) : (
                  <>With Premium, set your own price on every card you watch and hear as soon as</>
                )}{" "}
                it&apos;s met, after every price update, and when one drops below TCGplayer market.
              </>
            )}
          </li>
          <li>
            Every email has one-tap links to stop watching a card or snooze it for 30 days; pause all emails above the list.
            Tap the heart on any card to stop watching it.
          </li>
        </ul>
      {/* WHAT YOU CAN WATCH (2026-09-29, "Premium works while you're away"):
          three kinds, each in one plain line, so someone new to the site can
          tell a card watch from a target from a sealed or deck watch without a
          popup. The paid kinds carry the ordinary PremiumButton, inline. */}
      <section aria-labelledby="what-h" className="mt-4" data-watch-explainer>
        <h2 id="what-h" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          What you can watch
        </h2>
        <ul className="mt-2 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
          <li>
            <strong className="text-white">Cards</strong> — free, as many as you like. An email when a card you watch hits a new
            low at a store. <strong className="text-white">A target</strong> ({quotePlus ? `free: ${FREE_TARGET_ALERT_LIMIT} card, Plus: ${PLUS_TARGET_ALERT_LIMIT}, Premium: any` : `free: ${FREE_TARGET_ALERT_LIMIT} card, Premium: any`}) is your
            own price: we email you as soon as a store has it there.
          </li>
          <li>
            <strong className="text-white">Sealed products</strong> — {quotePlus ? `free: ${FREE_SEALED_WATCH_LIMIT}, Plus: up to ${SEALED_WATCH_LIMIT_PLUS}, Premium: any` : `free: ${FREE_SEALED_WATCH_LIMIT} product, Premium: any number`}. Tap the
            heart on a box on /sealed: an email when it is back in stock after selling out everywhere, at RRP (the list price Riot or its distributor publishes;
            {SEALED_RRP_ONLY}), or at your price. Checked {SEALED_CHECK_CADENCE}, and every email says when the store was last read; a Discord stock bot
            may be faster.
            {!member && (
              <div className="mt-1.5">
                <PremiumButton tier="plus" surface="tip:watching" className="text-xs font-semibold text-brand-300 hover:underline">
                  See {ENTRY_TIER_NAME} →
                </PremiumButton>
              </div>
            )}
          </li>
          <li>
            <strong className="text-white">A whole deck</strong> — Premium, up to {DECK_WATCH_LIMIT} lists. Save a list from Best Basket
            or the deck pricer: we re-price it delivered (cards + postage) after every price update and email you when the total
            reaches your price.
            {!onPremium && (
              <div className="mt-1.5">
                <PremiumButton surface="tip:watching" className="text-xs font-semibold text-brand-300 hover:underline">
                  See Premium →
                </PremiumButton>
              </div>
            )}
          </li>
        </ul>
      </section>
      </details>
    </div>
  );
}
