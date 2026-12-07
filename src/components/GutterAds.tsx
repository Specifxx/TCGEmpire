"use client";
// The side rails (owner, 2026-12-06: "a couple of cards or sealed products in rectangles on the left and right side that kinda blend
// into the background … the Ad disclosure in extremely small fine print … only where there is empty side space"). Two TCGplayer
// tiles on the left and two on the right of a wide window, from the same CDN-held picks the banners and the dock read (one request a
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
import { useCountry } from "./CountryProvider";
import { adBlockAllowed } from "@/lib/ad-routes";
import { load } from "./InlineAds";
import { railTiles, type MiniData, type Tile } from "./PhoneDockAds";

/** The narrowest window with room for a rail either side of the page's 1152px content (about 144px each). */
export const GUTTER_MIN = 1440;
const BANNER = 4;
/** Tiles per side. */
export const PER_SIDE = 5;

/** The tiles after the banner's four, so a page never shows the same card twice; all of them when too few are left. Pure. */
export function pastBanner<T>(tiles: T[]): T[] {
  const rest = tiles.slice(BANNER);
  return rest.length >= PER_SIDE * 2 ? rest : tiles;
}

/** Left then right, sharing the tiles evenly (the left takes the extra one) up to PER_SIDE each, so a short pool never leaves one side empty. Pure. */
export function splitSides<T>(tiles: T[]): { left: T[]; right: T[] } {
  const left = Math.min(PER_SIDE, Math.ceil(tiles.length / 2));
  return { left: tiles.slice(0, left), right: tiles.slice(left, left + PER_SIDE) };
}

/** ON since 2026-12-06 (owner: side rails on the empty wide-screen sides of every TCG compare site). */
export const GUTTER_ADS_ON = true;

export function GutterAds() {
  if (!GUTTER_ADS_ON) return null;
  return <GutterAdsOn />;
}

function Rail({ side, tiles, pageType, country }: { side: "left" | "right"; tiles: Tile[]; pageType: string; country: string }) {
  return (
    <div className={`gutter-ads gutter-ads-${side}`} data-ad="">
      <p className="gutter-ad-label">Ad</p>
      <ul role="list" className="gutter-list">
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
    load("").then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [on]);
  if (!on || !data) return null;
  const tiles: Tile[] = pastBanner(railTiles(data, country, "gutter").tcg.filter((t) => t.image));
  const { left, right } = splitSides(tiles);
  if (left.length < 1 || right.length < 1) return null;
  const pageType = `gutter-${pathname?.split("/")[1] || "home"}`;
  return (
    <>
      <Rail side="left" tiles={left} pageType={pageType} country={country} />
      <Rail side="right" tiles={right} pageType={pageType} country={country} />
    </>
  );
}
