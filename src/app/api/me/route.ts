import { NextResponse } from "next/server";
import { getCurrentUser, renewSessionIfOld } from "@/lib/auth";
import { analyticsUserId } from "@/lib/ga-user-id";
import { enabledProviders } from "@/lib/oauth";
import { isPremium, premiumCheckoutEnabled, trialOfferedTo, premiumAnnualEnabled, premiumPlusEnabled, plusAnnualEnabled, premiumTierOf, PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS, introEligibleFor } from "@/lib/premium";
import { planLevel } from "@/lib/plan-level";
import { billingStateFor } from "@/lib/billing-state";
import { scanAccess, scanConfig } from "@/lib/scan/caps";

// Session endpoint for the client-side chrome (UserMenu, wishlist sync,
// premium ad-hiding).
//
// WHY THIS EXISTS: the root layout and Navbar used to call getCurrentUser()
// during the server render, and that cookies() read forced EVERY route to
// render per-request — killing ISR site-wide. The chrome now renders
// session-less (cacheable) HTML and the client fetches the session from here
// after mount.
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  // Sliding session: a cookie over a week old is re-issued for 30 more days (lib/auth.ts renewSessionIfOld).
  if (user) await renewSessionIfOld(user.id).catch(() => false);
  // Trial / billing interval of a PLUS viewer's own subscription — one
  // memoised, time-boxed Stripe read per customer (lib/billing-state.ts). Only
  // the Plus → Premium upgrade offers read these, so Premium, free and
  // signed-out viewers cost no Stripe call and never wait on one for adFree.
  const billing = await billingStateFor(user, premiumTierOf(user) === "plus");
  return NextResponse.json(
    {
      user: user
        ? {
            displayName: user.displayName,
            email: user.email,
            avatarUrl: user.avatarUrl ?? null,
            avatarPick: user.avatarPick ?? null,
            emailVerified: !!user.emailVerified,
            balanceCents: user.balanceCents,
            preferredCountry: user.preferredCountry,
            // When the account was made (already selected by getCurrentUser, no
            // extra read). PremiumSlideIn holds its ask back for the account's
            // first 48 hours: those belong to setup, not to a purchase.
            createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
          }
        : null,
      // GA4 User-ID (components/GoogleAnalyticsUser.tsx). Hashed here rather than
      // sent raw so User.id stays server-side — see lib/ga-user-id.ts. Null when
      // signed out, which is what clears the id on the client.
      analyticsId: user ? analyticsUserId(user.id) : null,
      // The member's own referral code (their User.id, the same code /profile's invite
      // link shows): ShareButton puts it after the # of a shared link (lib/share-link.ts).
      inviteCode: user ? user.id : null,
      premium: isPremium(user),
      // Whether to hide ads: never (owner, 2026-12-01). Premium and Plus members see the same ads as everyone;
      // 'no ads' is not a perk. Kept as its own flag so every placement keeps reading one switch.
      adFree: false,
      // Which paid tier ("plus" | "premium"), or null if not entitled at all —
      // for surfaces that need to NAME the tier rather than just gate on it.
      tier: premiumTierOf(user),
      // Which of the four plans (lib/plan-level.ts): "silver", "gold", "diamond", or null on Bronze.
      level: planLevel(user),
      // Mid-trial, a plan switch isn't offered (the switch routes handle paid
      // subscriptions only), and an upgrade quote uses the subscriber's own
      // billing interval — annual subscribers stay annual. Plus viewers only;
      // false / null for everyone else.
      trialing: billing.trialing,
      interval: billing.interval,
      // Premium upsell state for the client (the one-click Premium dialog).
      premiumCheckout: premiumCheckoutEnabled(),
      // Whether the cheaper Plus tier is configured at all (dark until its
      // Stripe price ids are set) — sibling of premiumAnnual below.
      premiumPlus: premiumPlusEnabled(),
      trialEligible: !!user && !isPremium(user) && (await trialOfferedTo(user)),
      trialDays: PREMIUM_TRIAL_DAYS,
      // What the trial costs today, in cents (client components format it; lib/site.ts).
      trialFeeCents: PREMIUM_TRIAL_FEE_CENTS,
      // Would checkout give this viewer the half-price first months (monthly
      // plans)? Same never-paid rule as checkout; false for current payers.
      introEligible: !isPremium(user) && (await introEligibleFor(user)),
      premiumAnnual: premiumAnnualEnabled(),
      plusAnnual: plusAnnualEnabled(),
      // Which OAuth buttons to render. Env-derived, no session in it — here so a
      // CLIENT component can show the sign-in form without being handed the list
      // as a prop: PremiumDialog embeds AuthForm for signed-out visitors, and it
      // is mounted by PremiumDialogProvider, which the root layout renders as a
      // bare literal (tests/nav-premium-spotlight.test.ts) with nowhere to
      // thread a prop through. PriceAlertModal still takes its list from the
      // layout; unify later, not in this pass.
      providers: enabledProviders(),
      // The card scanner is open to this viewer (lib/scan/caps.ts: admins in the beta, everyone once SCAN_PUBLIC=1), so the
      // header's "Scan" link and the binder's "Scan a card" button show (owner, 2026-11-19: scan inside the collection on phones,
      // visible in the navigation on a computer). A signed-out visitor counts once it is public: /scan asks them to sign in.
      scan: (() => {
        const cfg = scanConfig();
        const a = scanAccess(cfg, user ? { isAdmin: user.isAdmin, premium: isPremium(user) } : null);
        return a.ok || (cfg.enabled && cfg.public);
      })(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
