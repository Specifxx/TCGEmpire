import { PremiumNavLink } from "./PremiumNavLink";
import { premiumLockInHeadline, premiumLockInLine, premiumPriceIncreaseAnnounced } from "@/lib/site";

/**
 * One plain line for a free account on its own pages (dashboard, watchlist, collection) while the decided price rise is
 * still ahead: until now only the plan page and the upgrade dialog said it. Never a pop-up, never for a member, and it goes
 * by itself at the cutover, because these pages are drawn on each visit (lib/site.ts PREMIUM_RISE_CUTOVER_MS).
 */
export function PremiumRiseLine({ member, className = "mt-4" }: { member: boolean; className?: string }) {
  if (member || !premiumPriceIncreaseAnnounced()) return null;
  return (
    <p className={`text-sm leading-relaxed text-slate-400 ${className}`}>
      {premiumLockInHeadline()} {premiumLockInLine()}{" "}
      <PremiumNavLink surface="nudge:price-rise" href="/premium#top-pricing" className="font-semibold text-brand-400 hover:underline">
        See plans
      </PremiumNavLink>
    </p>
  );
}
