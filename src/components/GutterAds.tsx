"use client";
// The side rails (owner, 2026-12-06: "a couple of cards or sealed products in rectangles on the left and right side that kinda blend
// into the background … the Ad disclosure in extremely small fine print … only where there is empty side space"). Two TCGplayer
// tiles on the left and two on the right of a wide window: SEALED products on TCGplayer, most popular first at the top of both sides
// (owner, 2026-12-08; lib/sealed-tcg-picks.ts), from the same CDN-held picks the banners and the dock read (one request a
// page view, shared).
//
//   • Only where it fits: from GUTTER_MIN px wide, sized to the empty space either side of the 1152px page (globals.css `.gutter-ads`),
//     never over the page, the header or the footer. Absolutely placed in the layout's content wrapper, so nothing moves when it mounts (CLS 0).
//   • Browser only: nothing in the server HTML (no SEO change). No card, no border, no pop-up: the tiles take the page's own text colour.
//   • Labelled "Ad" in tiny print, rel sponsored through OutboundLink, tagged tcg_gutter, surface gutter_ads. TCGplayer only, never Amazon.
//     Premium members see it like everyone (owner, 2026-12-02). Routes without the banners (adBlockAllowed) get none.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { OutboundLink } from "./OutboundLink";
import { AD_USD_NOTE } from "@/lib/fx";
import { useCountry } from "./CountryProvider";
import { adBlockAllowed } from "@/lib/ad-routes";
import { load } from "./InlineAds";
import { setOfPath } from "@/lib/path-set";
import { railTiles, type MiniData, type Tile } from "./PhoneDockAds";
import { activeFeatured, type FeaturedTile } from "@/lib/featured-tile";

/** The narrowest window with room for a rail either side of the page's 1152px content (about 144px each). */
export const GUTTER_MIN = 1440;
/** Tiles per side. */
export const PER_SIDE = 5;

/**
 * Most popular first at the top of BOTH rails (owner, 2026-12-08): the tiles come ranked, and they are dealt alternately, so the
 * best is top left, the second top right, the third second left, and so on, up to PER_SIDE each. The banners are off, so no tile is
 * held back for them. Pure.
 */
export function splitSides<T>(tiles: T[]): { left: T[]; right: T[] } {
  const left: T[] = [];
  const right: T[] = [];
  tiles.forEach((t, i) => {
    const side = i % 2 === 0 ? left : right;
    if (side.length < PER_SIDE) side.push(t);
  });
  return { left, right };
}

/** ON since 2026-12-06 (owner: side rails on the empty wide-screen sides of every TCG compare site). */
// Side rails OFF (owner, 2026-12-21: "too much of us, repels people"; 6-20 Dec they earned A$128 tagged). Flip to true to restore.
export const GUTTER_ADS_ON = false;

export function GutterAds() {
  if (!GUTTER_ADS_ON) return null;
  return <GutterAdsOn />;
}

function Rail({ side, tiles, pageType, country, featured }: { side: "left" | "right"; tiles: Tile[]; pageType: string; country: string; featured?: FeaturedTile | null }) {
  return (
    <div className={`gutter-ads gutter-ads-${side}`} data-ad="rail">
      <p className="gutter-ad-label" title={country !== "US" ? AD_USD_NOTE : undefined}>Ad</p>
      <ul role="list" className="gutter-list">
        {featured && (
          <li key="featured" data-place="featured-tile">
            <OutboundLink href={featured.href} retailer="featured_tile" country={country} cardName={featured.name} pageType={pageType} surface="featured_tile" className="group block" aria-label={`${featured.name} at ${featured.sponsor} (featured, sponsored)`}>
              <span className="relative block aspect-[3/4] w-full overflow-hidden rounded-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={featured.image} alt="" aria-hidden="true" width={160} height={213} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain opacity-90 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="mt-1 line-clamp-1 block text-[11px] leading-4 opacity-70">{featured.name}</span>
              <span className="block text-[10px] leading-4 opacity-60">Featured · {featured.sponsor}</span>
            </OutboundLink>
          </li>
        )}
        {tiles.map((t) => (
          <li key={t.key}>
            <OutboundLink href={t.href} retailer="tcgplayer_gutter" country={country} cardId={t.cardId} cardName={t.name} price={t.cents / 100} pageType={pageType} surface="gutter_ads" className="group block" aria-label={`${t.name}, ${t.price}, on TCGplayer (sponsored)`}>
              <span className="relative block aspect-[3/4] w-full overflow-hidden rounded-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.image!} alt="" aria-hidden="true" width={160} height={213} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain opacity-90 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="mt-1 line-clamp-1 block text-[11px] leading-4 opacity-70">{t.name}</span>
              <span className="block text-xs font-semibold tabular-nums opacity-80">{t.price}</span>
            </OutboundLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GutterAdsOn() {
  const pathname = usePathname();
  const { country } = useCountry();
  const [wide, setWide] = useState(false);
  const [data, setData] = useState<MiniData | null>(null);
  useEffect(() => {
    if (document.documentElement.matches(".capacitor-native")) return;
    const mq = window.matchMedia(`(min-width: ${GUTTER_MIN}px)`);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const on = wide && adBlockAllowed(pathname);
  useEffect(() => {
    if (!on) return;
    let live = true;
    // The page's own set (boxes and cases plan W4): its case and box lead the rails.
    load(setOfPath(pathname)).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [on, pathname]);
  if (!on || !data) return null;
  const tiles: Tile[] = railTiles(data, country, "gutter").tcg.filter((t) => t.image);
  // The sponsor's Featured tile (lib/featured-tile.ts; off while the list is empty) takes the top left slot, one TCGplayer tile fewer.
  const featured = activeFeatured(country);
  const { left: left0, right } = splitSides(tiles);
  const left = featured ? left0.slice(0, PER_SIDE - 1) : left0;
  if (left.length < 1 || right.length < 1) return null;
  const pageType = `gutter-${pathname?.split("/")[1] || "home"}`;
  return (
    <>
      <Rail side="left" tiles={left} pageType={pageType} country={country} featured={featured} />
      <Rail side="right" tiles={right} pageType={pageType} country={country} />
    </>
  );
}
