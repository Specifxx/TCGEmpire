"use client";

import { CaseTag } from "./CaseTag";
import { useEffect, useState } from "react";
import { applyAdLook } from "@/lib/ad-look";
import { OutboundLink } from "./OutboundLink";
import { useCountry, useCountryMaybe } from "./CountryProvider";
import { affiliateUrl, ebaySearchUrl } from "@/lib/affiliate";
import { inlinePicksUrl } from "@/lib/inline-picks-url";
import { AD_USD_NOTE } from "@/lib/fx";
import { railTiles, TCG_SEARCH, type MiniData, type Tile } from "./PhoneDockAds";
import { CORE_QUIET } from "@/lib/core-quiet";
import { GUTTER_ADS_ON } from "@/lib/gutter-switch";
/** = GutterAds GUTTER_MIN (kept here, not imported: GutterAds imports this file). tests/phone-tcg-ads.test.ts pins them equal. */
export const PHONE_TCG_UNTIL = 1440;

// The two big ad banners (owner, 2026-11-14: "separate big ad banners for TCGplayer and eBay", replacing the one mixed block of
// 2026-11-13): one banner for eBay and one for TCGplayer, side by side from lg and stacked below it, each with its own "Ad" label, a
// big "Browse on …" button and up to four real cards (eBay's cheapest live listing in the visitor's market; TCGplayer's market price),
// tagged inline_<market> / tcg_inline.
//
//   • At the TOP of every page: directly under the hero on the home pages, under the page's header or breadcrumbs elsewhere.
//   • Browser only: nothing in the server HTML (no SEO change). It asks /api/mini-picks (the same CDN-held answer as the phone dock) after
//     hydration, and both banners' height is reserved from the first paint of the client (CLS 0). A side with fewer than two tiles keeps
//     its banner and shows the button alone.
//   • Calm and native: the site's own card surface, hairline border and slate text; no brand colours, no pop-up, nothing fixed.
//   • Shown to everyone, Premium members included (owner, 2026-12-02:
//     Premium sees all ads). No ad-free gate here, and no data-ad-placement
//     marker for one to hide under.
//   • eBay and TCGplayer only, every link through OutboundLink (rel sponsored), surface `inline_ads`. Never a store row, a best price, a
//     deal or an alert. One of each per page: pages place the pair once; articles (Mediavine) and the quick views never carry it.

export const INLINE_MAX = 4;

/** The banners' tiles: up to four of eBay's and up to four of TCGplayer's; a side with fewer than two is empty. Pure, for the tests. */
export function inlineTiles(data: MiniData, country: string, arm = ""): { ebay: Tile[]; tcg: Tile[] } {
  const all = railTiles(data, country, "inline", arm);
  const ebayAll = all.ebay.filter((t) => t.image);
  const tcgAll = all.tcg.filter((t) => t.image);
  return { ebay: ebayAll.length >= 2 ? ebayAll.slice(0, INLINE_MAX) : [], tcg: tcgAll.length >= 2 ? tcgAll.slice(0, INLINE_MAX) : [] };
}

// One fetch per set per page view.
const inflight = new Map<string, Promise<MiniData | null>>();
export function load(set: string): Promise<MiniData | null> {
  let p = inflight.get(set);
  if (!p) {
    p = fetch(inlinePicksUrl(set))
      .then((r) => (r.ok ? (r.json() as Promise<MiniData>) : null))
      .catch(() => null);
    inflight.set(set, p);
  }
  return p;
}

/** One banner's height: padding 32 + head 44 + tiles 176 + note 14 (+ gap). */
export const BANNER_H = 280;

