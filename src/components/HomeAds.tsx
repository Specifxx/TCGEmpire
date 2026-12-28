"use client";
// The home page's ads (owner, 2026-12-28: "move the ad positions to the very, very top … right under the hero", "ads in the hero ... that
// actually look really really cool"). This site's half: which products, which links. HomeAdsKit.tsx and home-ads.css draw them, the SAME
// files on DexCompare and MTG Compare: copy a change across, never fork it.
//   HeroAd    inside the hero: a TCGplayer and an eBay display case either side of the headline on a wide screen, one slim strip below it.
//   BrowseAds right under the hero: "Browse Riftbound on TCGplayer" beside "Live Riftbound listings on eBay", real boxes with real prices.
// Browser only: the server draws an empty place of the same height, so no server text and no layout shift. Sealed picks from
// /api/takeover-picks (CDN-held; no eBay call), chosen in lib/home-ads.ts. Every link through OutboundLink, rel sponsored, labelled Ad.
// Placements: tcg_hero / hero_<market>, tcg_browse / browse_<market>. Shown to everyone (owner, 2026-12-02). Never Amazon.
import { useEffect, useMemo, useState } from "react";
import { affiliateUrl, ebaySearchUrl } from "@/lib/affiliate";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { adPriceUsd } from "@/lib/fx";
import { homeAdTiles, type Priced } from "@/lib/home-ads";
import { loadSealedPicks, type SealedPicks } from "@/lib/sealed-picks";
import { useCountry } from "./CountryProvider";
import { BrowseAdsView, HeroAdView, type AdLink, type AdTile } from "./HomeAdsKit";
import { OutboundLink } from "./OutboundLink";
import { TCG_SEARCH } from "./PhoneDockAds";

const GAME = "Riftbound";
type Where = "hero" | "browse";

function useHomeAds() {
  const { country } = useCountry();
  const [picks, setPicks] = useState<{ of: Country; data: SealedPicks } | null>(null);
  useEffect(() => {
    let live = true;
    loadSealedPicks(country).then((data) => live && setPicks({ of: country, data }));
    return () => {
      live = false;
    };
  }, [country]);
  return { country, tiles: picks?.of === country ? homeAdTiles(picks.data) : null };
}

const placement = (shop: "tcg" | "ebay", where: Where, country: Country) => (shop === "tcg" ? `tcg_${where}` : `${where}_${country.toLowerCase()}`);
const tile = (p: Priced, shop: "tcg" | "ebay", country: Country, where: Where): AdTile => ({
  key: p.key,
  name: p.name,
  img: p.imageUrl.replace(/_in_1000x1000\./, "_in_400x400."),
  href: affiliateUrl(p.url, placement(shop, where, country), "/"),
  price: shop === "tcg" ? adPriceUsd(p.priceCents) : formatMoney(p.priceCents, currencyOf(country)),
});

/** The kit's link: ours, so the click is counted and the rel is right. */
const linkFor = (country: Country, where: Where): AdLink =>
  function A({ shop, href, className, label, children }) {
    return (
      <OutboundLink href={href} retailer={`${shop === "tcg" ? "tcgplayer" : "ebay"}_${where}`} country={country} pageType="homepage" surface={where === "hero" ? "home_hero_ad" : "home_browse_ads"} className={className} aria-label={label}>
        {children}
      </OutboundLink>
    );
  };

export function HeroAd() {
  const { country, tiles } = useHomeAds();
  const A = useMemo(() => linkFor(country, "hero"), [country]);
  const { tcg, ebay } = tiles?.hero ?? { tcg: null, ebay: null };
  return <HeroAdView tcg={tcg && tile(tcg, "tcg", country, "hero")} ebay={ebay && tile(ebay, "ebay", country, "hero")} A={A} />;
}

export function BrowseAds() {
  const { country, tiles } = useHomeAds();
  const A = useMemo(() => linkFor(country, "browse"), [country]);
  // The place holds its height until the picks are in.
  if (!tiles) return <div className="ha-browse" />;
  return (
    <BrowseAdsView
      A={A}
      tcg={{
        title: `Browse ${GAME} on TCGplayer`,
        sub: country === "US" ? "Market prices today" : "Prices in US$",
        cta: "Shop TCGplayer",
        href: affiliateUrl(TCG_SEARCH, placement("tcg", "browse", country), "/"),
        tiles: tiles.browse.tcg.map((p) => tile(p, "tcg", country, "browse")),
      }}
      ebay={{
        title: `Live ${GAME} listings on eBay`,
        sub: "Buy It Now prices",
        cta: "Shop eBay",
        href: ebaySearchUrl(country, GAME, placement("ebay", "browse", country)),
        tiles: tiles.browse.ebay.map((p) => tile(p, "ebay", country, "browse")),
      }}
    />
  );
}
