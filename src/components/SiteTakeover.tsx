"use client";
// RiftCompare's takeover pop-up (owner, 2026-12-16: "Riftcompare now gets pop ups too"; the rules are lib/takeover-kit.ts, shared
// with the other sites). Rift was the no-pop-up control of the 11-16 Dec tests; from now on it runs both programmes, TCGplayer and
// eBay 50/50, and keeps 10% of browsers as a holdout that never sees it, so buy_click (tko_arm) can still show the pop-up's NET
// effect on earnings (on Dex it took about a third of the page's other buy clicks).
//   • TCGplayer arm: the sealed products the side rails show (most popular first), US$ shown ≈ in the visitor's currency;
//     Impact sub id rc-<page>-tcg_takeover.
//   • eBay arm: the site's own live eBay listings for the visitor's market (no new eBay call: /api/mini-picks, CDN-held), else a
//     tagged eBay search per sealed product; EPN customid takeover_<market>.
import { useCountryMaybe } from "./CountryProvider";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { TakeoverKit, type KitConfig, type KitTile } from "./TakeoverKit";
import { CORE_QUIET } from "@/lib/core-quiet";
import { affiliateUrl, ebaySearchUrl, impactUrl } from "@/lib/affiliate";
import { adPriceFromUsd } from "@/lib/fx";
import { currencyOf, type Country } from "@/lib/country";
import { ebayImg } from "@/lib/ebay";
import { formatMoney } from "@/lib/format";
import { selectPicks, type PickListing } from "./EbayPicksLive";
import type { TcgPick } from "./TcgplayerPicksLive";
import { TCG_SEARCH } from "./PhoneDockAds";
import type { KitStore } from "@/lib/takeover-kit";
import { firePremiumClickBeacon } from "@/lib/analytics";
import { POPUP_UPSELL_SURFACE } from "@/lib/popup-upsell";

export const SITE_TAKEOVER_ON = true;
/** 10% never see it: the measuring stick for net earnings (owner's coordinator note, 2026-12-16). */
export const TAKEOVER_HOLDOUT = 0.1;

let picks: Promise<{ ebay: PickListing[]; tcg: TcgPick[] }> | null = null;
function loadPicks() {
  picks ??= fetch("/api/mini-picks")
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => ({ ebay: (d?.ebay ?? []) as PickListing[], tcg: (d?.tcg ?? []) as TcgPick[] }))
    .catch(() => ({ ebay: [], tcg: [] }));
  return picks;
}

export function riftTakeoverTiles(d: { ebay: PickListing[]; tcg: TcgPick[] }, store: KitStore, country: string, path: string): KitTile[] {
  if (store === "tcgplayer") {
    return d.tcg
      .filter((p) => p.url && p.imageUrl)
      .map((p) => ({ key: p.cardId, href: affiliateUrl(p.url, "tcg_takeover", path), image: p.imageUrl, name: p.name, price: adPriceFromUsd(p.priceCents, currencyOf(country as Country)) }));
  }
  const live = selectPicks(d.ebay, country, 12)
    .filter((l) => l.imageUrl)
    .map((l) => ({ key: l.cardId, href: affiliateUrl(l.url, `takeover_${l.country.toLowerCase()}`, path), image: ebayImg(l.imageUrl!, 300), name: l.cardName, price: formatMoney(l.priceCents, l.currency) }));
  if (live.length >= 4) return live;
  return d.tcg
    .filter((p) => p.imageUrl)
    .map((p) => ({ key: p.cardId, href: ebaySearchUrl(country, p.name, `takeover_${country.toLowerCase()}`), image: p.imageUrl, name: p.name, price: null }));
}

function RiftTakeover() {
  const country = useCountryMaybe()?.country ?? "US";
  const cfg: KitConfig = {
    on: SITE_TAKEOVER_ON,
    quiet: CORE_QUIET,
    stores: ["tcgplayer", "ebay"],
    holdout: TAKEOVER_HOLDOUT,
    siteName: "RiftCompare",
    what: "Riftbound",
    converted: country !== "US",
    allHref: (s) =>
      s === "ebay"
        ? ebaySearchUrl(country, "Riftbound", `takeover_${country.toLowerCase()}`)
        : impactUrl(TCG_SEARCH, "rc-takeover-tcg_all"),
    // One Premium covers RiftCompare and every sister site (owner, 2026-12-17); the surface rides into checkout and Stripe.
    premium: { href: "/premium", onClick: () => firePremiumClickBeacon(POPUP_UPSELL_SURFACE) },
  };
  return <TakeoverKit cfg={cfg} load={(s, path) => loadPicks().then((d) => riftTakeoverTiles(d, s, country, path))} />;
}

/** Never for Premium members (owner, 2026-12-13). */
export function SiteTakeover() {
  return (
    <NoPopupsForPremium>
      <RiftTakeover />
    </NoPopupsForPremium>
  );
}