function Banner({ brand, headline, cta, ctaHref, ctaRetailer, tiles, retailer, note, pageType, country }: { brand: string; headline: string; cta: string; ctaHref: string; ctaRetailer: string; tiles: Tile[]; retailer: string; note: string; pageType: string; country: ReturnType<typeof useCountry>["country"] }) {
  return (
    <aside data-ad="inline" data-inline-ads="" aria-label={`Ad: ${headline}`} className="card-surface flex min-w-0 flex-col overflow-hidden p-3 sm:p-4" style={{ height: BANNER_H }}>
      <div className="flex h-11 shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className="rounded border border-ink-700 px-1.5 text-[11px] font-bold leading-[18px] text-slate-400">Ad</span>
            <span className="text-base font-bold tracking-tight text-white">{brand}</span>
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">{headline}</p>
        </div>
        <OutboundLink href={ctaHref} retailer={ctaRetailer} country={country} pageType={pageType} surface="inline_ads" className="shrink-0 whitespace-nowrap rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-950 hover:bg-slate-200 sm:text-sm">
          {cta} →
        </OutboundLink>
      </div>
      <ul role="list" className="mt-3 flex h-[176px] shrink-0 snap-x gap-3 overflow-x-auto overflow-y-hidden">
        {tiles.map((t, i) => (
          <li key={`${retailer}-${t.key}`} className="w-[120px] shrink-0 snap-start">
            <OutboundLink href={t.href} retailer={retailer} country={country} cardId={t.cardId} cardName={t.name} price={t.cents / 100} pageType={pageType} surface="inline_ads" className="group flex h-full flex-col">
              <span className="relative block h-[100px] w-full overflow-hidden rounded-md border border-ink-700 bg-ink-950" title={`${t.name} · ${t.price}`}>
                {t.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt={t.name} width={120} height={100} loading={i < 3 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                )}
              </span>
              <span className="mt-1.5 line-clamp-2 block h-8 text-[11px] font-semibold leading-4 text-slate-200 group-hover:text-white">{t.name}</span>
              <span className="num block h-[18px] truncate text-sm font-bold leading-[18px] text-white">{t.price}</span>
            </OutboundLink>
          </li>
        ))}
      </ul>
      <p className="mt-auto h-3.5 truncate text-[11px] leading-[14px] text-slate-400">{note}</p>
    </aside>
  );
}

// `arm` ("low") marks the home page's banners (the 2026-11-18 position test ended 2026-11-19 with the pair below the deals): it reaches EPN's customid and buy_click's pageType.
/** OFF since 2026-12-03 (owner: "remove any of the other ads that aren't getting clicks"): 18 clicking visitors in 14 days out of 6,473, under the bar (2 clicks per 100 viewers, or A$20 a week outside a sale). DECISIONS.md, 2026-12-03. */
export const INLINE_ADS_ON = false;

/** Where a mount sits, always under the rails' width: "top" = right under the page's title, "bottom" = below the content, drawn only
 * while the top strip is off; none = a page with one mount. */
export type AdSpot = "top" | "bottom";

export function InlineAds(props: { setCode?: string; pageType: string; className?: string; arm?: string; at?: AdSpot; boxing?: boolean; home?: boolean }) {
  // The Boxing Day band (owner, 2026-12-25: "more ads … we dont want to miss it") draws its tiles while the other mounts stay off.
  // The home page's one ad block (owner, 2026-12-25: "ads are there on the homepage"): below the products, never in the hero.
  if (props.boxing || props.home) return <InlineAdsOn {...props} />;
  if (!INLINE_ADS_ON) return PHONE_TCG_ON ? <PhoneTcgAds pageType={props.pageType} className={props.className} at={props.at} setCode={props.setCode} /> : null;
  if (props.at === "top") return null;
  return <InlineAdsOn {...props} />;
}

