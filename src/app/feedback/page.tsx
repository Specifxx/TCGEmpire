import type { Metadata } from "next";
import { FeedbackForm } from "@/components/FeedbackForm";
import { getCurrentUser } from "@/lib/auth";
import { FEEDBACK_PREMIUM_DAYS, feedbackPremiumActive, premiumTierOf } from "@/lib/premium";
import { TIER_NAMES } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  // A bare submission form: nothing on it is worth a search result, and /contact
  // already covers the same intent with real content. Kept crawlable (follow) so
  // the link graph is intact — never a robots.txt Disallow, which would stop
  // Google reading this tag at all. AdSense remediation § Phase 7.
  robots: { index: false, follow: true },
  title: "Rate & review RiftCompare",
  description:
    "Rate RiftCompare and tell us what would make it better — help us build the best Riftbound price tool.",
  alternates: pageAlternates("/feedback"),
  openGraph: siteOpenGraph({
    title: "Feedback — Shape RiftCompare",
    description: "Rate RiftCompare and tell us what would make it better.",
    url: "/feedback",
  }),
};

// ?rating=1…5 preselects that many stars: the feedback email's star links
// (buildPremiumOfferEmail in lib/email.ts) land here with the reader's tap.
export default async function FeedbackPage({ searchParams }: { searchParams?: { rating?: string } }) {
  const r = Number(searchParams?.rating);
  const initialRating = Number.isInteger(r) && r >= 1 && r <= 5 ? r : 0;
  const days = feedbackPremiumActive() ? FEEDBACK_PREMIUM_DAYS : 0;
  const dayLabel = `${days} day${days === 1 ? "" : "s"}`;
  // The reward EXTENDS an existing subscription at its own tier rather than
  // upgrading it (grantPremiumDays only sets the tier when it's creating
  // access), so promising a Plus member "days of Premium" would be promising
  // them the four pro tools this grant will not hand over. Non-members get the
  // grant's own default tier, which is Premium.
  const rewardName = TIER_NAMES[premiumTierOf(await getCurrentUser()) ?? "premium"];

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-5 text-center">
        {days > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-gold">
            ✦ {dayLabel} {rewardName} — on us
          </span>
        )}
        <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">Rate &amp; review RiftCompare</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400">
          We&apos;re building the best way to buy Riftbound singles, and your input genuinely steers what we build next.
          {days > 0 && <> As a thank-you, your first feedback unlocks <strong className="text-gold">{dayLabel} of {rewardName}</strong> — free.</>}
        </p>
      </div>

      <FeedbackForm days={days} initialRating={initialRating} />

      <p className="mt-4 text-center text-xs text-slate-500">
        Prefer email? Reach us via the <a href="/contact" className="text-brand-400 hover:underline">contact page</a>.
      </p>
      <p className="mt-2 text-center text-xs text-slate-500">
        See <a href="/changelog" className="text-brand-400 hover:underline">what we changed lately</a>, and who asked.
      </p>
    </div>
  );
}
