import { silverPrice } from "@/lib/plans";
import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  isPremium,
  premiumCheckoutEnabled,
  premiumTrialEnabled,
  trialOfferedTo,
  premiumAnnualEnabled,
  premiumPlusEnabled,
  plusConfigured,
  plusAnnualEnabled,
  premiumTierOf,
  getPremiumSubscriptionDetails,
  subscriptionChargeLine,
  hasEverPaid,
  introEligibleFor,
  PREMIUM_TRIAL_DAYS,
  PREMIUM_TRIAL_FEE_CENTS,
  checkoutWaitingFor,
} from "@/lib/premium";
import { getCountry } from "@/lib/get-country";
import { premiumHeroLine, PREMIUM_HERO_HEADLINE, PREMIUM_HERO_SUBLINE, MONEY_BACK_LINE } from "@/lib/premium-plan-copy";
import { CtaZone, PremiumPageView } from "@/components/premium/PremiumPageClient";
import { FREE_PLANS_PER_MONTH } from "@/lib/basket-meter";
import { PremiumPricingCards } from "@/components/PremiumPricingCards";
import { PremiumPlanTable } from "@/components/premium/PremiumPlanTable";
import { PlanPage } from "@/components/plans/PlanPage";
import type { MemberInfo } from "@/components/plans/plan-adapter";
import { newPlanOfPrice, planLevel } from "@/lib/plan-level";
import { MemberDashboard } from "@/components/premium/MemberDashboard";
import { MemberExtras } from "@/components/premium/MemberExtras";
import { ManageSubscriptionButton } from "@/components/ManageSubscriptionButton";
import { SubscriptionActions } from "@/components/SubscriptionActions";
import { PremiumTicks } from "@/components/PremiumTicks";
import { cookies } from "next/headers";
import { CreatorCodeBox } from "@/components/CreatorCodeBox";
import { findActiveAffiliate } from "@/lib/creator-affiliate";
import { AFFILIATE_COOKIE, normaliseAffiliateCode } from "@/lib/creator-affiliate-code";
import {
  SITE_URL,
  PLUS_ON_SALE,
  PREMIUM_PRICE_AMOUNT,
  PREMIUM_PRICE_PERIOD,
  PREMIUM_ANNUAL_AMOUNT,
  PREMIUM_NEXT_PRICE_AMOUNT,
  PREMIUM_NEXT_ANNUAL_AMOUNT,
  TIER_NAMES,
  tierMonthlyAmount,
  premiumPriceIncreaseAnnounced,
  premiumLockInLine,
  premiumLockInHeadline,
  premiumTrialFee,
  trialDaysPhrase,
  premiumEffectiveMonthly,
  annualSavingPct,
  annualMonthsFreeLabel,
  introOfferEnabled,
  introAmountOffCents,
} from "@/lib/site";
import {
  DECK_WATCH_LIMIT,
  PLUS_TARGET_ALERT_LIMIT,
  SEALED_CHECK_CADENCE,
  SEALED_RRP_MARKETS,
  SEALED_WATCH_LIMIT_PLUS,
} from "@/lib/alert-limits";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ldJson } from "@/lib/jsonld";
import { CheckoutWaitingLine } from "@/components/premium/CheckoutWaitingLine";
import { PremiumRecoveryBeacon } from "@/components/PremiumRecoveryBeacon";
import { AppPremiumNotice } from "@/components/AppPremiumNotice";
import { freeWeekMayCheckout } from "@/lib/premium-free-week-server";
import { PremiumPasses, PassTimeLeft, PassReturn } from "@/components/PremiumPasses";
import { publicPassOffers } from "@/lib/premium-pass";
import { PASS_USER_SELECT, passOffersForUser, premiumSourceFor } from "@/lib/premium-pass-server";
import { premiumStartHref } from "@/lib/premium-start";
import { DealFinderName } from "@/components/DealFinderName";

export const dynamic = "force-dynamic";

// The prices are US dollars (lib/site.ts display amounts, read from the same
// env-overridable constants as the pricing cards). "$9.99" reads as local
// dollars in AU, CA and SG, so the metadata says US$.
const usd = (amount: string) => (amount.startsWith("$") ? `US${amount}` : amount);
const PRICE_LINE = premiumAnnualEnabled()
  ? `${usd(PREMIUM_PRICE_AMOUNT)}/month or ${usd(PREMIUM_ANNUAL_AMOUNT)}/year (${usd(premiumEffectiveMonthly())}/mo)`
  : `${usd(PREMIUM_PRICE_AMOUNT)}/month`;
