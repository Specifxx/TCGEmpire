import { getSetBoxOffers, getSetBoxRows } from "@/lib/radiance-cta";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "@/lib/sets/legacy";
import type { BoxRowsSurface } from "./BoxRows";
import { LegacyPreorderCtaView } from "./LegacyPreorderCtaView";

// "Legacy booster box pre-orders from US$159.99 · compare every store →", the
// block that routes Legacy reading traffic to /legacy-preorders: near the top of
// every legacy-tagged post and again after its first section, the way
// RadiancePreorderCta did for Radiance's season (DECISIONS.md, "Legacy season
// starts", 2026-11-01). Renders nothing from release day; Legacy's posts then
// link its set page in their own copy. It names no store
// (owner, 2026-12-30); it also opens /sets/legacy.
//
// On an ARTICLE the top block is the booster box's first price rows, not one line (2026-12-31): 3% of phone visitors who landed on a
// Rift guide pressed a buy link, against a third on /legacy-preorders, because the line needed a second page before a price could be
// pressed. /sets/legacy has its own rows, so it keeps the line. The card gallery draws the rows too
// (2027-01-01).
export async function LegacyPreorderCta({
  placement,
  page = "/blog",
  pageType = "article",
  surface,
}: {
  placement: "top" | "section";
  page?: string;
  pageType?: "article" | "set_hub" | "gallery";
  surface?: BoxRowsSurface;
}) {
  if (!isBeforeLegacyRelease()) return null;
  const offers = await getSetBoxOffers(LEGACY_SET_CODE, page).catch(() => ({}));
  const rows = pageType !== "set_hub" && placement === "top" ? await getSetBoxRows(LEGACY_SET_CODE, page).catch(() => ({})) : undefined;
  return <LegacyPreorderCtaView offers={offers} rows={rows} placement={placement} pageType={pageType} surface={surface} />;
}
