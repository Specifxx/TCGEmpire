import { getSetBoxOffers } from "@/lib/radiance-cta";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "@/lib/sets/legacy";
import { LegacyPreorderCtaView } from "./LegacyPreorderCtaView";

// "Legacy booster box pre-orders from US$159.99 · compare every store →", the
// block that routes Legacy reading traffic to /legacy-preorders: near the top of
// every legacy-tagged post and again after its first section, the way
// RadiancePreorderCta did for Radiance's season (DECISIONS.md, "Legacy season
// starts", 2026-11-01). Renders nothing from release day; Legacy's posts then
// link its set page in their own copy. Since 2026-12-22 it names the store with
// the cheapest open box and links it, and also opens /sets/legacy.
export async function LegacyPreorderCta({
  placement,
  page = "/blog",
  pageType = "article",
}: {
  placement: "top" | "section";
  page?: string;
  pageType?: "article" | "set_hub";
}) {
  if (!isBeforeLegacyRelease()) return null;
  const offers = await getSetBoxOffers(LEGACY_SET_CODE, page).catch(() => ({}));
  return <LegacyPreorderCtaView offers={offers} placement={placement} pageType={pageType} />;
}