const TRIAL_LINE = premiumTrialEnabled() && PREMIUM_TRIAL_FEE_CENTS === 0 ? `${PREMIUM_TRIAL_DAYS} days free, ` : "";
const META_TITLE = `RiftCompare Premium: ${TRIAL_LINE ? `${PREMIUM_TRIAL_DAYS} days free, then ` : ""}${usd(PREMIUM_PRICE_AMOUNT)}/mo`;
// Premium-only while Plus is off sale (PLUS_ON_SALE, 2026-10-23).
const META_DESCRIPTION = PLUS_ON_SALE
  ? "Compare Riftbound card prices across every store, free, and track what your binder is missing. Plus and Premium watch prices for you: your own target price on cards, sealed products back in stock or at RRP, and (Premium) a whole deck's delivered total re-priced after every update, the store-by-store plan for a deck or the rest of a set, at the condition you'll play."
  : `The lowest delivered price for your whole Riftbound list, alerts when a card, sealed box or deck hits your price, every card below market. ${PRICE_LINE}; ${TRIAL_LINE}cancel anytime. Comparing prices stays free.`;

export const metadata: Metadata = {
  title: META_TITLE,
  description: META_DESCRIPTION,
  alternates: pageAlternates("/premium"),
  openGraph: pageOpenGraph({ title: META_TITLE, description: META_DESCRIPTION, url: "/premium" }),
};

// The Product JSON-LD's per-tier descriptions: each names only what that tier
// really gets (TIER_COMPARISON's rows), so a rich result can't credit Plus
// with Premium's list tools or leave its ad-free benefit out.
const PLUS_OFFER_DESCRIPTION = `Plus: an unlimited watchlist and portfolio (so a whole set fits in the set tracker), target-price alerts on up to ${PLUS_TARGET_ALERT_LIMIT} watched cards, sealed watches on up to ${SEALED_WATCH_LIMIT_PLUS} products (back in stock, at RRP in ${SEALED_RRP_MARKETS}, or at your price, checked ${SEALED_CHECK_CADENCE}), the full Deal Finder and Rising Cards lists, and ${FREE_PLANS_PER_MONTH} store-by-store Best Basket plans a month.`;
const PREMIUM_OFFER_DESCRIPTION = `Premium: everything in Plus, plus a deck price watch (up to ${DECK_WATCH_LIMIT} saved lists re-priced delivered after every price update, emailed at your price), unlimited target-price alerts and sealed watches, unlimited store-by-store plans for the cheapest delivered order (Best Basket, Buy this list and Finish this set, at the minimum condition you set; a free account or Plus gets ${FREE_PLANS_PER_MONTH} a month), and Demand Finder's most searched and most viewed cards.`;
const PREMIUM_STANDALONE_DESCRIPTION =
  "An unlimited watchlist and portfolio, target-price alerts, sealed watches, a deck price watch, the full Deal Finder and Rising Cards lists, Best Basket's store-by-store plan, Buy this list and Demand Finder.";

// "6 Sep 2026" — same convention admin/premium/page.tsx already uses for this
// exact field, so a user's own account page and the admin's view of the same
// account never disagree on how a date reads.
const fmtDate = (d: Date) => d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

// The comparison's headline rows (PremiumTicks names; every other row sits
// under "Every other feature and limit"): what decides a purchase — free price
// comparison and the basics against Premium's delivered order, bulk pricing,
// alerts, deals, unlimited tracking with history. Best Basket and
// bulk pricing lead (2026-10-25: what members buy it for). Cells are
// TIER_COMPARISON's own.
const HEADLINE_TICK_ROWS = [
  "Compare prices across every store",
  "Best Basket & Buy this list plans",
  "Bulk price a list",
  "Finish this set plans",
  "Target-price alerts",
  "Sealed watches",
  "Deck price watch",
  "Deal Finder & Rising Cards",
  "Watchlist",
  "Portfolio",
  "Price history",
];

// WHO GETS WHICH PAGE (2026-12-30, owner: "it takes forever to load"). A visitor with no session, no remembered creator code and no
// ?code= never reaches this file: next.config.js serves /premium from ./plans, a stored copy that waits for nothing. This one reads the
// account, its passes and Stripe, so it sends the frame at once and fills it in when they answer.
export default function PremiumPage({ searchParams }: { searchParams?: { keep?: string; code?: string } }) {
  return (
    <Suspense fallback={<PremiumLoading />}>
      <PremiumAccount searchParams={searchParams} />
    </Suspense>
  );
}

