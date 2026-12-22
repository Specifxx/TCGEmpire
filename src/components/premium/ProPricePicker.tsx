"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PremiumCta } from "@/components/PremiumCta";
import { ManageSubscriptionButton } from "@/components/ManageSubscriptionButton";
import { invalidateMe } from "@/lib/use-me";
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
  monthsFree?: string; // "4 months free" (A27, 2026-12-18); shown in place of the percentage when set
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

// A MEMBER STILL SEES THE PLANS (owner, 2026-12-17: "we should still have the prices and page home despite saying you're
// premium so people have the option to change plans"). The same card, but a member who cannot check out again (a paying
// subscriber, a Founder, a grant) never gets a checkout button: checkout would refuse them (api/premium/checkout's 409), and
// a second subscription would double-charge. Their own plan is marked "Your plan"; a monthly subscriber can switch to annual
// in place (api/premium/switch-to-annual, the same route as the account card); anything else goes to Stripe's billing portal.
// Admins, pass holders and free-week members CAN check out (checkout lets them), so they keep the ordinary buttons.
export interface MemberPlan {
  /** Checkout would accept this account (admin, pass holder, free week): show the ordinary buttons. */
  canCheckout: boolean;
  /** The interval of the subscription this member pays, if any. */
  current: "monthly" | "annual" | null;
  /** A paid monthly subscription that may move to annual in place. */
  canSwitchAnnual: boolean;
  /** Stripe's billing portal is open to this member (they have a Stripe subscription). */
  canManage: boolean;
}

export function ProPricePicker({
  prices,
  cta,
  passes = [],
  member = null,
  passPrices = [],
}: {
  prices: ProPriceFigures;
  cta: ProCtaProps;
  passes?: PassOffer[];
  member?: MemberPlan | null;
  /** A member who cannot buy a pass still sees what they cost (read-only rows). */
  passPrices?: PassOffer[];
}) {
  const [mode, setMode] = useState<Mode>(member?.current ?? (prices.annualLive ? "annual" : "monthly"));
  const passView = passes.length > 0 ? passes : member ? passPrices : [];
  const passReadOnly = passes.length === 0;
  const hasPasses = passView.length > 0;
  useEffect(() => {
    if (hasPasses && new URLSearchParams(location.search).get("tab") === "passes") setMode("passes");
  }, [hasPasses]);
  const annual = mode === "annual";
  const opt = (on: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded px-1.5 py-1.5 text-sm sm:flex-row sm:gap-1.5 sm:px-2 font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 ${
      on ? "bg-ink-700 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
    }`;
  const cheapestPass = hasPasses && !passReadOnly ? passes[0] : null;
  const yours = (m: "monthly" | "annual") =>
    member?.current === m ? (
      <span className="rounded bg-brand-500/15 px-1 py-px text-[10px] font-bold uppercase tracking-wide text-brand-400" data-your-plan>
        Yours
      </span>
    ) : null;
  return (
    <div data-pro-price={mode}>
      {(prices.annualLive || hasPasses) && (
        <div role="radiogroup" aria-label="Billing period" className="mb-5 flex gap-1 rounded-md border border-ink-700 bg-ink-950 p-1">
          <button type="button" role="radio" aria-checked={mode === "monthly"} onClick={() => setMode("monthly")} className={opt(mode === "monthly")}>
            Monthly
            {yours("monthly")}
          </button>
          {prices.annualLive && (
            <button type="button" role="radio" aria-checked={annual} onClick={() => setMode("annual")} className={opt(annual)}>
              Annual
              {member ? yours("annual") : (
                <span className="rounded bg-buy/15 px-1 py-px text-[10px] font-bold uppercase tracking-wide text-emerald-300">{prices.monthsFree || `−${prices.save}%`}</span>
              )}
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
          {passReadOnly && <p className="mb-3 text-xs text-slate-400" data-pass-member-note>You already have Premium, so there is no pass to buy. These are the prices for anyone without a plan.</p>}
          <PassRows offers={passView} signedIn={cta.signedIn} readOnly={passReadOnly} />
        </>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tabular-nums tracking-tight text-white">{annual ? prices.perMonth : prices.monthly}</span>
            <span className="text-sm font-medium text-slate-400">USD / month</span>
            {annual && <span className="ml-auto text-sm tabular-nums text-slate-500 line-through">{prices.monthly}</span>}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {annual ? `${prices.annual} billed once a year` : prices.annualLive ? (prices.monthsFree ? `Billed monthly · ${prices.monthsFree} with annual` : `Billed monthly · save ${prices.save}% with annual`) : "Billed monthly"}
          </p>
          <div className="mt-5">
            {member && !member.canCheckout ? (
              <MemberPlanAction member={member} mode={annual ? "annual" : "monthly"} annualPrice={prices.annual} save={prices.save} />
            ) : (
            <PremiumCta
              key={annual ? "annual" : "monthly"}
              {...cta}
              tier="premium"
              plan={annual ? "annual" : "monthly"}
              priceLabel={annual ? `${prices.annual}/year` : `${prices.monthly}/month`}
              compact
              pro
            />
            )}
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

// The button a member who cannot check out sees under a plan: never a checkout.
function MemberPlanAction({ member, mode, annualPrice, save }: { member: MemberPlan; mode: "monthly" | "annual"; annualPrice: string; save: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (member.current === mode) {
    return (
      <div className="text-center" data-member-plan="current">
        <span className="btn-ghost pointer-events-none w-full opacity-80" aria-disabled="true">✓ Your current plan</span>
        {member.canManage && <p className="mt-2 text-xs text-slate-400">Change your card or cancel from Manage subscription.</p>}
      </div>
    );
  }
  if (mode === "annual" && member.canSwitchAnnual) {
    async function go() {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/premium/switch-to-annual", { method: "POST" });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(d.error ?? "Couldn't change your plan — try again");
          setBusy(false);
          return;
        }
        invalidateMe();
        router.refresh();
      } catch {
        setError("Network error — try again");
        setBusy(false);
      }
    }
    return (
      <div className="text-center" data-member-plan="switch-annual">
        <button type="button" onClick={go} disabled={busy} className="btn-primary w-full">
          {busy ? "Switching…" : `Switch to annual — ${annualPrice}/yr${save > 0 ? ` (save ${save}%)` : ""}`}
        </button>
        <p className="mt-2 text-xs text-slate-400">Billed for the year now, with credit for the rest of this month. No second subscription.</p>
        {error && <p role="alert" className="mt-2 text-xs text-rose-400">{error}</p>}
      </div>
    );
  }
  if (member.canManage) {
    return (
      <div className="text-center" data-member-plan="manage">
        <ManageSubscriptionButton />
        <p className="mt-2 text-xs text-slate-400">
          {mode === "monthly"
            ? "Annual to monthly isn't an in-place switch: turn renewal off in Manage subscription, then pick monthly when your year ends. Or get in touch."
            : "Your plan can't move to annual here yet (a trial, or a plan set to end). Manage it in Stripe's billing page, or get in touch."}
        </p>
      </div>
    );
  }
  return (
    <p className="text-center text-sm text-slate-300" data-member-plan="included">
      Included in your Premium. Nothing to buy.
    </p>
  );
}
