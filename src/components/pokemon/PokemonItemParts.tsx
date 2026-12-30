"use client";

// The listings and the history round the Pokémon product page's price board, in the quick view's blocks (owner, 2026-12-30). The page's
// server HTML carries every market's own; these pick the visitor's.
import { ebaySearchUrl } from "@/lib/affiliate";
import { pokemonEbayQuery } from "@/lib/pokemon/ebay-query";
import type { PkQuickExtras } from "@/lib/pokemon/types";
import { AffiliateDisclosure } from "../AffiliateDisclosure";
import { useCountry } from "../CountryProvider";
import { QuickEbayListings, QuickTcgListings } from "../QuickAds";
import { QuickHistory } from "../QuickHistory";

export function PokemonItemTcg({ quick }: { quick: PkQuickExtras }) {
  const { country } = useCountry();
  if (quick.tcg.length === 0) return null;
  return <QuickTcgListings tiles={quick.tcg.map((t) => ({ ...t, key: t.slug, sealed: true }))} seeAllHref={quick.seeAllHref} country={country} pageType="pokemon_product" />;
}

export function PokemonItemEbay({ quick, name }: { quick: PkQuickExtras; name: string }) {
  const { country } = useCountry();
  const tiles = (quick.ebay[country] ?? []).map((t) => ({ ...t, key: t.slug, title: t.name }));
  if (tiles.length === 0) return null;
  return (
    <>
      <QuickEbayListings tiles={tiles} searchHref={ebaySearchUrl(country, pokemonEbayQuery(name), "pkmn-product")} country={country} pageType="pokemon_product" kind="sealed" />
      <AffiliateDisclosure partner="ebay" tight />
    </>
  );
}

export function PokemonItemHistory({ quick }: { quick: PkQuickExtras }) {
  return <QuickHistory points={quick.history.map((h) => ({ t: Date.parse(h.day), v: h.cents }))} where="TCGplayer market price, US$" currency="USD" older={null} />;
}
