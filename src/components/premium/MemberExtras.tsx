import Link from "next/link";
import { getPortfolio, premiumTierOf } from "@/lib/premium";
import type { getCurrentUser } from "@/lib/auth";
import { getMemberBrief } from "@/lib/member-brief";
import { portfolioMovers } from "@/lib/portfolio-movers";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { MemberBriefCard } from "@/components/MemberBriefCard";
import { PremiumSetup } from "@/components/PremiumSetup";

/** What Rift knows about this member: what we found for them, the alerts not switched on yet, and what their cards are worth.
 *  The same reads /dashboard made for a member until 2026-12-25, when their dashboard moved to /premium. */
export async function MemberExtras({ user, country }: { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; country: Country }) {
  const { currency } = COUNTRIES[country];
  const [portfolio, brief] = await Promise.all([
    getPortfolio(user.id, country).catch(() => null),
    premiumTierOf(user) === "premium" ? getMemberBrief(user.id, country).catch(() => null) : null,
  ]);
  const d7 = portfolio?.d7 ?? null;
  return (
    <div className="space-y-6 empty:hidden [&>*]:!mt-0">
      {brief && <MemberBriefCard brief={brief} movers={portfolioMovers(portfolio?.holdings ?? [], 2)} currency={currency} />}
      <PremiumSetup user={user} market={country} place="dashboard" />
      {!!portfolio && portfolio.totalCents > 0 && (
        <Link href="/portfolio" className="card-surface mt-6 flex flex-wrap items-center justify-between gap-3 p-5">
          <span>
            <span className="block text-sm text-slate-400">Your collection is worth</span>
            <span className="num text-3xl font-extrabold text-white">{formatMoney(portfolio.totalCents, currency)}</span>
            {d7 != null && (
              <span className={`num ml-3 text-sm font-bold ${d7 > 0 ? "text-up" : d7 < 0 ? "text-down" : "text-slate-400"}`}>
                {d7 > 0 ? "+" : ""}
                {d7}% in 7 days
              </span>
            )}
          </span>
          <span className="text-sm font-semibold text-brand-400">Open portfolio →</span>
        </Link>
      )}
    </div>
  );
}
