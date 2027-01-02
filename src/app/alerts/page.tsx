import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL, PLUS_ON_SALE, ENTRY_TIER_NAME } from "@/lib/site";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { AnswerBox } from "@/components/AnswerBox";
import { AlertsSignupCta } from "@/components/AlertsSignupCta";
import { RelatedGuides } from "@/components/RelatedGuides";
import { guidesForTool } from "@/lib/content/tool-guides";
import { faqPage, ldJson, webPage } from "@/lib/jsonld";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";
import { FREE_TARGET_ALERT_LIMIT, PLUS_TARGET_ALERT_LIMIT } from "@/lib/alert-limits";
import { PREMIUM_TRIAL_DAYS, premiumTrialEnabled } from "@/lib/trial-config";
import { DealFinderName } from "@/components/DealFinderName";

// Watchlists & price alerts had no page of their own. The FEATURE shipped long
// ago — PriceWatchButton on every card tile, PriceAlertModal on the card page,
// the price-alerts cron — but there was nowhere to link the words "set a price
// alert" to, so every article that wanted to mention it either linked to
// /browse (wrong) or didn't link at all. This is that destination: an
// explainer that also happens to be the landing page for "riftbound price
// alert" style queries, which nothing on the site was answering.
//
// EVERY SENTENCE HERE DESCRIBES CODE THAT RUNS (lib/price-alerts.ts). The
// trigger is the ALERT PRICE (lib/alert-price.ts) — the cheapest in-stock Near
// Mint ITEM price at a store, no postage — so nothing here may say "shipping
// included" (it did, three times, until 2026-09-25); the email adds each
// store's postage and delivered total beside it (lib/email.ts). Free alerts
// are the weekly digest; the target price is its own trigger, checked after
// each price update for a paid tier and after the morning one for a free
// account's one target (FREE_TARGET_ALERT_LIMIT, 2026-10-23). The one-tap links, snooze and pause are
// lib/alert-actions.ts and lib/alert-mute.ts. The Plus limit is quoted from
// lib/alert-limits.ts, the constant the route enforces.

export const revalidate = 86400;

const CANONICAL = "/alerts";

export const metadata: Metadata = {
  title: { absolute: "Riftbound Price Alerts & Watchlists | RiftCompare" },
  description:
    "Track any Riftbound card and get emailed when its price hits a new low, with the cheapest store named. How RiftCompare watchlists and price alerts work, what they cost, and how to set one up.",
  alternates: pageAlternates(CANONICAL),
  keywords: [
    "riftbound price alert",
    "riftbound watchlist",
    "track riftbound card prices",
    "riftbound price drop notification",
  ],
  openGraph: siteOpenGraph({
    title: "Riftbound Price Alerts & Watchlists",
    description: "Track any Riftbound card and get emailed when its price hits a new low — free, across every store we track.",
    url: CANONICAL,
  }),
};

