import Link from "next/link";
import { prisma } from "@/lib/db";
import { isPremium, type EntitlementUser } from "@/lib/premium";
import type { Country } from "@/lib/country";
import { BulkTargets } from "./BulkTargets";
import { DealAlertOneTap } from "./DealAlertOneTap";

/**
 * "Put Premium to work" (2026-12-22, DECISIONS.md "Premium that sets itself up"): the paid alerts a member has not switched on
 * yet, one tap each. Every line disappears once its alert is on, and the box with it. Premium members only; two counts and one
 * keyed read on a private, force-dynamic page. A failed read shows nothing rather than offering what is already on.
 */
export async function PremiumSetup({
  user,
  market,
  place,
  bought = false,
}: {
  user: EntitlementUser & { id: string };
  market: Country;
  place: "dashboard" | "welcome";
  /** The welcome page has verified this account's Premium checkout but Stripe's webhook may not have landed yet. The buttons
   *  still ask the server, which refuses until it has. */
  bought?: boolean;
}) {
  if (!bought && !isPremium(user, "premium")) return null;
  const state = await Promise.all([
    prisma.priceAlert.count({ where: { userId: user.id } }),
    prisma.priceAlert.count({ where: { userId: user.id, targetCents: null } }),
    prisma.dealAlert.findUnique({ where: { userId: user.id }, select: { active: true } }),
  ]).catch(() => null);
  if (!state) return null;
  const [watches, untargeted, deal] = state;
  // Targets are offered while NONE is set: a member who typed one knows the field and may want the rest left alone.
  const offerTargets = watches > 0 && untargeted === watches;
  const offerDeals = !deal?.active;
  // The welcome page has its own, larger "watch the cards you want" step.
  const offerWatch = watches === 0 && place === "dashboard";
  if (!offerTargets && !offerDeals && !offerWatch) return null;

  return (
    <section aria-labelledby="premium-setup-h" className={place === "welcome" ? "mt-4 rounded-xl border border-ink-600 p-4" : "card-surface mt-6 border-l-2 border-ink-600 p-5"} data-premium-setup={place}>
      <h2 id="premium-setup-h" className="text-lg font-extrabold text-white">
        Put Premium to work
      </h2>
      <p className="mt-1 text-sm text-slate-400">One tap each, then we check prices for you.</p>
      <ul className="mt-3 divide-y divide-ink-800">
        {offerTargets && (
          <li className="py-3">
            <BulkTargets count={untargeted} place={place} />
          </li>
        )}
        {offerWatch && (
          <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm text-slate-300">
            <span>Watch the cards you want, and hear when one drops</span>
            <Link href="/browse" prefetch={false} className="btn-ghost min-h-11 text-sm">
              Find cards →
            </Link>
          </li>
        )}
        {offerDeals && (
          <li className="py-3">
            <DealAlertOneTap market={market} place={place} />
          </li>
        )}
      </ul>
    </section>
  );
}