function InlineAdsOn({ setCode = "", pageType, className = "", arm = "" }: { setCode?: string; pageType: string; className?: string; arm?: string }) {
  useEffect(() => applyAdLook(), []);
  const { country } = useCountry();
  const [data, setData] = useState<MiniData | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    load(setCode).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [setCode]);
  if (data === null) return null;
  if (data === undefined) {
    return (
      <div className={`grid gap-3 lg:grid-cols-2 ${className}`} aria-hidden="true">
        <div style={{ height: BANNER_H }} />
        <div style={{ height: BANNER_H }} />
      </div>
    );
  }
  const { ebay, tcg } = inlineTiles(data, country, arm);
  const pt = arm ? `${pageType}-${arm}` : pageType;
  return (
    <div className={`grid gap-3 lg:grid-cols-2 ${className}`}>
      <Banner
        brand="eBay"
        headline="Riftbound cards on eBay · live listings"
        cta="Browse on eBay"
        ctaHref={ebaySearchUrl(country, "Riftbound", `inline${arm}`)}
        ctaRetailer="ebay_inline"
        tiles={ebay}
        retailer="ebay_inline"
        note="Affiliate links: RiftCompare may earn a commission, at no extra cost to you."
        pageType={pt}
        country={country}
      />
      <Banner
        brand="TCGplayer"
        headline="Riftbound sealed on TCGplayer · TCGplayer prices"
        cta="Browse on TCGplayer"
        ctaHref={affiliateUrl(TCG_SEARCH, `tcg_inline${arm}`, `/${pageType}`)}
        ctaRetailer="tcgplayer_inline"
        tiles={tcg}
        retailer="tcgplayer_inline"
        note={`Affiliate links: RiftCompare may earn a commission, at no extra cost to you.${country !== "US" ? ` ${AD_USD_NOTE}` : ""}`}
        pageType={pt}
        country={country}
      />
    </div>
  );
}

// The phone TCGplayer strip (owner, 2026-12-08: "TCGplayer earnings have dropped … the ads aren't showing on mobile phone"). The side
// rails (GutterAds) need GUTTER_MIN px, so phones, tablets and small laptops saw no TCGplayer ad at all once the banners and the dock
// went off on 2026-12-03. Under GUTTER_MIN this renders, in the banners' own mount points (below the page's content, never above it):
//
//   • ONE TCGplayer block: SEALED products on TCGplayer, most popular first (the rails' own picks, lib/sealed-tcg-picks.ts, /api/mini-picks
//     with no set, the same CDN-held answer the rails read), up to PHONE_TCG_MAX, scrolling sideways, and a "Browse on TCGplayer" button.
//   • Small "Ad" label; rel sponsored through OutboundLink; tagged tcg_phone, retailer tcgplayer_phone, surface phone_tcg_ads, so its
//     clicks read on their own (read 22 Dec: tcgplayer_phone buy_click per 1,000 narrow visitors).
//   • Not a pop-up, not fixed, never over the page, no prompt. Its height is reserved in the server HTML (an empty box, no content, no
//     SEO change), so nothing moves (CLS 0). It hides only where another block really draws (phoneTcgHide): the rails and the phone's
//     top strip went off on 21 Dec 2026 while this still gave way to both, so phones and wide windows had no block (found 2026-12-27).
//   • On a card, sealed or set page that set's own box and case lead (`setCode`, the page's one fetch; owner, 2026-12-27).
//   • TCGplayer only: no eBay, no Amazon. Shown to everyone, Premium members included (owner, 2026-12-02).
export const PHONE_TCG_ON = true;
export const PHONE_TCG_MAX = 8;
/** The block's height: padding 24 + head 40 + gap 10 + tiles 164 + gap 6 + note 14. */
export const PHONE_TCG_H = 262;

/** The strip's tiles: sealed TCGplayer picks with a photo, most popular first, tagged tcg_phone; none when fewer than two. Pure. */
export function phoneTcgTiles(data: MiniData, country: string): Tile[] {
  const tcg = railTiles(data, country, "phone").tcg.filter((t) => t.image);
  return tcg.length >= 2 ? tcg.slice(0, PHONE_TCG_MAX) : [];
}

// ABOVE THE FOLD ON PHONES (owner, 2026-12-10: "Mobile phone ads for our websites must be near the top … should appear without having to
// scroll"; the strip sat 11,000px down a card page). Pages that place their own block now place it twice: `at="top"` in the phone's first
// screen, under the title, and `at="bottom"` in the old spot, which stands in only while the top one is off: a page never draws two.
// Same picks, same Ad label, height reserved in the server HTML (CLS 0); its clicks carry pageType `phone-top-<page>` to read on their own.
/** The compact strip's height: padding 16 + head 20 + gap 6 + tiles 120. */
export const PHONE_TOP_H = 162;
/** ON again since 2026-12-30 (owner: "Why are the TCGPlayer ads listings at the bottom of every page. They should be higher up or on the
 *  sides"). Not the banner he removed on 21 Dec (that one sat above the page's title): `at="top"` sits right UNDER the title, at every
 *  width the side rails do not reach, and a page that has it draws no block below its content. */