const FAQS = [
  {
    q: "How do I set a price alert for a Riftbound card?",
    a: `Open the card's page or its quick view and tap the watch button — a free alert needs no price. We check the cheapest Near Mint (or unstated-condition) copy at the stores we track once a day, after the morning price update. You hear when it falls by at least 5% (and at least 50 cents or pence) from the price we last emailed you — or, if we haven't emailed you about that card in the last 30 days, from where it stood before it started falling, so a slow slide in small steps still adds up to an alert. If no store has the card yet, we email you when it's first listed instead, and if it sells out we email you when it's back. ${PLUS_ON_SALE ? `Plus members can also type their own price on up to ${PLUS_TARGET_ALERT_LIMIT} watched cards (every card on Premium).` : "Premium members can also type their own price on any watched card."}`,
  },
  {
    q: "Can I watch a card with no price yet?",
    a: "Yes — useful for newly revealed cards no store has listed. Watch it as normal and we'll email you when it's first listed in your market, with the lowest price it listed at. Before the set's release date that email says it's open for pre-order, with the date it ships — never 'in stock'. From then on it works like any other alert: you hear about real drops below that price. The weekly email cap still applies, so if you've had an alert email in the last 7 days the notice waits for the next one.",
  },
  {
    q: "Do price alerts cost anything?",
    a: `No. Watchlists and new-low alerts are free on as many cards as you like and need only an account (or just an email) so we have somewhere to send the notification. A free account can also set its own target price on ${FREE_TARGET_ALERT_LIMIT} card and watch one sealed product; a target on every card is part of ${ENTRY_TIER_NAME}.`,
  },
  {
    q: "Which price triggers the alert?",
    a: "The cheapest Near Mint copy — or one whose store states no condition — in stock at a store we track for your market (or CardTrader, or a real TCGplayer listing in the US), seen by our last price update. eBay listings never set that price, and neither do played copies or a store whose feed has gone quiet (while a cheaper store's feed is down, we wait rather than guess). A drop has to be at least 5% and at least 50 cents or pence below the price we last emailed you (or, after 30 days, below where it stood before it started falling), so a few cents of drift never sends an email. A new low more than 40% under the day before is checked again at the next price update before we send it, and sent only if it is still there, because a price that far off is usually a listing error. That is the item price — postage is on top — so every alert lists up to three stores with their postage and the delivered total, and links each listing. Separately, when a Near Mint copy on eBay (postage counted), or on TCGplayer in the US, is at least 15% under the cheapest shop, we can mention it in the same weekly email, at most once a month per card. There are no reminders: a price that just sits still doesn't email you again.",
  },
  {
    q: "How often will I actually get emailed?",
    a: `At most one email a week, only when a card hits a new low, is first listed or is back in stock. Every card you watch is still checked daily, but if you'd already had an alert email in the last 7 days, the next one waits for the following week. It waits with the price it found: if the price has recovered by then, there's nothing to tell you and no email goes. If you haven't had one in the last 7 days, the next one is sent straight away. ${ENTRY_TIER_NAME} has two exceptions, emailed as soon as they happen: your own target price being met, and a watched card dropping below TCGplayer market at a new low (at least 15% under). Either one also carries any other new lows on your watchlist, in the same email`,

  },
  {
    q: "How often are prices checked?",
    a: `Prices are imported twice a day. New-low alerts, and a free account's one target price, are checked once a day, straight after the morning import; ${ENTRY_TIER_NAME} target-price, below-market and back-in-stock alerts are checked after both. A drop is picked up on the next check rather than instantly — Riftbound reprices over days, not seconds, so that is the right resolution for buying decisions`,

  },
  {
    q: "What's in an alert email?",
    a: "For each card: what changed, in money and as a percentage, measured from the price we last emailed you (or where it stood before it started falling); the price when you started watching; the condition (Near Mint, or not stated by the store); up to three stores, each with its price, its postage to your market (measured at the store's checkout, or marked 'est.' where we haven't measured it) and the delivered total, and a Buy button; and when we checked. A card that's back in stock says since when it was sold out; a pre-order says when the set ships; a below-market alert shows the TCGplayer market price (converted from US dollars outside the US) and the gap. The card link opens the card in the market you're watching it in. The biggest news comes first.",
  },
  {
    q: "How do I stop, snooze or pause alert emails?",
    a: "Every card in an alert email has one-tap links: 'Stop watching' removes that card, and 'Snooze 30 days' stops emails about it for a month while we keep checking its price. Members on a paid plan also get a one-tap target 10% under the price in the email (or under their current target, if that is lower). Each link opens a short confirmation page first, so a mail app scanning links can't change anything. The footer's 'Pause alert emails' stops every price-alert email to your address and keeps your watchlist and targets; your inbox's own Unsubscribe button does the same. While paused or snoozed we still check prices, but nothing piles up: when you resume, you hear about news from then on, not a backlog. You can resume from the same page or from your watchlist. Deleting all your watches is a separate, explicit button on that page.",
  },
  {
    q: "Can I track cards I already own instead?",
    a: "Yes — that's the portfolio. A watchlist is for cards you want; the portfolio values the cards you have.",
  },
];

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Find the exact printing",
    body: (
      <>
        Search <Link href="/browse" className="text-brand-400 underline">the card database</Link> by collector
        number, not just name — a Signature and a standard print of the same champion are different cards at very
        different prices. The{" "}
        <Link href="/guides/riftbound-variant-glossary" className="text-brand-400 underline">
          variant glossary
        </Link>{" "}
        explains how to tell them apart.
      </>
    ),
  },
  {
    title: "Add it to your watchlist",
    body: <>Tap the watch button on the card tile or card page. The card joins your list with its current lowest price.</>,
  },
  {
    title: "No number to set",
    body: (
      <>
        We check the lowest live price every day, so there&apos;s nothing to set. Check{" "}
        <Link href="/movers" className="text-brand-400 underline">
          the weekly movers
        </Link>{" "}
        if you want to know whether now is a spike before you start. ({ENTRY_TIER_NAME} members can also set a price of their
        own — see below.)
      </>
    ),
  },
  {
    title: "Let it come to you",
    body: (
      <>
        You&apos;ll be emailed when it hits a new low — at least 5% below the price we last told you — the item
        price of the cheapest Near Mint copy, with up to three stores, their postage and the delivered total, each
        linked. Sold out and back again? You hear about that too. One tap in the email stops watching a card or
        snoozes it for 30 days. At most one email a week, only when a card hits a new low: a
        further drop in the same week waits for the next email instead of sending its own. No refreshing, no five
        tabs.
      </>
    ),
  },
];

