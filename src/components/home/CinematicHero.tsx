import { AppStoreBadge } from "@/components/AppStoreBadge";
import { heroTries } from "./HomeStory";
import { SearchTries } from "./SearchTries";
import { Suspense } from "react";
import Link from "next/link";
import { ParallaxRoot } from "./ParallaxRoot";
import { CountryHeroToggle } from "@/components/CountryHeroToggle";
import { SearchBar } from "@/components/SearchBar";
import { NavIcon, type NavIconName } from "@/components/NavIcon";
import { HeroStats, MarketCompareTag, type MarketStat } from "./HeroStats";
import { NocturneComing } from "./NocturneComing";
import { HalloweenDecor } from "./HalloweenDecor";
import { ChristmasGifts } from "./ChristmasGifts";
import { HeroCards } from "./HeroCards";
import { HeroAd } from "@/components/HomeAds";
import { GiveawaySign } from "@/components/giveaway/GiveawaySign";
import { heroCards, heroDrift } from "@/lib/hero-cards";
import { cardArtThumb, cardImageSrc } from "@/lib/card-image-url";
import type { CardTileData } from "@/components/CardTile";
import type { Country } from "@/lib/country";

/** The bit of a region home page (/au, /uk, /sg, /ca) that varies the
 *  hero's copy and locks its stat block — see app/au/page.tsx etc. */
export interface HeroRegion {
  code: Country;
  /** e.g. "Australian", "US", "UK" — reused verbatim from lib/country.ts's
   *  COUNTRIES so the hero never invents its own copy of that map. */
  adjective: string;
}

// Short place names for the h1 of a region page ("Riftbound Card Prices in the UK"), deliberately NOT
// CountryInfo.place, which spells out "the United Kingdom" for prose elsewhere.
const SHORT_PLACE: Record<Country, string> = {
  AU: "Australia",
  US: "the US",
  UK: "the UK",
  SG: "Singapore",
  CA: "Canada",
  // "Europe", not "the EU": after "in" this reads as a place. The market's formal label is COUNTRIES.EU.label.
  EU: "Europe",
};

// THE WAYS IN (owner, 2026-11-13: "the product's very easy to access rather than have everything everywhere all at
// once"). Six doors to the six things people come for, each a real route, drawn with the site's own line icons. They
// replace the hero's six trending-card chips, its "All N cards" link and its Premium link: a card is one search away,
// and the search's own empty state still lists the trending ones. The same six on every region home.
const WAYS: { href: string; label: string; icon: NavIconName }[] = [
  { href: "/browse", label: "Card database", icon: "browse" },
  { href: "/sealed", label: "Sealed", icon: "collection" },
  { href: "/tools/deal-finder", label: "Deals", icon: "deals" },
  { href: "/sets", label: "Sets", icon: "news" },
  { href: "/price-guide", label: "Price guide", icon: "prices" },
  { href: "/sealed?type=Booster+Case", label: "Cases", icon: "decks" },
];

/** The entrance order of one part of the hero (globals.css `.rb-rise`): each part rises 80ms after the one before. */
const riseAt = (i: number) => ({ "--rise": i }) as React.CSSProperties;

