import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CreatorCodeBox } from "@/components/CreatorCodeBox";
import { VisitorPlans } from "./VisitorPlans";
import { AppPremiumNotice } from "@/components/AppPremiumNotice";
import { PassReturn } from "@/components/PremiumPasses";
import { PremiumRecoveryBeacon } from "@/components/PremiumRecoveryBeacon";
import { CtaZone, PremiumPageView } from "@/components/premium/PremiumPageClient";
import { ldJson } from "@/lib/jsonld";
import { premiumCheckoutEnabled } from "@/lib/premium";
import { PREMIUM_TRIAL_DAYS, premiumTrialEnabled } from "@/lib/trial-config";
import { MONEY_BACK_LINE } from "@/lib/premium-plan-copy";
import { publicPassOffers } from "@/lib/premium-pass";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { PREMIUM_ANNUAL_AMOUNT, PREMIUM_PRICE_AMOUNT, SITE_URL, premiumLockInHeadline, premiumLockInLine, premiumPriceIncreaseAnnounced } from "@/lib/site";

// WHAT A SIGNED-OUT VISITOR GETS AT /premium (owner, 2026-12-30: "I click on the premium button and it takes forever to load"). The same
// page as ../page.tsx shows someone who has not bought, minus every read that made them wait: no session, no database, no Stripe. It is
// stored whole and served from the edge; next.config.js sends /premium here when there is no session cookie. Whoever turns out to be
// signed in is told apart in the browser (usePlan). Never read a cookie, a header or the database here.
export const revalidate = 21600;

const usd = (a: string) => (a.startsWith("$") ? `US${a}` : a);
const amount = (a: string) => Number(a.replace(/[^0-9.]/g, ""));
const TRIAL = premiumTrialEnabled() ? `${PREMIUM_TRIAL_DAYS} days free, ` : "";
const TITLE = `RiftCompare Premium: ${TRIAL ? `${TRIAL}then ` : ""}${usd(PREMIUM_PRICE_AMOUNT)}/mo`;
const DESCRIPTION = `Price alerts, full price history and every deal below market for Riftbound, plus the cheapest delivered order for your whole list. ${TRIAL ? `${TRIAL}then ` : ""}${usd(PREMIUM_PRICE_AMOUNT)}/month or ${usd(PREMIUM_ANNUAL_AMOUNT)}/year. Cancel anytime. Comparing prices stays free.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: pageAlternates("/premium"),
  openGraph: pageOpenGraph({ title: TITLE, description: DESCRIPTION, url: "/premium", images: ["/premium/opengraph-image"] }),
};

export default function PremiumPlansPage() {
  const checkoutLive = premiumCheckoutEnabled();
  return (
    <div className="mx-auto max-w-7xl">
      <PremiumRecoveryBeacon />
      <AppPremiumNotice />
      <Breadcrumbs trail={[{ name: "Premium", href: "/premium" }]} />
      <PassReturn />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson({
            "@context": "https://schema.org",
            "@type": "Product",
            name: "RiftCompare Premium",
            description: DESCRIPTION,
            brand: { "@type": "Organization", name: "RiftCompare", url: SITE_URL },
            offers: { "@type": "Offer", name: "RiftCompare Premium", price: String(amount(PREMIUM_PRICE_AMOUNT)), priceCurrency: "USD", url: `${SITE_URL}/premium`, availability: "https://schema.org/InStock" },
          }),
        }}
      />
      <div className="google-anno-skip">
        <PremiumPageView signedIn={false} />
        <CtaZone location="pricing">
          <VisitorPlans
            silver={{ month: amount(PREMIUM_PRICE_AMOUNT), year: amount(PREMIUM_ANNUAL_AMOUNT) }}
            note={premiumPriceIncreaseAnnounced() && <p className="pl-note" data-rise><strong>{premiumLockInHeadline()}</strong> {premiumLockInLine()}</p>}
            passes={checkoutLive && publicPassOffers().length > 0}
            guarantee={MONEY_BACK_LINE}
            checkoutLive={checkoutLive}
          />
        </CtaZone>
        <details className="mx-auto mt-3 max-w-md">
          <summary className="mx-auto w-fit cursor-pointer text-xs font-semibold text-slate-400 hover:text-slate-200">Have a creator code?</summary>
          <div className="mt-2"><CreatorCodeBox initial={null} fromUrl={null} /></div>
        </details>
      </div>
    </div>
  );
}
