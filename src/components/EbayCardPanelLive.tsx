"use client";

import { GradedPriceHistory } from "./GradedPriceHistory";
import { useEffect, useState } from "react";
import { EbayTabs, type EbayTab } from "./EbayTabs";
import type { AdListing } from "./EbayAdCarouselLive";
import { QUICK_EBAY_MAX, QuickEbayListings, ebaySearchTiles, useSetTcgPicks, type QuickEbayTile } from "./QuickAds";
import { ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import { EbayGradedLive, type GradedRow } from "./EbayGradedLive";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { useCountry } from "./CountryProvider";

/**
 * Client half of the card page's eBay panel.
 *
 * Tabs appear only for the ones that have something in THIS market. A tab that
 * opens onto "nothing here" is worse than no tab: it advertises a section the
 * card does not have. Most cards will show a single Listings tab and no chrome
 * at all (EbayTabs hides the tablist for one tab); chase cards also get Graded.
 *
 * WHICH TAB OPENS is chosen the same way, and that is not cosmetic. A chase card
 * can have no RAW eBay copy in a market while having slabs there — every live
 * listing is graded, so they are all routed to the Graded tab and the Listings
 * tab falls back to the generic "search eBay" CTA. Opening on
 * that CTA tells the visitor we found nothing, one unremarkable click away from
 * the copies we did find. Reported as a matching bug against
 * /card/irelia-fervent-sfd-225s-221 on AU (2026-09-19), where all three AU
 * results were a keychain and two PSA 10s: the pipeline was right, the landing
 * tab was wrong. So when this market has no raw listings but does have slabs,
 * Graded opens. A tab the visitor clicks themselves always wins after that.
 *
 * Counts are computed per market, which is why this is a client component — the
 * server ships every market's rows so the page can stay ISR-cached.
 *
 * NAMED CLICKS (2026-09-26, "Pushing eBay clicks" in DECISIONS.md). This panel
 * only ever renders on the card page, so its Listings tab reports page_type
 * "card_detail" and its search CTA the EPN source "card-panel" — until then
 * the CTA shared "card-cta" with every other EbayBuyCta on the site, and the
 * carousel tiles sent no page at all. A pre-release card's CTA gets the
 * search copy ("check each listing's dispatch date"), never "Buy … on eBay".
 */
export function EbayCardPanelLive({
  cardId,
  query,
  listings,
  graded,
  className,
  preRelease = false,
  name,
  image,
  setCode,
}: {
  cardId: string;
  query: string;
  /** Ad-carousel listings, already loaded by the page for the Listings tab. */
  listings?: AdListing[];
  graded: GradedRow[];
  className?: string;
  /** The card's set has not released yet (isPreorderSetCode on the page). */
  preRelease?: boolean;
  /** For the search tiles a card with no stored listing gets (owner, 2027-01-02). */
  name: string;
  image: string | null;
  setCode: string;
}) {
  const { country } = useCountry();

  // Per-market counts computed during SSR are frozen into the ISR-cached HTML
  // and would disagree with the first client render. Same gate
  // CardMarketSection's "updated N ago" line uses.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const gradedHere = graded.filter((g) => g.country === country);
  const tiles: QuickEbayTile[] = (listings ?? [])
    .filter((l) => l.country === country)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, QUICK_EBAY_MAX)
    .map((l) => ({ key: `ad-${l.rank}`, title: l.title, imageUrl: l.imageUrl, priceCents: l.priceCents, currency: l.currency, shippingCents: l.shippingCents, href: l.url }));
  const listingsHere = tiles.length > 0;
  const setPicks = useSetTcgPicks(setCode);
  // Cheap cards are never looked up on eBay, so they get tagged searches: no price, no API call.
  const searches = listingsHere ? [] : ebaySearchTiles({ name, query, image, foil: !preRelease, more: setPicks ?? [], country, source: "card-tile" });

  // null until the visitor picks a tab, and their pick is permanent from then
  // on. Controlled rather than relying on SegmentedTabs' uncontrolled default,
  // which seeds from tabs[0] on the FIRST render — before `mounted` flips and
  // the Graded tab exists at all, so it could never land on it.
  const [picked, setPicked] = useState<string | null>(null);

  // Both Listings bodies render `bare`: the panel's own disclosure below covers
  // them. Without it the tab body added a second, identical EPN line ~50px
  // above the panel's (Vilemaw, Shen, 2026-09-23).
  const tabs: EbayTab[] = [
    {
      key: "listings",
      label: "Listings",
      // The quick view's own row of listings (owner, 2026-12-30: the item page has the quick view's format); with none here, tagged searches.
      content: (
        <QuickEbayListings tiles={listingsHere ? tiles : searches} searchHref={ebaySearchUrl(country, riftboundEbayQuery(query), "card-panel")} country={country} pageType="card_detail" />
      ),
    },
  ];
  if (mounted && gradedHere.length > 0) {
    tabs.push({
      key: "graded",
      label: "Graded",
      count: gradedHere.length,
      content: (
        <>
          <EbayGradedLive listings={gradedHere} />
          <GradedPriceHistory cardId={cardId} />
        </>
      ),
    });
  }
  const active =
    picked ?? (mounted && !listingsHere && gradedHere.length > 0 ? "graded" : "listings");

  return (
    <div className={className} data-card={cardId}>
      <EbayTabs
        tabs={tabs}
        label="eBay listings and graded copies"
        active={active}
        onActiveChange={setPicked}
      />
      {/* One disclosure for the whole panel — every tab is affiliate-tagged, and
          repeating it per tab would be noise. Outside the tabpanel so it is
          never hidden with an inactive tab. */}
      <AffiliateDisclosure partner="ebay" tight />
    </div>
  );
}
