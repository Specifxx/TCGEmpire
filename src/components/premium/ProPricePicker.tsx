"use client";

import { useEffect, useState } from "react";
import { PremiumCta } from "@/components/PremiumCta";
import { PassRows } from "@/components/PremiumPasses";
import type { PassOffer } from "@/lib/premium-pass";

// Monthly / Annual, a segmented control, one price, one button (2026-10-26;
// restyled in the site's theme 2026-11-02, see ProLanding). Annual is selected first: it is the
// price the page leads with ("$3.99/mo"), with the monthly price struck beside
// it. Every figure arrives from the server page, computed from lib/site.ts.
//
// A THIRD TAB, "One-off passes" (owner, 2026-12-11: "could be another tab here that says one off passes"): the Day, Week and
// Month passes (lib/premium-pass.ts) as rows in the same card, so they are on the first screen instead of under the page.
// Only offered when the server sends passes (never to a subscriber). ?tab=passes opens it (back from signing in to buy one).

export interface ProPriceFigures {
  monthly: string; // "$6.99"
  annual: string; // "$47.88"
  perMonth: string; // "$3.99"
  save: number; // 43
  annualLive: boolean;
}

export interface ProCtaProps {
  checkoutLive: boolean;
  signedIn: boolean;
  trialEligible: boolean;
  trialAvailable: boolean;
  trialDays: number;
  trialFeeCents: number;
}

type Mode = "monthly" | "annual" | "passes";

export function ProPricePicker({ prices, cta, passes = [] }: { prices: ProPriceFigures; cta: ProCtaProps; passes?: PassOffer[] }) {
  const [mode, setMode] = useState<Mode>(prices.annualLive ? "annual" : "monthly");
  const hasPasses = passes.length > 0;
  useEffect(() => {
    if (hasPasses && new URLSearchParams(location.search).get("tab") === "passes") setMode("passes");
  }, [hasPasses]);
  const annual = mode === "annual";
  const opt = (on: boolean) =>
    `flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded px-2 py-1.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ${
      on ? "bg-ink-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
    }`;
  const cheapestPass = hasPasses ? passes[0] : null;
  return (
    <div data-pro-price={mode}>
      {(prices.annualLive || hasPasses) && (
        <div role="radiogroup" aria-label="Billing period" className="mb-5 flex gap-1 rounded-md border border-ink-700 bg-ink-950 p-1">
          <button type="button" role="radio" aria-checked={mode === "monthly"} onClick={() => setMode("monthly")} className={opt(mode === "monthly")}>
            Monthly
          </button>
          {prices.annualLive && (
            <button type="button" role="radio" aria-checked={annual} onClick={() => setMode("annual")} className={opt(annual)}>
              Annual
              <span className="rounded bg-buy/15 px-1 py-px text-[10px] font-bold uppercase tracking-wide text-emerald-300">−{prices.save}%</span>
            </button>
          )}
          {hasPasses && (
            <button type="button" role="radio" aria-checked={mode === "passes"} onClick={() => setMode("passes")} className={opt(mode === "passes")} data-pass-tab>
              One-off pass
            </button>
          )}
        </div>
      )}
      {mode === "passes" ? (
        <>
          <p className="mb-3 text-sm text-slate-300">Every Premium feature for a set time. No subscription.</p>
          <PassRows offers={passes} signedIn={cta.signedIn} />
        </>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tabular-nums tracking-tight text-white">{annual ? prices.perMonth : prices.monthly}</span>
            <span className="text-sm font-medium text-slate-400">USD / month</span>
            {annual && <span className="ml-auto text-sm tabular-nums text-slate-500 line-through">{prices.monthly}</span>}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {annual ? `${prices.annual} billed once a year` : prices.annualLive ? `Billed monthly · save ${prices.save}% with annual` : "Billed monthly"}
          </p>
          <div className="mt-5">
            <PremiumCta
              key={annual ? "annual" : "monthly"}
              {...cta}
              tier="premium"
              plan={annual ? "annual" : "monthly"}
              priceLabel={annual ? `${prices.annual}/year` : `${prices.monthly}/month`}
              compact
              pro
            />
          </div>
          {cheapestPass && (
            <p className="mt-3 text-center text-xs text-slate-400">
              Rather not subscribe?{" "}
              <button type="button" className="font-semibold text-brand-400 hover:underline" onClick={() => setMode("passes")}>
                One-off passes from {cheapestPass.label}
              </button>
            </p>
          )}
        </>
      )}
    </div>
  );
}