export default function AlertsPage() {
  const ld = ldJson(
    webPage({
      name: "Riftbound Price Alerts & Watchlists",
      href: CANONICAL,
      description:
        "Track any Riftbound card and get emailed when its price hits a new low, across every store RiftCompare tracks.",
    }),
    faqPage(FAQS)
  );

  return (
    <div className="mx-auto max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <Breadcrumbs trail={[{ name: "Price alerts", href: CANONICAL }]} />

      <h1 className="text-2xl font-extrabold text-white sm:text-3xl">Riftbound price alerts &amp; watchlists</h1>
      <InlineAds at="top" pageType="alerts" className="mt-4" />

      <AnswerBox>
        <p>
          A watchlist is a list of Riftbound cards you want; a price alert is an email when one drops to a new low — at
          most one email a week. Both are free, with no price to set, on as many cards as you like. The
          trigger is the cheapest Near Mint copy in stock at the stores we track for your market — never an eBay
          listing or a played copy. That is the item price, before postage, so every alert names up to three stores
          with their postage and delivered total, and links each listing.
        </p>
      </AnswerBox>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3" data-alerts-start>
        <AlertsSignupCta />
        <Link href="/premium?from=alerts" prefetch={false} className="text-sm text-brand-400 underline">
          Name your own price on every card with Premium{premiumTrialEnabled() ? `, free for ${PREMIUM_TRIAL_DAYS} days` : ""}
        </Link>
      </div>

      <h2 className="mt-8 text-xl font-extrabold text-white">How to set one up</h2>
      <ol className="mt-3 space-y-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card-surface flex gap-3 p-4">
            <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-300">
              {i + 1}
            </span>
            <div>
              <div className="font-semibold text-white">{s.title}</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <h2 className="mt-10 text-xl font-extrabold text-white">Your own target price: one free, every card with {ENTRY_TIER_NAME}</h2>
      <div className="card-surface mt-3 p-4 text-sm leading-relaxed text-slate-300">
        <p>
          Know what you&apos;d pay?{" "}
          {PLUS_ON_SALE ? (
            <>
              Plus members can type a price on any watched card — &ldquo;Notify me at&rdquo; — on up to{" "}
              {PLUS_TARGET_ALERT_LIMIT} cards, or every card on Premium.
            </>
          ) : (
            <>Premium members can type a price on any watched card — &ldquo;Notify me at&rdquo; — with no limit on how many.</>
          )}{" "}
          A free account sets one, on any card it watches, checked after the morning price update. For{" "}
          {ENTRY_TIER_NAME}, after each of the two daily price
          updates we check every store we track in that card&apos;s market, and when the lowest in-stock price is at
          or below your number we email you straight away, without the weekly wait: the card, the price, the store
          and a link to the listing. It fires once, then again only if the price falls another 10% — or if it goes
          back above your number and comes down again. Never more than one email a day about the same card.
        </p>
        <p className="mt-2">
          Members also hear when a watched card drops below TCGplayer market at a store we track — the same list{" "}
          <Link href="/tools/deal-finder" className="text-brand-400 underline">
            <DealFinderName />
          </Link>{" "}
          ranks — at a new low, at least 15% under market, with no target to set. Either paid alert carries any other new lows on your watchlist
          along in the same email, so you never wait a week behind an email that is going out anyway.
        </p>
        <p className="mt-2">
          <Link href="/premium" className="text-brand-400 underline">
            See {ENTRY_TIER_NAME}
          </Link>
          .
        </p>
      </div>

      <h2 className="mt-10 text-xl font-extrabold text-white">Watchlist, portfolio or alert?</h2>
      <div className="mt-3 overflow-x-auto rounded-xl border border-ink-700">
        <table className="w-full min-w-[30rem] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-ink-850">
              <th scope="col" className="border-b border-ink-700 px-3 py-2 font-semibold text-white">Feature</th>
              <th scope="col" className="border-b border-ink-700 px-3 py-2 font-semibold text-white">What it&apos;s for</th>
              <th scope="col" className="border-b border-ink-700 px-3 py-2 font-semibold text-white">Where</th>
            </tr>
          </thead>
          <tbody>
            <tr className="odd:bg-ink-900/40">
              <td className="border-b border-ink-800 px-3 py-2 font-semibold text-white">Watchlist</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">Cards you want to buy</td>
              <td className="border-b border-ink-800 px-3 py-2">
                <Link href="/browse" className="text-brand-400 underline">Any card tile</Link>
              </td>
            </tr>
            <tr className="odd:bg-ink-900/40">
              <td className="border-b border-ink-800 px-3 py-2 font-semibold text-white">Price alert</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">Being emailed when one hits a new low</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">The watch button — no price to set</td>
            </tr>
            <tr className="odd:bg-ink-900/40">
              <td className="border-b border-ink-800 px-3 py-2 font-semibold text-white">Target price (1 free, every card with {ENTRY_TIER_NAME})</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">Being emailed when a card reaches the price you set</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">&ldquo;Notify me at&rdquo; on your watchlist</td>
            </tr>
            <tr className="odd:bg-ink-900/40">
              <td className="border-b border-ink-800 px-3 py-2 font-semibold text-white">Portfolio</td>
              <td className="border-b border-ink-800 px-3 py-2 text-slate-300">Valuing the cards you already own</td>
              <td className="border-b border-ink-800 px-3 py-2">
                <Link href="/portfolio" className="text-brand-400 underline">/portfolio</Link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-xl font-extrabold text-white">Frequently asked questions</h2>
      <div className="mt-3 divide-y divide-ink-800 rounded-xl border border-ink-700">
        {FAQS.map((f) => (
          <details key={f.q} className="group">
            <summary className="flex cursor-pointer list-none gap-2 p-4 font-semibold text-white marker:content-none [&::-webkit-details-marker]:hidden">
              <span className="flex-none self-start text-brand-400 transition-transform group-open:rotate-90" aria-hidden>
                ›
              </span>
              {f.q}
            </summary>
            <p className="px-4 pb-4 pl-9 text-sm leading-relaxed text-slate-300">{f.a}</p>
          </details>
        ))}
      </div>

      {/* The guides behind a price you watch (2026-09-26, "Blog and tools,
          joined up"). No hub-intros entry here: the answer box under the H1 is
          already this page's own explanation, and a second would repeat it. */}
      <RelatedGuides guides={guidesForTool("/alerts")} className="card-surface mt-10 p-5" />

      <section className="card-surface mt-10 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-bold text-white">Start watching a card</h2>
          <p className="mt-1 text-sm text-slate-400">
            Search the database, tap watch — no price to set. Or see{" "}
            <Link href="/movers" className="text-brand-400 underline">what&apos;s moving this week</Link> first.
          </p>
        </div>
        {/* Primary CTA = the account (this page explains the account feature);
            browsing stays one click away as the secondary route. min-w-0, not
            shrink-0 (2026-09-23): shrink-0 held the group at its one-line
            max-content width, so its own flex-wrap never engaged and the page
            was 425px wide on every phone with "Card database →" half
            off-screen. Now the group shrinks to the section and the buttons
            stack; at 1440 the parent's flex-wrap never forces a shrink. */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <AlertsSignupCta />
          <Link href="/browse" className="btn-ghost">Card database →</Link>
        </div>
      </section>
    </div>
  );
}