// THE HOME PAGE'S HERO: ONE FULL SCREEN (owner, 2026-12-25: "I like the old hero was better, where it's just one massive screen, and it
// filled up the entire screen. And I want more scroll animations"; DECISIONS.md "The full-screen hero is back"). It reverses the short
// hero of words of 2026-11-13/27. Top to bottom, centred on a lit stage:
//   1. at most ONE small eyebrow, in season (the Christmas gift guide; Nocturne at Halloween),
//   2. the h1, word for word what it was (the head term; tests/keyword-ownership.test.ts),
//   3. the buy phrase and one short line,
//   4. the card search, the page's main action (from sm; a phone has the header's own full-width search directly above this),
//   5. the market switch and one quiet line of numbers,
//   6. the cards: five of today's most wanted, real art with the visitor's price, settled across the whole width (HeroCards),
//   7. the six ways in, on a glass bar over the foot of the cards.
// Beside the words: the giveaway's small sign at the top right, and one TCGplayer and one eBay display case (HeroAd; a strip on phones).
//
// The stage's colour is the middle card's own art, enlarged and blurred (the same small file the cards already load, so no extra
// download), so it changes with them. It breaks out of the centred column to fill the window; ParallaxRoot is a plain server
// element kept for the stable `#rc-hero` marker other components watch.
//
// MOTION is CSS only (globals.css, `show:start`; owner, 2026-12-28: "one where the cards are falling down and shifting and blurring in and
// out", "more gradient colours lighting up, fading, blurring"): the cards fall in blurred and come into focus as they settle, more fall
// large and soft in front of the lens or small and dim behind, two lights breathe, and scrolling lets everything fall on, apart and out
// of focus. The words, the search and the buttons never blur or move. Off under prefers-reduced-motion, which gets the settled picture.
//
// SERVER/CLIENT: this is a server component. The interactive leaves (SearchBar, CountryHeroToggle, HeroStats, HeroCards) are their own
// client components, so the h1 and the copy are in the HTML without waiting for hydration.
export function CinematicHero({
  totalCards,
  statsByCountry,
  trendingCards,
  freshness,
  freshnessAt,
  region,
  answer,
}: {
  totalCards: number;
  // Per-market counts for the stat line. Without a `region` they follow the country switcher (HeroStats is a client
  // leaf); with one, the line is locked to it, since a URL that names a market must not drift.
  statsByCountry: Record<Country, MarketStat>;
  // The search's empty-state suggestions (SearchBar's zero state). No longer drawn as chips.
  trendingCards: CardTileData[];
  freshness: string | null;
  /** ISO time of the last import: the stat line's client leaf recounts the age from it on each visit. */
  freshnessAt?: string | null;
  // Set only by RegionHome (/au, /uk, /sg, /ca, /eu). Undefined on "/" itself.
  region?: HeroRegion;
  /** Today's price, store and day in one sentence (lib/home-box-load.ts getHomeBoxLine): what an AI answer reads first. */
  answer?: string | null;
}) {
  // "US" on the root page (US first, owner 2026-09-24); a region page passes its own.
  const heroAdjective = region?.adjective ?? "US";
  const hand = heroCards(trendingCards);
  const drift = heroDrift(trendingCards);
  const glowSrc = hand.length ? cardImageSrc(hand[Math.floor(hand.length / 2)]) : null;
  const glow = glowSrc ? cardArtThumb(glowSrc) : null;
  return (
    <ParallaxShell>
      {/* The stage: the middle card's art as light, a floor that catches it. All decorative. */}
      <div className="show-stage" aria-hidden>
        {glow && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={glow} alt="" aria-hidden="true" width={320} height={447} decoding="async" className="show-glow" />
        )}
        <div className="show-light" />
        <div className="show-light show-light-b" />
        <div className="show-beam" />
        <div className="show-floor" />
        {/* Out of focus on purpose: big ones close to the lens, small ones far behind. Pictures only; the five cards below are the links. */}
        {drift.map((c) => (
          <span key={c.id} className="show-drift">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cardArtThumb(cardImageSrc(c)!)} alt="" aria-hidden="true" width={160} height={224} loading="lazy" decoding="async" />
          </span>
        ))}
        <HalloweenDecor />
      </div>

      <GiveawaySign />

      <div className="rb-hero-content container-app relative z-20 w-full text-center">
        {/* The one eyebrow, in season only: each of these renders nothing outside its own season. */}
        {/* Phones show only the title, the cards and the start-here row (owner, 2026-12-21: a visitor's phone had "a search bar and
            21 things I could click" before any product), so the eyebrow is md and up. */}
        <div className="rb-rise hero-gift max-md:hidden" style={riseAt(0)}>
          <NocturneComing />
          <ChristmasGifts />
        </div>

        <MarketCompareTag statsByCountry={statsByCountry} lockCountry={region?.code} />
        <h1 className={`mx-auto max-w-6xl text-[2.6rem] font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl ${region ? "lg:text-[4rem]" : "lg:text-7xl"}`}>
          <span className="rb-flame-text rb-flame-live">Riftbound</span> Card Prices{region ? ` in ${SHORT_PLACE[region.code]}` : ""}
        </h1>

        <p className="rb-rise hero-sub mx-auto mt-3 max-w-3xl text-slate-300 sm:mt-4" style={riseAt(1)}>
          <strong className="block text-lg font-semibold text-white sm:text-2xl">Every price. One look.</strong>
          <span className="mt-1.5 block text-sm leading-relaxed sm:text-base">
            Buy Riftbound cards at the best price. {answer ? `${answer} ` : null}Price check any card and find the cheapest place to buy: live Riftbound prices from every {heroAdjective} retailer we track{answer ? "." : ", updated daily."}
          </span>
        </p>

        {/* The main action. z-20 keeps its dropdown above the parts below it. The Suspense is the guard for
            SearchBar's useSearchParams; the real input is in the server HTML. */}
        <div className="rb-rise relative z-20 mt-5 sm:mt-6" style={riseAt(2)}>
          <Suspense fallback={<div className="input mx-auto h-14 max-w-2xl" />}>
            <SearchBar variant="hero" autoFocusDesktop trendingCards={trendingCards.slice(0, 6)} />
          </Suspense>
          <SearchTries words={heroTries(trendingCards)} />
        </div>

        <div className="rb-rise hero-markets" style={riseAt(3)}>
          <CountryHeroToggle />
        </div>

        <div className="rb-rise" style={riseAt(4)}>
          <HeroStats totalCards={totalCards} statsByCountry={statsByCountry} freshness={freshness} freshnessAt={freshnessAt} lockCountry={region?.code} />
        </div>
        <AppStoreBadge place="hero" className="mt-3 text-center" />
      </div>

      <HeroAd />
      <HeroCards cards={hand} />

      <nav aria-label="Start here" className="show-dock hero-ways">
        {WAYS.map((w) => (
          <Link key={w.href} href={w.href} prefetch={false} className="rb-way">
            <NavIcon name={w.icon} className="h-5 w-5" />
            <span>{w.label}</span>
          </Link>
        ))}
      </nav>
    </ParallaxShell>
  );
}

// `left-1/2 w-screen -translate-x-1/2` breaks the hero out of <main>'s centred column to the window's edges (the
// column is centred in the window since the rail went, so half and half is exact). `-mt-6` cancels <main>'s top
// padding so the band meets the header.
function ParallaxShell({ children }: { children: React.ReactNode }) {
  return (
    <ParallaxRoot id="rc-hero" className="relative left-1/2 z-10 -mt-6 flex w-screen -translate-x-1/2 flex-col items-center">
      {children}
    </ParallaxRoot>
  );
}