function PremiumLoading() {
  return (
    <div className="mx-auto max-w-7xl" aria-busy="true" data-premium-loading>
      <Breadcrumbs trail={[{ name: "Premium", href: "/premium" }]} />
      <p className="sr-only" role="status">Loading your Premium page</p>
      <div className="mx-auto mt-10 h-10 w-72 max-w-full animate-pulse rounded-lg bg-ink-800 motion-reduce:animate-none" />
      <div className="mx-auto mt-4 h-4 w-96 max-w-full animate-pulse rounded bg-ink-800 motion-reduce:animate-none" />
      <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-ink-900 motion-reduce:animate-none" />)}
      </div>
    </div>
  );
}

async function PremiumAccount({ searchParams }: { searchParams?: { keep?: string; code?: string } }) {
  const user = await getCurrentUser();
  // The visitor's market (the existing country resolution, no new geo lookup):
  // US leads with the watches, everywhere else with Best Basket.
  const market = getCountry();
  const already = isPremium(user);
  const checkoutLive = premiumCheckoutEnabled();
  const [dbUser, passUser] = user
    ? await Promise.all([
        prisma.user.findUnique({ where: { id: user.id }, select: { trialStartedAt: true, stripeCustomerId: true } }),
        prisma.user.findUnique({ where: { id: user.id }, select: PASS_USER_SELECT }).catch(() => null),
      ])
    : [null, null];
  const trialEligible = !!user && !already && (await trialOfferedTo(dbUser));
  // A brand-new account has, by definition, never started a trial before — so
  // unlike trialEligible (which requires a signed-in user to check their own
  // trialStartedAt), a signed-out visitor is trial-available on the strength
  // of premiumTrialEnabled() alone. Used to decide the pricing-card headline and
  // the signed-out CTA copy; trialEligible still gates the actual checkout
  // flow once someone is signed in.
  const trialAvailable = !already && (await trialOfferedTo(user ? dbUser : null));
  const priceNumeric = PREMIUM_PRICE_AMOUNT.replace(/[^0-9.]/g, "") || "4.99";
  const compactPrice = `${PREMIUM_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD === "month" ? "mo" : PREMIUM_PRICE_PERIOD}`;
  const annualLive = premiumAnnualEnabled();
  const annualCompact = `${PREMIUM_ANNUAL_AMOUNT}/yr`;
  // A free-week member (lib/premium-free-week.ts, the 2-16 Dec 2026 test) is offered the card trial before the week
  // ends: the comp card below names the date and gives one button. Nobody else's page changes.
  const freeWeekKeep = !!user && already && checkoutLive && (await freeWeekMayCheckout(user).catch(() => false));
  // The same trial rules checkout applies (days, fee, one per account), never a promise of its own.
  const freeWeekTrial = freeWeekKeep && (await trialOfferedTo(dbUser));
  const freeWeekThen = annualLive ? annualCompact : compactPrice;
  const freeWeekLine = !freeWeekTrial
    ? `Keep it for ${freeWeekThen}. Cancel any time.`
    : PREMIUM_TRIAL_FEE_CENTS > 0
      ? `Keep it: ${trialDaysPhrase(PREMIUM_TRIAL_DAYS)} for ${premiumTrialFee(PREMIUM_TRIAL_FEE_CENTS)}, then ${freeWeekThen}. Cancel any time before the trial ends.`
      : `Keep it with ${trialDaysPhrase(PREMIUM_TRIAL_DAYS)} more free, then ${freeWeekThen}. Cancel any time before the trial ends.`;
  const plusLive = premiumPlusEnabled();
  const plusAnnualLive = plusAnnualEnabled();
  const plusPriceNumeric = tierMonthlyAmount("plus").replace(/[^0-9.]/g, "") || "2.99";
  // Real Stripe read, only for someone who's actually Premium right now — see
  // the function's own header for why this is a SEPARATE query from the
  // annual-switch nudge's (that one deliberately excludes trialing subs; this
  // one is a Premium user's own account and must show a trial truthfully too).
  const subDetails = already && dbUser?.stripeCustomerId ? await getPremiumSubscriptionDetails(dbUser.stripeCustomerId) : null;
  // A subscription set to end gets a one-click "Keep" (api/premium/resume).
  // The price it quotes is what keeping will really charge: the intro price
  // when resume will attach it (monthly, never paid, no discount yet — the
  // same rule as checkout), else whatever the subscription already carries.
  let keepOffer: { line: string; from: string } | null = null;
  if (subDetails?.cancelAtPeriodEnd) {
    const introOnKeep =
      introOfferEnabled() &&
      subDetails.interval === "month" &&
      subDetails.introAmountOff === 0 &&
      subDetails.unitAmount != null &&
      !(await hasEverPaid(dbUser?.stripeCustomerId));
    const line = subscriptionChargeLine({
      ...subDetails,
      introAmountOff: introOnKeep ? introAmountOffCents(subDetails.unitAmount!) : subDetails.introAmountOff,
    });
    if (line) keepOffer = { line, from: fmtDate(subDetails.currentPeriodEnd) };
  }
  const currentTier = premiumTierOf(user);
  // The half-price intro, quoted only to viewers checkout would give it to.
  const introEligible = !already && (await introEligibleFor(dbUser));
  // A creator code remembered from a creator's link (/r/CODE) or the code box
  // (lib/creator-affiliate.ts). One indexed read, only when the cookie is set.
  const savedCode = !already ? normaliseAffiliateCode(cookies().get(AFFILIATE_COOKIE)?.value) : null;
  const creator = savedCode ? await findActiveAffiliate(savedCode).catch(() => null) : null;
  // The Collectr-style page, for anyone who has not bought while Premium is the one plan.
  const landing = !already && !plusLive;
  // What Silver costs today (the display amounts turn over with the announced rise).
  const amount = (v: string) => Number(v.replace(/[^0-9.]/g, ""));
  const silver = silverPrice();
  // One-off passes (lib/premium-pass.ts, 2026-12-11): what this account may buy (none for a subscriber), or the open list
  // for a signed-out visitor; and where a member's Premium comes from, so a pass shows its end and no billing button.
  // An unpaid checkout in the last 14 days (A49): one inline line at the top of this page, never a pop-up.
  const checkoutWaiting = checkoutLive && !already ? await checkoutWaitingFor(user).catch(() => false) : false;
  const passOffers = !checkoutLive ? [] : passUser ? await passOffersForUser(passUser).catch(() => []) : publicPassOffers();
  const passSource = already && passUser && !user?.isAdmin ? await premiumSourceFor(passUser).catch(() => null) : null;
  const onPass = passSource === "pass" || passSource === "lifetime";
  // THE LOCK-IN NOTE, AT THE TOP OF THE PLAN CARD (owner, 2026-12-11: "noones gonna scroll down and see it"): announced-only,
  // never to a member (DECISIONS.md, 2026-09-26 and 2026-12-08). The landing puts it inside the plan card; the Plus page
  // shows it above the cards. One slim block: the headline, then the full sentence with the date and both new prices.
  const riseNote = !already && premiumPriceIncreaseAnnounced() && (
    <p className="pl-note" data-rise>
      <strong>{premiumLockInHeadline()}</strong> {premiumLockInLine()}
    </p>
  );
  // A MEMBER STILL SEES THE PLANS (owner, 2026-12-17: "we should still have the prices and page home despite saying you're
  // premium so people have the option to change plans"). Under the account card, the same plan card and page a visitor sees,
  // in member mode (ProPricePicker's MemberPlan): their own plan marked, monthly to annual in place, the rest through Stripe's
  // portal, and a checkout button only where checkout itself would take them (a pass holder or free-week member). Never a
  // second subscription. Plus-era pages (plusLive) keep SubscriptionActions alone.
  const memberPlan =
    already && user && !plusLive
      ? {
          canCheckout: freeWeekKeep,
          current: subDetails ? (subDetails.interval === "year" ? ("annual" as const) : subDetails.interval === "month" ? ("monthly" as const) : null) : null,
          canSwitchAnnual:
            !!subDetails &&
            annualLive &&
            subDetails.interval === "month" &&
            subDetails.status !== "trialing" &&
            !subDetails.cancelAtPeriodEnd &&
            subDetails.tier === "premium" &&
            (currentTier ?? "premium") === "premium",
          canManage: checkoutLive && !!subDetails,
        }
      : null;
  const memberInfo: MemberInfo | null = memberPlan && {
    level: planLevel(user) ?? "silver",
    billing: memberPlan.current === "annual" ? "year" : memberPlan.current === "monthly" ? "month" : null,
    canCheckout: memberPlan.canCheckout,
    trial: freeWeekTrial,
    canUpgradeGold: planLevel(user) === "silver" && subDetails?.status === "active" && !subDetails.cancelAtPeriodEnd,
    canSwitchAnnual: memberPlan.canSwitchAnnual && planLevel(user) === "silver",
    canManage: memberPlan.canManage,
    canGoSilver: subDetails?.status === "active" && !subDetails.cancelAtPeriodEnd && newPlanOfPrice(subDetails.priceId) === "gold",
    ending: !!subDetails?.cancelAtPeriodEnd,
    canKeep: !!keepOffer,
    until: (subDetails?.currentPeriodEnd ?? user?.premiumUntil)?.toISOString() ?? null,
    source: onPass ? (passSource as "pass" | "lifetime") : subDetails ? "subscription" : null,
    who: user?.email ?? null,
  };
  // The full account card stays for what the dashboard's one line cannot say: a trial, an old Plus plan, a free week, admin access.
  // A pass or an earned day is the dashboard's own: its end, and the button that keeps it (2027-01-02).
  const accountCard = !memberPlan || !!user?.isAdmin || (freeWeekKeep && passSource !== "pass") || subDetails?.status === "trialing" || subDetails?.tier === "plus" || currentTier === "plus";
  // A member who may check out again (pass holder, free week) still sees the price-rise note; nobody already paying is re-priced.
  const memberRiseNote = memberPlan?.canCheckout && premiumPriceIncreaseAnnounced() && (
    <p className="pl-note" data-rise>
      <strong>{premiumLockInHeadline()}</strong> {premiumLockInLine()}
    </p>
  );

  return (
    <div className={`mx-auto ${landing || memberPlan ? "max-w-7xl" : "max-w-4xl"}`}>
      <PremiumRecoveryBeacon />
      <AppPremiumNotice />
      <Breadcrumbs trail={[{ name: "Premium", href: "/premium" }]} />
      <PassReturn />
      {checkoutWaiting && <CheckoutWaitingLine onPremiumPage />}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson(
            {
              "@context": "https://schema.org",
              "@type": "Product",
              name: plusLive ? "RiftCompare Plus and Premium" : "RiftCompare Premium",
              description: plusLive ? `${PLUS_OFFER_DESCRIPTION} ${PREMIUM_OFFER_DESCRIPTION}` : PREMIUM_STANDALONE_DESCRIPTION,
              brand: { "@type": "Organization", name: "RiftCompare", url: SITE_URL },
              // One Offer per live tier, each describing only what THAT tier
              // gets — the old single description listed the Premium tools and
              // ad-free together, which read as though Plus had neither. An
              // array with Premium alone reads the same as the old single
              // Offer object once Plus is unconfigured.
              offers: plusLive
                ? [
                    {
                      "@type": "Offer",
                      name: "RiftCompare Plus",
                      description: PLUS_OFFER_DESCRIPTION,
                      price: plusPriceNumeric,
                      priceCurrency: "USD",
                      url: `${SITE_URL}/premium`,
                      availability: "https://schema.org/InStock",
                    },
                    {
                      "@type": "Offer",
                      name: "RiftCompare Premium",
                      description: PREMIUM_OFFER_DESCRIPTION,
                      price: priceNumeric,
                      priceCurrency: "USD",
                      url: `${SITE_URL}/premium`,
                      availability: "https://schema.org/InStock",
                    },
                  ]
                : {
                    "@type": "Offer",
                    name: "RiftCompare Premium",
                    description: PREMIUM_STANDALONE_DESCRIPTION,
                    price: priceNumeric,
                    priceCurrency: "USD",
                    url: `${SITE_URL}/premium`,
                    availability: "https://schema.org/InStock",
                  },
            },
          ),
        }}
      />

      {/* THE CONVERSION REDESIGN (2026-10-23, DECISIONS.md "/premium, rebuilt to
          convert, honestly"; supersedes the plans-first order of 2026-09-29 and
          "/premium, 70% simpler"). For a visitor who has not bought, in this
          order: the outcome headline, live stats, ONE checkout button with its
          terms; then proof they can check (today's top deals, a demo on their
          own list, the pays-for-itself line only when today's numbers support
          it); then the plans, the comparison, a sample alert and the FAQ.
          EVERY NUMBER IS LIVE OR COMPUTED from configured prices; anything
          unavailable is left out. A member sees their own tier and account
          card instead, unchanged.

          google-anno-skip keeps Google's ad-intent chips out of the sales copy
          (ad-free-boot.ts, AD_INTENTS_SKIP_CLASS). */}
      {/* /premium IS ONE PLAN TABLE AND ONE COMPARISON (2026-10-25, owner: "way
          too much going on … there doesn't need to be a repeat of information …
          we just need one [button] at the very top … a price comparison table at
          the very top … an annual and monthly plan table, and then the
          comparison between features, and that's it. Nothing else"). DECISIONS.md,
          "/premium is one plan table and one comparison". Supersedes the
          2026-10-23 conversion redesign (hero price, proof strip, deals teaser,
          savings demo, alert preview, sticky bar, FAQ): every one of them said
          again what the plan cards and the table say. A member still sees their
          own tier and account card.

          google-anno-skip keeps Google's ad-intent chips out of the sales copy
          (ad-free-boot.ts, AD_INTENTS_SKIP_CLASS). */}
      <div className="google-anno-skip">
      {/* THE COLLECTR-STYLE PRO PAGE (2026-10-26, owner): a visitor who has not
          bought sees ProLanding (hero with the price switch and one gold
          button, the features, Free beside Premium), then the creator code. A
          member, or a site selling Plus again, keeps the page below. */}
      {landing ? (
        <>
          <PremiumPageView signedIn={!!user} />
          <CtaZone location="pricing">
            <PlanPage
              silver={silver}
              note={riseNote}
              passes={passOffers.length > 0}
              guarantee={MONEY_BACK_LINE}
              checkoutLive={checkoutLive}
            />
          </CtaZone>
          <details className="mx-auto mt-3 max-w-md" open={!!creator || !!searchParams?.code}>
            <summary className="mx-auto w-fit cursor-pointer text-xs font-semibold text-slate-400 hover:text-slate-200">Have a creator code?</summary>
            <div className="mt-2">
              <CreatorCodeBox
                initial={creator ? { code: creator.code, name: creator.name, percentOff: creator.percentOff } : null}
                fromUrl={normaliseAffiliateCode(searchParams?.code)}
              />
            </div>
          </details>
        </>
      ) : (
      <>
      {/* A MEMBER'S /premium IS THEIR DASHBOARD (2026-12-25, owner: "when they click premium, they immediately enter the dashboard, and
          then within the dashboard, they have the option to like change the plan"). DECISIONS.md, 2026-12-25. */}
      {memberInfo && user && (
        <MemberDashboard
          member={memberInfo}
          region={market}
          silver={silver}
          note={memberRiseNote || null}
          passes={passOffers.length > 0}
          guarantee={MONEY_BACK_LINE}
          checkoutLive={checkoutLive}
        >
          <MemberExtras user={user} country={market} />
        </MemberDashboard>
      )}
      {!memberPlan && (
      <div id="premium-hero" className="text-center">
        {!already && (
          <span className="chip mb-2 inline-flex bg-gold/15 text-[11px] font-extrabold uppercase tracking-widest text-gold">
            ✦ RiftCompare Premium
          </span>
        )}
        <h1 className="mx-auto max-w-3xl font-display text-3xl font-extrabold leading-tight text-white sm:text-5xl">
          {already ? `You're ${TIER_NAMES[currentTier ?? "premium"]}` : `${PREMIUM_HERO_HEADLINE}.`}
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-snug text-slate-300 sm:mt-3 sm:text-lg">
          {already ? "Thanks for supporting RiftCompare." : plusLive ? premiumHeroLine(market, plusLive) : PREMIUM_HERO_SUBLINE}
        </p>
      </div>
      )}

      {!already && (
        <>
          <PremiumPageView signedIn={!!user} />
          {/* /dashboard and MoversToolsCta link to #top-pricing. */}
          <section id="top-pricing" aria-label="Premium plans" className="scroll-mt-header mt-8">
            {riseNote && <div className="mx-auto max-w-2xl">{riseNote}</div>}
            <CtaZone location="pricing">
              {plusLive ? (
                <PremiumPricingCards
                  plusLive={plusLive}
                  plusAnnualLive={plusAnnualLive}
                  annualLive={annualLive}
                  checkoutLive={checkoutLive}
                  signedIn={!!user}
                  trialEligible={trialEligible}
                  trialAvailable={trialAvailable}
                  trialDays={PREMIUM_TRIAL_DAYS}
                  trialFeeCents={PREMIUM_TRIAL_FEE_CENTS}
                  introEligible={introEligible}
                  market={market}
                  tickRows={HEADLINE_TICK_ROWS}
                />
              ) : (
                <PremiumPlanTable
                  annualLive={annualLive}
                  checkoutLive={checkoutLive}
                  signedIn={!!user}
                  trialEligible={trialEligible}
                  trialAvailable={trialAvailable}
                  trialDays={PREMIUM_TRIAL_DAYS}
                  trialFeeCents={PREMIUM_TRIAL_FEE_CENTS}
                  introEligible={introEligible}
                  tickRows={HEADLINE_TICK_ROWS}
                />
              )}
            </CtaZone>
            <p className="mt-3 text-center text-sm text-slate-400">
              One membership, two sites: Premium also works on{" "}
              <a href="https://dexcompare.io/premium" className="underline">DexCompare</a> (back-in-stock alerts and a watch list for Pokémon sealed).
            </p>
            {/* The terms, said once: what happens today, the way out, who takes the money. */}
            <p className="mx-auto mt-4 max-w-2xl text-center text-xs font-semibold text-slate-400" data-premium-terms>
              {MONEY_BACK_LINE} · Cancel anytime in two clicks · Secure payment by Stripe · Prices in US dollars
            </p>
            {/* Creator codes (2026-10-16): 20% off at checkout. Open when a code is remembered. */}
            <details className="mx-auto mt-3 max-w-md" open={!!creator || !!searchParams?.code}>
              <summary className="mx-auto w-fit cursor-pointer text-xs font-semibold text-slate-400 hover:text-slate-200">Have a creator code?</summary>
              <div className="mt-2">
                <CreatorCodeBox
                  initial={creator ? { code: creator.code, name: creator.name, percentOff: creator.percentOff } : null}
                  fromUrl={normaliseAffiliateCode(searchParams?.code)}
                />
              </div>
            </details>
          </section>
        </>
      )}

      </>
      )}

      {/* The Plus page (landing off) keeps the passes as their own section under the plans; the landing has them in the card. */}
      {!already && !landing && <PremiumPasses offers={passOffers} signedIn={!!user} />}

      {/* Your subscription — real account detail, not just "you're Premium".
          Three honest states, never blurred into one another:
            • admin access (bypasses billing entirely, isPremium()'s own rule)
            • a real Stripe subscription (trial or paid, monthly or annual,
              renewing or already set to lapse) — the live read above
            • a comp grant with no Stripe subscription behind it at all
              (feedback/referral reward) — states the date and nothing else,
              since there is no plan/renewal to describe. */}
      {already && user && accountCard && (
        <div className="mx-auto mt-6 max-w-md rounded-xl border border-ink-700 bg-ink-900 px-5 py-4 text-center">
          <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Your subscription</div>
          {user.isAdmin ? (
            <p className="mt-2 text-sm text-slate-300">Admin access — every Premium feature, no subscription required.</p>
          ) : subDetails ? (
            <div className="mt-2 space-y-1 text-sm text-slate-300">
              {/* The tier NAMED here is the effective one (currentTier), which a
                  hand-set floor can raise above what the subscription's price
                  says — a grandfathered $4.99 account really is on Premium, and
                  its own membership card is the last place that should argue. */}
              <p className="font-semibold text-white">
                {TIER_NAMES[currentTier ?? subDetails.tier]} ·{" "}
                {subDetails.status === "trialing"
                  ? subDetails.trialFeeCents > 0
                    ? `Trial · ${premiumTrialFee(subDetails.trialFeeCents)} paid`
                    : "Free trial"
                  : subDetails.interval === "year"
                  ? "Annual plan"
                  : "Monthly plan"}
              </p>
              {/* CANCELLING IS CHECKED FIRST (2026-09-24). The trial branch used
                  to come first, so a trialist who switched renewal off in the
                  portal came back to "Converts to $9.99/mo on <date>" — the
                  opposite of what they had just done. 5 of the 6 cancelled
                  trials at the time were exactly this case. */}
              <p>
                {subDetails.cancelAtPeriodEnd ? (
                  subDetails.status === "trialing" ? (
                    <>Trial ends {fmtDate(subDetails.currentPeriodEnd)} — no further charge</>
                  ) : (
                    <>Access ends {fmtDate(subDetails.currentPeriodEnd)} — won&apos;t renew</>
                  )
                ) : subDetails.status === "trialing" ? (
                  <>
                    Converts to {subscriptionChargeLine(subDetails) ?? (subDetails.interval === "year" ? annualCompact : compactPrice)} on{" "}
                    {fmtDate(subDetails.currentPeriodEnd)}
                  </>
                ) : (
                  <>Renews {fmtDate(subDetails.currentPeriodEnd)}</>
                )}
              </p>
              {/* Also the EFFECTIVE tier, so a grandfathered account is never
                  offered an "upgrade" to something it already has — and a
                  floored account is never offered a downgrade that its floor
                  would silently undo. Both would be real money changing hands
                  for no change in access. */}
              {/* A grandfathered Plus member: Premium access, Plus price. */}
              {subDetails.tier === "plus" && currentTier === "premium" && (
                <p className="text-xs text-slate-400" data-plus-grandfathered>
                  You keep your original Plus price, with everything in Premium included.
                </p>
              )}
              <SubscriptionActions
                tier={currentTier ?? subDetails.tier}
                interval={subDetails.interval}
                plusLive={plusLive && !user.premiumTierFloor}
                upgradeLive={plusConfigured() && !user.premiumTierFloor}
                annualAvailable={subDetails.tier === "plus" ? plusAnnualLive : annualLive}
                targetAnnualAvailable={(currentTier ?? subDetails.tier) === "plus" ? annualLive : plusAnnualLive}
                canManageBilling={checkoutLive}
                trialing={subDetails.status === "trialing"}
                keep={keepOffer}
                highlightKeep={searchParams?.keep === "1"}
              />
            </div>
          ) : user.premiumUntil && passSource === "lifetime" ? (
            <p className="mt-2 text-sm text-slate-300" data-pass-lifetime>Founder Lifetime · Premium for good, nothing renews or to cancel.</p>
          ) : user.premiumUntil && passSource === "pass" ? (
            // A one-off pass (lib/premium-pass.ts): it simply ends. The exact end, the time left, and more time to add.
            <div className="mt-2 space-y-1 text-sm text-slate-300" data-pass-member>
              <p className="font-semibold text-white">Premium pass · doesn&apos;t renew</p>
              <p>
                Ends {user.premiumUntil.toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" })} ·{" "}
                <PassTimeLeft until={user.premiumUntil.toISOString()} />
              </p>
              <p className="text-xs text-slate-400">Nothing to cancel. Buy another pass to add time, or subscribe to keep Premium going.</p>
            </div>
          ) : user.premiumUntil ? (
            // A comp grant — no Stripe subscription behind it, so there is no
            // plan or renewal to describe, only the date it runs to. It DOES
            // have a tier though (grantPremiumDays stamps one), and saying
            // "Premium" at a Plus comp was simply wrong.
            <>
              <p className="mt-2 text-sm text-slate-300">
                {freeWeekKeep ? "Your free Premium week ends" : `${TIER_NAMES[currentTier ?? "premium"]} until`} {fmtDate(user.premiumUntil)}
              </p>
              {freeWeekKeep && (
                <div className="mt-3 space-y-2" data-free-week>
                  <p className="text-xs text-slate-400">{freeWeekLine}</p>
                  <Link href={premiumStartHref({ tier: "premium", plan: annualLive ? "annual" : "monthly", src: "premium-page", back: "/premium" })} className="btn-primary inline-flex">
                    Keep Premium
                  </Link>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Member quick links — only what this member can actually open. Best
          Basket's plan and Demand Finder are dropped for a Plus member rather than left to bounce
          them into an upsell wall from their own membership page; the upgrade
          path is the SubscriptionActions card above, which states the price. */}
      {already && !memberPlan && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm">
          <Link href="/dashboard" className="btn-primary">◆ Your dashboard</Link>
          <Link href="/tools/deal-finder" className="btn-ghost"><DealFinderName /></Link>
          <Link href="/tools/rising" className="btn-ghost">Rising Cards</Link>
          <Link href="/watching" className="btn-ghost">Watchlist &amp; target alerts</Link>
          <Link href="/tools/best-basket" className="btn-ghost">Best Basket</Link>
          {currentTier !== "plus" && <Link href="/tools/demand" className="btn-ghost">Demand Finder</Link>}
          <Link href="/portfolio" className="btn-ghost">Portfolio</Link>
          <Link href="/portfolio/sets" className="btn-ghost">Set checklist</Link>
          {checkoutLive && !onPass && <ManageSubscriptionButton />}
        </div>
      )}

      {already && passSource === "pass" && !memberPlan && <PremiumPasses offers={passOffers} signedIn heading="Add more time" />}

      {/* A Plus member sees what Premium adds, as the same ticks. */}
      {already && currentTier === "plus" && (
        <section className="mx-auto mt-8 max-w-3xl" aria-label="What Premium adds">
          <PremiumTicks showPlus prices={{ plus: `${tierMonthlyAmount("plus")}/mo`, premium: `${PREMIUM_PRICE_AMOUNT}/mo` }} you="plus" selected="premium" />
        </section>
      )}

      {/* Footer note: members only (the sales page is the table and nothing else). */}
      {already && (
      <p className="mx-auto mt-8 max-w-xl text-center text-xs leading-relaxed text-slate-500">
        {already ? (
          <>{memberPlan ? <>Update your card or cancel anytime in Billing, above.</> : <>Update your card or cancel anytime via &ldquo;Manage subscription&rdquo; above.</>} </>
        ) : null}
        <Link href="/blog/riftcompare-premium-explained" className="text-slate-400 hover:underline">Every feature, explained</Link>
        {" · "}
        <Link href="/contact" className="text-slate-400 hover:underline">Get in touch</Link>
      </p>
      )}
      </div>
    </div>
  );
}
