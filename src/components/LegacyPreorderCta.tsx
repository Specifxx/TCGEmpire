import { getSetBoxOffers, getSetBoxRows } from "@/lib/radiance-cta";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "@/lib/sets/legacy";
import type { BoxRowsSurface } from "./BoxRows";
import { LegacyPreorderCtaView } from "./LegacyPreorderCtaView";
import { LegacyPreorderShelf } from "./LegacyPreorderShelf";
import { ReleaseAlertSignup } from "./ReleaseAlertSignup";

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
// pressed. The card gallery draws the rows too
// (2027-01-01).
export async function LegacyPreorderCta({
  placement,
  page = "/blog",
  pageType = "article",
  surface,
}: {
  placement: "top" | "intro" | "section";
  page?: string;
  pageType?: "article" | "set_hub" | "gallery";
  surface?: BoxRowsSurface;
}) {
  if (!isBeforeLegacyRelease()) return null;
  // On the set hub and after an article's intro (the Legends guide's first section is ten screens long): the case, box, Vault Bundle and decks with eBay and TCGplayer buttons (2027-01-01).
  if (pageType === "set_hub") return <LegacyPreorderShelf page={page} pageType={pageType} id="legacy-box-prices" className="my-6" />;
  if (placement === "intro") return <LegacyPreorderShelf page={page} pageType={pageType} className="my-6" />;
  if (placement === "section") return <ReleaseAlertSignup setCode="LGC" setName="Legacy" source="article" className="my-6 max-w-lg" />;
  const offers = await getSetBoxOffers(LEGACY_SET_CODE, page).catch(() => ({}));
  const rows = await getSetBoxRows(LEGACY_SET_CODE, page).catch(() => ({}));
  return <LegacyPreorderCtaView offers={offers} rows={rows} pageType={pageType} surface={surface} />;
}
