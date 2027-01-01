"use client";

import { usePremiumPage } from "../usePremiumPage";
import { MONEY_BACK_LINE } from "@/lib/premium-plan-copy";
import { PASSES } from "@/lib/premium-pass";

// "Your Premium checkout is waiting" (A44/A49, 2027-01-01; lib/premium.ts checkoutWaitingFor decides who sees it). An INLINE
// line in the page, on the member's own /dashboard and at the top of /premium: never a pop-up, banner, corner card or overlay,
// so it takes no visit's prompt slot (owner, 2026-11-03: no uninvited Premium prompt). It replaces the checkout-recovery
// email, which is off. Presses count under one surface so a checkout it leads to is attributed to it.
export const CHECKOUT_WAITING_SURFACE = "nudge:checkout-waiting";
export const CHECKOUT_WAITING_TITLE = "Your Premium checkout is waiting";

export function CheckoutWaitingLine({ onPremiumPage = false }: { onPremiumPage?: boolean }) {
  const { count } = usePremiumPage();
  const plan = onPremiumPage ? "#pro-plan" : "/premium#pro-plan";
  const passes = onPremiumPage ? "?tab=passes#pro-plan" : "/premium?tab=passes#pro-plan";
  return (
    <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4 text-sm" data-checkout-waiting>
      <p className="min-w-0 text-slate-300">
        <strong className="text-white">{CHECKOUT_WAITING_TITLE}.</strong> Pick up where you left off, with a {MONEY_BACK_LINE}.
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <a href={plan} onClick={() => count(CHECKOUT_WAITING_SURFACE)} className="btn-primary px-3 py-1.5 text-xs font-bold">
          Finish checkout →
        </a>
        <a href={passes} onClick={() => count(CHECKOUT_WAITING_SURFACE)} className="text-xs font-semibold text-slate-300 underline-offset-2 hover:underline">
          Or a {PASSES.day.label} Day Pass
        </a>
      </div>
    </div>
  );
}
