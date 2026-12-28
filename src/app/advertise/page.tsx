import type { Metadata } from "next";
import { AdvertiseKit } from "@/components/advertise/AdvertiseKit";
import { SpotlightSignup } from "@/components/advertise/SpotlightSignup";
import { UseOurPrices } from "@/components/advertise/UseOurPrices";
import { adSite } from "@/lib/sister-ads/packages";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";
import { pageAlternates, siteOpenGraph } from "@/lib/seo";

// ADVERTISE WITH US (owner, 2026-12-07: "an advertise with us page and tiers for companies",
// the page a company finds when it asks a search engine or an AI where to advertise on a
// trading card game site). The hub: RiftCompare's own packages and every other card site's,
// because the orders, the Stripe checkout and the review all live here (lib/sister-ads/).
// Static copy and numbers from lib/sister-ads/packages.ts; nothing is read from the database.
export const revalidate = 86400;

const TITLE = "Advertise on a Trading Card Game Price Comparison Site | RiftCompare";
const DESCRIPTION =
  "Reach trading card game buyers on RiftCompare and ten more TCG price comparison sites: about 290,000 page views a month, Bronze, Silver and Gold ad packages at fixed prices, paid by card through Stripe.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: pageAlternates("/advertise"),
  openGraph: siteOpenGraph({ title: TITLE, description: DESCRIPTION, url: "/advertise" }),
};

export default function AdvertisePage() {
  return (
    <>
      <AdvertiseKit site="rift" contactEmail={CONTACT_EMAIL} api="" hub />
      {/* The Store spotlight for card shops we list (owner, 2026-12-11: free listing + paid Spotlight). */}
      <div className="adv" style={{ ["--adv-accent" as string]: adSite("rift")?.accent }}>
        <SpotlightSignup contactEmail={CONTACT_EMAIL} api="" />
        {/* People who want our shop prices for their own site or app (owner, 2026-12-28). */}
        <UseOurPrices contactEmail={CONTACT_EMAIL} siteName={SITE_NAME} api="" />
      </div>
    </>
  );
}
