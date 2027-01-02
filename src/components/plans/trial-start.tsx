"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { TRIAL_DAYS, silverPrice, usd } from "@/lib/plans";
import { planClick, startPlan, useCanBuy, usePlan } from "./plan-adapter";

// STRAIGHT TO THE FREE DAYS (owner, 2027-01-02: "do everything in our power to, you know, get people to pay for premium"). A press on a
// padlock, and a free day that is ending, used to lead to /premium, where the same button waited to be pressed again. This is that one
// press: signed in it opens Stripe, signed out it goes by way of signing in. The same file on every site.
// - The free days are named only to someone checkout would give them to; the price after them is always beside the button.
// - It is never shown inside the Android app, where a plan cannot be sold.

/** What Silver costs, said in one line: the normal price, so an offer only ever makes it less. */
export const silverTerms = (trial: boolean): string => `${trial ? `${TRIAL_DAYS} days free, then ` : ""}US${usd(silverPrice().month)} a month${trial ? "" : ", cancel any time"}`;

/** Whether this visitor may start with the free days: nobody with a plan, and no account that has had them. */
export function useTrialOpen(): boolean {
  const state = usePlan();
  return useCanBuy() && !state.level && state.trial !== false;
}

/** Opens Silver's monthly checkout. `surface` is where it was pressed, for the funnel. */
export function useStartSilver(surface: string): { busy: boolean; error: string | null; start: () => void } {
  const state = usePlan();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Back from Stripe with the browser's Back button: the page is as it was left, so let it be pressed again.
  useEffect(() => {
    const again = () => setBusy(false);
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, []);
  const start = () => {
    setBusy(true);
    setError(null);
    planClick(surface);
    void startPlan("silver", "month", state).then((e) => {
      if (!e) return;
      setError(e);
      setBusy(false);
    });
  };
  return { busy, error, start };
}

/** A site's price line without the free days, for an account that has had them. */
export function TrialWords({ line }: { line: string }) {
  return <>{useTrialOpen() ? line : line.replace(/^\d+ days free, then /, "")}</>;
}

/** The button of a padlock's offer: the free days in one press with the plans beside it, or a link to the plans. */
export function TrialStart({ surface, href, className, style }: { surface: string; href: string; className?: string; style?: CSSProperties }) {
  const trial = useTrialOpen();
  const { busy, error, start } = useStartSilver(surface);
  if (!trial)
    return (
      <a href={href} className={className} style={style} onClick={() => planClick(surface)}>
        Get Premium
      </a>
    );
  return (
    <>
      <button type="button" className={className} style={style} disabled={busy} onClick={start} data-trial-start="">
        {busy ? "Opening…" : `Start ${TRIAL_DAYS} days free`}
      </button>
      <a href={href} style={{ display: "inline-flex", alignItems: "center", minHeight: 40, color: "inherit", fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3 }}>
        See plans
      </a>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
