"use client";

import Link from "next/link";
import { useMe } from "@/lib/use-me";
import { firePremiumClickBeacon } from "@/lib/analytics";
import { PREMIUM_ANNUAL_AMOUNT, PREMIUM_PRICE_AMOUNT } from "@/lib/site";
import { DealFinderName } from "../DealFinderName";

// ONE Premium band on the homepage (owner's Premium prompt, 2 Dec 2026, item 3). The homepage had only a Pricing link.
// Real figures only: the price and trial length are the same constants /premium and checkout read. The card-required
// trial is stated plainly. Premium does not remove ads and comparing prices stays free, so neither is promised or
// gated here. Members never see it (useMe, after the cached page loads); its click is the `nav:home` Premium surface.
// Below the product rows, one calm card: no popup, no overlay (the 2026-09-28 rule stands).
// trialDays and trialFeeCents come from the server page (PREMIUM_TRIAL_DAYS is not a NEXT_PUBLIC variable, so the client cannot read it).
export function HomePremiumBand({ trialDays, trialFeeCents }: { trialDays: number; trialFeeCents: number }) {
  const me = useMe();
  if (me.premium) return null;
  // Said only when the trial really is free (fee 0): a paid first month never reads as free (tests/trial-copy.test.ts).
  const trial = trialDays > 0 && trialFeeCents === 0 ? ` Start with ${trialDays} days free (a card is required; the plan price starts after it unless you cancel).` : "";
  return (
    <section aria-labelledby="home-premium-h" className="card-surface p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="home-premium-h" className="text-xl font-extrabold text-white">
            RiftCompare Premium
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            {PREMIUM_PRICE_AMOUNT} a month, or {PREMIUM_ANNUAL_AMOUNT} a year.{trial} Comparing prices is always free.
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-300">
            <li>Unlimited price alerts, checked after every price update</li>
            <li>The full <DealFinderName /> and Rising Cards lists, not just the top 3</li>
            <li>Unlimited sealed-product watches: restock, at-RRP and price alerts</li>
          </ul>
        </div>
        <Link
          href="/premium"
          className="btn-primary inline-flex shrink-0 justify-center px-5 py-2.5 text-sm"
          onClick={() => firePremiumClickBeacon("nav:home")}
        >
          See Premium
        </Link>
      </div>
    </section>
  );
}
