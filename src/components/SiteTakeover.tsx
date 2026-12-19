"use client";
// RiftCompare's takeover pop-up (owner, 2026-12-16: "Riftcompare now gets pop ups too"; the rules are lib/takeover-kit.ts, shared
// with the other sites). Rift was the no-pop-up control of the 11-16 Dec tests; from now on it runs both programmes, TCGplayer and
// eBay 50/50, and keeps 10% of browsers as a holdout that never sees it, so buy_click (tko_arm) can still show the pop-up's NET
// effect on earnings (on Dex it took about a third of the page's other buy clicks).
//   Tiles are SEALED only, cases first, then boxes, then bundles (owner, 2026-12-18: "boxes and not cards … cases are
//   important"; lib/takeover-sealed.ts, /api/takeover-picks, CDN-held per market, no eBay call).
//   • TCGplayer arm: TCGplayer's own US listing of each product, US$ shown ≈ in the visitor's currency; sub id rc-<page>-tcg_takeover.
//   • eBay arm: the eBay listing the sealed import holds for the visitor's market, else a tagged eBay search for that product;
//     EPN customid takeover_<market>.
import { useCountryMaybe } from "./CountryProvider";
import { NoPopupsForPremium } from "./NoPopupsForPremium";
import { TakeoverKit, type KitConfig, type KitTile } from "./TakeoverKit";
import { CORE_QUIET } from "@/lib/core-quiet";
import { affiliateUrl, ebaySearchUrl, impactUrl } from "@/lib/affiliate";
import { adPriceFromUsd } from "@/lib/fx";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { TCG_SEARCH } from "./PhoneDockAds";
import type { KitStore } from "@/lib/takeover-kit";
import type { SealedTile } from "@/lib/takeover-sealed";
import { firePremiumClickBeacon } from "@/lib/analytics";
import { POPUP_UPSELL_SURFACE } from "@/lib/popup-upsell";

export const SITE_TAKEOVER_ON = true;
/** 20% never see it (10% until 19 Dec 2026; raised with the k3 tone-down so the net effect on buy clicks and return visits
 *  reads sooner): the measuring stick for net earnings (owner's coordinator note, 2026-12-16). */
export const TAKEOVER_HOLDOUT = 0.2;

type Picks = { tcg: SealedTile[]; ebay: SealedTile[] };
const picks = new Map<string, Promise<Picks>>();
/** Sealed only, cases first (owner, 2026-12-18): /api/takeover-picks, one CDN-held answer per market. */
function loadPicks(country: string) {
  let p = picks.get(country);
  if (!p) {
    p = fetch(`/api/takeover-picks?c=${encodeURIComponent(country)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => ({ tcg: (d?.tcg ?? []) as SealedTile[], ebay: (d?.ebay ?? []) as SealedTile[] }))
      .catch(() => ({ tcg: [], ebay: [] }));
    picks.set(country, p);
  }
  return p;
}

/** Boxes, cases and bundles only: never a single card (owner, 2026-12-18). */
export function riftTakeoverTiles(d: Picks, store: KitStore, country: string, path: string): KitTile[] {
  if (store === "tcgplayer") {
    return d.tcg
      .filter((p) => p.url && p.imageUrl && p.priceCents)
      .map((p) => ({ key: p.key, href: affiliateUrl(p.url, "tcg_takeover", path), image: p.imageUrl, name: p.name, price: adPriceFromUsd(p.priceCents!, currencyOf(country as Country)) }));
  }
  const src = `takeover_${country.toLowerCase()}`;
  return d.ebay
    .filter((p) => p.imageUrl)
    .map((p) => ({
      key: p.key,
      href: p.url ? affiliateUrl(p.url, src, path) : ebaySearchUrl(country, p.name, src),
      image: p.imageUrl,
      name: p.name,
      price: p.url && p.priceCents ? formatMoney(p.priceCents, currencyOf(country as Country)) : null,
    }));
}

function RiftTakeover() {
  const country = useCountryMaybe()?.country ?? "US";
  const cfg: KitConfig = {
    on: SITE_TAKEOVER_ON,
    quiet: CORE_QUIET,
    // TCGplayer only from 19 Dec 2026 (owner, 18 Dec: "the pop-up ads should be more focused around TCG player"). The 16-18 Dec split
    // here: TCGplayer tiles clicked by 20 of 570 browsers shown, eBay by 7 of 513, with paid clickers per arm level (17 vs 21); across
    // the network's takeover tags 12-18 Dec TCGplayer A$191.56 against eBay A$29.98. A browser that kept "ebay" is dealt again.
    stores: ["tcgplayer"],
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
  return <TakeoverKit cfg={cfg} load={(s, path) => loadPicks(country).then((d) => riftTakeoverTiles(d, s, country, path))} />;
}

/** Never for Premium members (owner, 2026-12-13). */
export function SiteTakeover() {
  return (
    <NoPopupsForPremium>
      <RiftTakeover />
    </NoPopupsForPremium>
  );
}
