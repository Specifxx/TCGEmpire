"use client";

import { isCaseName } from "@/lib/case-first";
import { useEffect, useState, type ReactNode } from "react";
import { BROWSE_MAX } from "@/lib/home-ads";

// The home pages' two ad surfaces, drawing only (owner, 2026-12-28: "move the ad positions to the very, very top … right under the hero";
// "ads that actually look really really cool"). The SAME file on DexCompare, MTG Compare and RiftCompare, styled by home-ads.css, which
// carries its own colours, so nothing here depends on a site's tokens. Each site's HomeAds.tsx brings the tiles and its own tagged link.
//
//   • BrowseAdsView: two wide cards right under the hero, eBay on white first (owner, 2026-12-30) and TCGplayer in its blue, each a row of real products.
//   • HeroAdView: two lit display cases at the hero's sides from 1200px; under that one slim strip of two products.
//   • Browser only: the server's HTML holds an empty box of the final height (home-ads.css), so no crawler reads an ad and nothing moves.
//   • A tile with no price shows none. Every link is the site's own (A), labelled "Ad".

export interface AdTile {
  key: string;
  href: string;
  img: string;
  name: string;
  /** Already formatted; null when we hold no price for it. */
  price: string | null;
  /** The tile's own placement id, when it is not the card's (a single card's twin). */
  placement?: string;
}

export interface AdSide {
  /** "Browse Pokémon on TCGplayer" */
  title: string;
  /** One short line under it. */
  sub: string;
  cta: string;
  href: string;
  tiles: AdTile[];
}

/** The site's own outbound link, which adds rel, the click event and the placement. */
export type AdLink = (p: { shop: "tcg" | "ebay"; href: string; placement?: string; className: string; label: string; children: ReactNode }) => JSX.Element;

function useMounted() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  return on;
}

function Mark({ shop }: { shop: "tcg" | "ebay" }) {
  return shop === "tcg" ? (
    <span className="ha-mark" aria-hidden="true">
      TCGplayer
    </span>
  ) : (
    <span className="ha-mark" aria-hidden="true">
      <i style={{ color: "#e53238" }}>e</i>
      <i style={{ color: "#0064d2" }}>b</i>
      <i style={{ color: "#f5af02" }}>a</i>
      <i style={{ color: "#86b817" }}>y</i>
    </span>
  );
}

const Photo = ({ t, size }: { t: AdTile; size: number }) => <img src={t.img} alt={t.name} width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" />;

function BrowseCard({ shop, side, A }: { shop: "tcg" | "ebay"; side: AdSide; A: AdLink }) {
  const on = shop === "tcg" ? "TCGplayer" : "eBay";
  return (
    <section className={`ha-card ha-${shop}`} aria-label={`Ad: ${side.title}`}>
      <div className="ha-say">
        <p className="ha-top">
          <Mark shop={shop} />
          <span className="ha-ad">Ad</span>
        </p>
        <p className="ha-title">{side.title}</p>
        <p className="ha-sub">{side.sub}</p>
        <A shop={shop} href={side.href} className="ha-btn" label={side.title}>
          {side.cta}
        </A>
      </div>
      <ul className="ha-row">
        {side.tiles.slice(0, BROWSE_MAX).map((t) => (
          <li key={t.key}>
            <A shop={shop} href={t.href} placement={t.placement} className="ha-tile" label={`${t.name}${t.price ? `, ${t.price}` : ""}, on ${on}`}>
              <span className="ha-plate">
                <Photo t={t} size={150} />
                {isCaseName(t.name) && <span className="ha-tag">Case</span>}
              </span>
              <span className="ha-name">{t.name}</span>
              <span className="ha-price">{t.price ?? "See listings"}</span>
            </A>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Right under the hero, the page's full width. Under three tiles a side draws nothing for that side. */
export function BrowseAdsView({ tcg, ebay, A }: { tcg: AdSide; ebay: AdSide; A: AdLink }) {
  const mounted = useMounted();
  const sides = ([["ebay", ebay], ["tcg", tcg]] as const).filter(([, s]) => s.tiles.length >= 3);
  if (mounted && !sides.length) return null;
  return (
    <div className="ha-browse" data-ad={mounted ? "home-browse" : undefined} data-n={sides.length}>
      {mounted && sides.map(([shop, side]) => <BrowseCard key={shop} shop={shop} side={side} A={A} />)}
    </div>
  );
}

function Case({ shop, t, A }: { shop: "tcg" | "ebay"; t: AdTile; A: AdLink }) {
  const on = shop === "tcg" ? "TCGplayer" : "eBay";
  return (
    <div className={`ha-case ha-case-${shop}`}>
      <A shop={shop} href={t.href} placement={t.placement} className="ha-glass" label={`Ad: ${t.name}${t.price ? `, ${t.price}` : ""}, on ${on}`}>
        <span className="ha-lit">
          <Photo t={t} size={220} />
          {isCaseName(t.name) && <span className="ha-tag">Case</span>}
        </span>
        <span className="ha-plinth">
          <span className="ha-name">{t.name}</span>
          <span className="ha-buy">
            <span className="ha-price">{t.price ?? "See price"}</span>
            <span className="ha-on">on {on}</span>
          </span>
        </span>
        <span className="ha-ad">Ad</span>
      </A>
    </div>
  );
}

/** Inside the hero: a display case each side on a wide window, a two-product strip on a narrower one. Never over the words or the search. */
export function HeroAdView({ tcg, ebay, A }: { tcg: AdTile | null; ebay: AdTile | null; A: AdLink }) {
  const mounted = useMounted();
  return (
    <div className="ha-hero" data-ad={mounted && (tcg || ebay) ? "home-hero" : undefined}>
      {mounted && ebay && <Case shop="ebay" t={ebay} A={A} />}
      {mounted && tcg && <Case shop="tcg" t={tcg} A={A} />}
    </div>
  );
}