export const PHONE_TOP_ON: boolean = true;
const TOP_DRAWS = PHONE_TOP_ON && !CORE_QUIET;
/** The widths this mount leaves to the side rails, only while they are on. */
export const phoneTcgHide = (): string => (GUTTER_ADS_ON ? "min-[1440px]:hidden " : "");

function useBand(at: AdSpot | undefined): boolean | null {
  const [inBand, setInBand] = useState<boolean | null>(null);
  useEffect(() => {
    if (document.documentElement.matches(".capacitor-native")) return setInBand(false);
    const wide = window.matchMedia(`(min-width: ${PHONE_TCG_UNTIL}px)`);
    // Core update quiet mode (lib/core-quiet.ts): no top strip; the bottom one draws again.
    const update = () => setInBand((at === "top" ? TOP_DRAWS : at !== "bottom" || !TOP_DRAWS) && !(GUTTER_ADS_ON && wide.matches));
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, [at]);
  return inBand;
}

function PhoneTcgAds({ pageType, className = "", at, setCode = "" }: { pageType: string; className?: string; at?: AdSpot; setCode?: string }) {
  const country = useCountryMaybe()?.country ?? "US";
  const narrow = useBand(at);
  const [data, setData] = useState<MiniData | null | undefined>(undefined);
  useEffect(() => {
    if (!narrow) return;
    let live = true;
    load(setCode).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [narrow, setCode]);
  const tiles = data ? phoneTcgTiles(data, country) : [];
  if (narrow === false || data === null || (data && tiles.length === 0) || (at === "top" ? !TOP_DRAWS : at === "bottom" && TOP_DRAWS)) return null;
  if (at === "top") return <PhoneTopStrip tiles={data ? topStripTiles(data, country) : null} pageType={pageType} className={className} country={country} />;
  const box = `phone-tcg-ads ${phoneTcgHide()}${className}`;
  if (!data) return <div className={box} style={{ height: PHONE_TCG_H }} aria-hidden="true" />;
  const pt = `phone-${pageType}`;
  return (
    <aside data-ad="phone-tcg" aria-label="Ad: Riftbound sealed on TCGplayer" className={`${box} card-surface flex min-w-0 flex-col overflow-hidden p-3`} style={{ height: PHONE_TCG_H }}>
      <div className="flex h-10 shrink-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5">
            <span className="text-[10px] leading-3 text-slate-500">Ad</span>
            <span className="text-sm font-bold tracking-tight text-white">Popular sealed on TCGplayer</span>
          </p>
          <p className="truncate text-[11px] text-slate-400">Most popular first · TCGplayer{country !== "US" ? " · prices in US$" : " prices"}</p>
        </div>
        <OutboundLink href={affiliateUrl(TCG_SEARCH, "tcg_phone", `/${pt}`)} retailer="tcgplayer_phone" country={country} pageType={pt} surface="phone_tcg_ads" className="shrink-0 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-slate-200">
          Browse →
        </OutboundLink>
      </div>
      <ul role="list" className="mt-2.5 flex h-[164px] shrink-0 snap-x gap-3 overflow-x-auto overflow-y-hidden">
        {tiles.map((t, i) => (
          <li key={`phone-${t.key}`} className="w-[112px] shrink-0 snap-start">
            <OutboundLink href={t.href} retailer="tcgplayer_phone" country={country} cardId={t.cardId} cardName={t.name} price={t.cents / 100} pageType={pt} surface="phone_tcg_ads" className="group flex h-full flex-col" aria-label={`${t.name}, ${t.price}, on TCGplayer (sponsored)`}>
              <span className="relative block h-[104px] w-full overflow-hidden rounded-md bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.image!} alt="" aria-hidden="true" width={112} height={104} loading={i < 3 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-contain" />
              </span>
              <span className="mt-1 line-clamp-2 block h-8 text-[11px] font-semibold leading-4 text-slate-200 group-hover:text-white">{t.name}</span>
              <span className="num block h-[18px] truncate text-sm font-bold leading-[18px] text-white">{t.price}</span>
            </OutboundLink>
          </li>
        ))}
      </ul>
      <p className="mt-auto h-3.5 truncate text-[10px] leading-[14px] text-slate-500">Affiliate links: RiftCompare may earn a commission.</p>
    </aside>
  );
}

type StripTile = Tile & { shop: "eBay" | "TCGplayer" };

/** The strip under the title: TCGplayer's sealed products and eBay's live listings take turns, TCGplayer first (owner, 2027-01-02:
 *  "number 1 TCG Player, number 2 would be eBay"). Where one runs out the other goes on, up to PHONE_TCG_MAX. Pure. */
export function topStripTiles(data: MiniData, country: string): StripTile[] {
  const ebay = railTiles(data, country, "phone").ebay.filter((t) => t.image).map((t): StripTile => ({ ...t, key: `e${t.key}`, shop: "eBay" }));
  const tcg = phoneTcgTiles(data, country).map((t): StripTile => ({ ...t, key: `t${t.key}`, shop: "TCGplayer" }));
  const out: StripTile[] = [];
  for (let n = 0; n < Math.max(ebay.length, tcg.length); n++) out.push(...tcg.slice(n, n + 1), ...ebay.slice(n, n + 1));
  return out.slice(0, PHONE_TCG_MAX);
}

/** The first-screen strip: compact, one row of small tiles scrolling sideways, Ad label, Browse button. Every width under the rails. */
function PhoneTopStrip({ tiles, pageType, className, country }: { tiles: StripTile[] | null; pageType: string; className: string; country: ReturnType<typeof useCountry>["country"] }) {
  const box = `phone-tcg-ads phone-tcg-top ${phoneTcgHide()}${className}`;
  if (!tiles) return <div className={box} style={{ height: PHONE_TOP_H }} aria-hidden="true" />;
  const pt = `phone-top-${pageType}`;
  return (
    <aside data-ad="phone-top" aria-label="Ad: Riftbound on TCGplayer and eBay" className={`${box} card-surface flex min-w-0 flex-col overflow-hidden p-2`} style={{ height: PHONE_TOP_H }}>
      <div className="flex h-5 shrink-0 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="text-[10px] leading-3 text-slate-500">Ad</span>
          <span className="truncate text-xs font-bold tracking-tight text-white">Top picks · TCGplayer and eBay</span>
        </p>
      </div>
      <ul role="list" className="mt-1.5 flex h-[120px] shrink-0 snap-x gap-2 overflow-x-auto overflow-y-hidden">
        {tiles.map((t, i) => (
          <li key={`top-${t.key}`} className="w-[84px] shrink-0 snap-start sm:w-auto sm:min-w-[84px] sm:flex-1">
            <OutboundLink href={t.href} retailer={t.shop === "eBay" ? "ebay_phone" : "tcgplayer_phone"} country={country} cardId={t.cardId} cardName={t.name} price={t.cents / 100} pageType={pt} surface="phone_tcg_ads" className="group flex h-full flex-col" aria-label={`${t.name}, ${t.price}, on ${t.shop} (sponsored)`}>
              <span className="relative block h-[66px] w-full overflow-hidden rounded-md bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.image!} alt="" aria-hidden="true" width={84} height={66} loading={i < 3 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-contain" />
                <CaseTag name={t.name} />
              </span>
              <span className="mt-1 block h-[14px] truncate text-[10px] font-semibold leading-[14px] text-slate-200 group-hover:text-white">{t.name}</span>
              <span className="num block h-4 truncate text-xs font-bold leading-4 text-white">{t.price}</span>
              <span className={`mt-0.5 block h-[14px] shrink-0 truncate rounded-sm text-center text-[10px] font-bold leading-[14px] ${t.shop === "TCGplayer" ? "bg-[#1f6fe5] text-[#ffffff]" : "border border-ink-700 text-slate-200"}`}>{t.shop}</span>
            </OutboundLink>
          </li>
        ))}
      </ul>
    </aside>
  );
}
