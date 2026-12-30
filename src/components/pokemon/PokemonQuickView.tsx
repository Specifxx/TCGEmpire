"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { formatMoney } from "@/lib/format";
import { ebaySearchUrl } from "@/lib/affiliate";
import { kindInfo } from "@/lib/pokemon/kinds";
import { pokemonEbayQuery } from "@/lib/pokemon/ebay-query";
import { formatDay, pokemonImageAlt, sourceWord } from "@/lib/pokemon/format";
import { formatPerPack } from "@/lib/pokemon/value";
import type { PkBoard, PkQuickExtras, PkTile } from "@/lib/pokemon/types";
import type { Country } from "@/lib/country";
import { dexOpen, storesWord, type DexLink } from "@/lib/pokemon/dexcompare";
import { useCountry } from "../CountryProvider";
import { OutboundLink } from "../OutboundLink";
import { AffiliateDisclosure } from "../AffiliateDisclosure";
import { Dialog } from "../ui/Dialog";
import { QuickEbayListings, QuickTcgListings } from "../QuickAds";
import { QuickHistory } from "../QuickHistory";
import { QuickCheapest, QuickHead, QuickLayout } from "../QuickLayout";
import { PokemonBoardView } from "./PokemonBoardView";
import { closeQuickViewUrl, onQuickViewHistory, openQuickViewUrl } from "@/lib/quick-view-url";

// The Pokémon twin of SealedQuickView: a tile opens the price board in place.
// Unlike Riftbound sealed, the tile does not carry every offer (a grid of a
// thousand products would ship megabytes), so the board is fetched on open
// from /api/pokemon/product/[slug] — one CDN-cached response per product. The
// header, the tile's own figures and the eBay search render at once; only the
// comparison waits for the fetch. Mounted by app/pokemon/layout.tsx only.

type Opened = { tile: PkTile; currency: string };
type Boards = Record<Country, PkBoard>;
type Loaded = { boards: Boards; dex: Partial<Record<Country, DexLink | null>>; quick: PkQuickExtras | null };

const Ctx = createContext<{ open: (tile: PkTile, currency: string) => void }>({ open: () => {} });
export const usePokemonQuickView = () => useContext(Ctx);

export function PokemonQuickViewProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Opened | null>(null);
  const last = useRef<Opened | null>(null);
  if (state) last.current = state;
  const shown = state ?? last.current;

  const open = useCallback((tile: PkTile, currency: string) => {
    setState({ tile, currency });
    // The product page's own link in the address bar while it is open (owner, 2026-11-03), so it can be copied or shared; Back closes it.
    openQuickViewUrl(`/pokemon/sealed/${tile.slug}`, { tile, currency });
    trackEvent("pokemon_quickview_open", { product: tile.slug, kind: tile.kind });
  }, []);
  // Closing steps back to the page's own URL (lib/quick-view-url.ts); the full-page link only hides it, landing on the URL shown.
  const close = useCallback(() => {
    setState(null);
    closeQuickViewUrl();
  }, []);
  const hide = useCallback(() => setState(null), []);
  useEffect(() => onQuickViewHistory<Opened>((e) => setState(e?.tile ? e : null)), []);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <Dialog open={!!state} onClose={close} size="4xl" z="overlay" labelledBy="pokemon-quickview-title">
        {shown && <QuickViewPanel key={shown.tile.slug} tile={shown.tile} currency={shown.currency} onClose={close} onLeave={hide} />}
      </Dialog>
    </Ctx.Provider>
  );
}

const cache = new Map<string, Loaded>();

function QuickViewPanel({ tile, currency, onClose, onLeave }: { tile: PkTile; currency: string; onClose: () => void; onLeave: () => void }) {
  const { country } = useCountry();
  const [loaded, setLoaded] = useState<Loaded | null>(() => cache.get(tile.slug) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (loaded) return;
    let alive = true;
    fetch(`/api/pokemon/product/${encodeURIComponent(tile.slug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { boards: Boards; dex?: Loaded["dex"]; quick?: PkQuickExtras }) => {
        const next = { boards: d.boards, dex: d.dex ?? {}, quick: d.quick ?? null };
        cache.set(tile.slug, next);
        if (alive) setLoaded(next);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [loaded, tile.slug]);

  const board = loaded?.boards[country];
  // The tile's own DexCompare figures (the grid attaches them) answer at once;
  // the fetched board carries the same, plus the set link for an unjoined product.
  // A store figure only: in the US, DexCompare's cheapest can be TCGplayer's.
  const stores = tile.dex && dexOpen(tile.dex) && tile.dex.inStock > 0 && !tile.dex.marketplace ? tile.dex : null;
  const kind = kindInfo(tile.kind);
  const released = formatDay(tile.releasedOn);
  // Built here so the eBay button works before (and without) the fetch. The
  // fetched board carries the same search, built on the server.
  const ebayHref = ebaySearchUrl(country, pokemonEbayQuery(tile.name), "pkmn-quickview");

  const waiting = !loaded && !failed;
  const quick = loaded?.quick ?? null;
  const ebayTiles = (quick?.ebay[country] ?? []).map((t) => ({ ...t, key: t.slug, title: t.name }));
  const tcgTiles = (quick?.tcg ?? []).map((t) => ({ ...t, key: t.slug, sealed: true }));

  return (
    <QuickLayout
      onClose={onClose}
      head={
        <QuickHead
          photo={
            <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-lg border border-ink-800 bg-white p-2">
              {tile.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={tile.imageUrl} alt={pokemonImageAlt(tile.name)} className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="px-1 text-center text-xs font-bold text-slate-600">{kind.label}</span>
              )}
            </div>
          }
        >
          <h2 id="pokemon-quickview-title" className="break-words text-base font-extrabold leading-tight text-white lg:text-lg">
            {tile.name}
          </h2>
          {released && <p className={`mt-1 text-xs ${tile.presale ? "text-sky-300" : "text-slate-400"}`}>TCGplayer lists {released}</p>}
          {tile.lowCents != null ? (
            <>
              <QuickCheapest price={formatMoney(tile.lowCents, currency)} store={sourceWord(tile.lowSource)} />
              {/* Here, not in PokemonBoardView: the board is shared with the
                  product page, whose hero renders its own per-pack line. */}
              {tile.perPackCents != null && tile.packCount != null && (
                <p className="num text-xs text-slate-300">
                  {formatPerPack(tile.perPackCents, currency)} · {tile.packCount} {tile.packCount === 1 ? "booster pack" : "booster packs"}
                </p>
              )}
            </>
          ) : stores ? (
            <QuickCheapest price={formatMoney(stores.cents as number, currency)} store={`of ${storesWord(stores.inStock)} · DexCompare`} />
          ) : (
            <p className="mt-1.5 text-sm font-semibold text-slate-400">No tracked listing in your market</p>
          )}
          <Link href={`/pokemon/sealed/${tile.slug}`} onClick={onLeave} data-quickview-fullpage className="btn-primary mt-2 min-h-11 w-full text-center text-xs">
            <span className="sm:hidden">See full page →</span>
            <span className="hidden sm:inline">See full page: price history and details →</span>
          </Link>
        </QuickHead>
      }
      ebay={
        waiting || ebayTiles.length > 0 ? (
          <>
            <QuickEbayListings tiles={ebayTiles} loading={waiting} searchHref={ebayHref} country={country} pageType="pokemon_quickview" kind="sealed" />
            <AffiliateDisclosure partner="ebay" tight />
          </>
        ) : null
      }
      tcg={quick || waiting ? <QuickTcgListings tiles={tcgTiles} loading={waiting} seeAllHref={quick?.seeAllHref ?? "#"} country={country} pageType="pokemon_quickview" /> : null}
      history={
        waiting || quick ? (
          <QuickHistory points={quick ? quick.history.map((h) => ({ t: Date.parse(h.day), v: h.cents })) : null} where="TCGplayer market price, US$" currency="USD" older={null} />
        ) : null
      }
      rows={
        <>
          {board ? (
            <PokemonBoardView
              // The board's own tagged Amazon search, as on the full page (owner, 2026-11-06: a visitor-opened view of this one
              // product is the Associates policy's "pop-up windows in conjunction with your Site promoting Products closely
              // associated with the materials on your Site").
              board={board}
              preorder={tile.presale}
              pageType="pokemon_quickview"
              surface="modal"
              dex={loaded?.dex[board.market] ?? null}
              dexSurface="quickview"
              product={tile.slug}
            />
          ) : (
            <div className="space-y-3">
              <p className="px-1 text-sm text-slate-400" aria-live="polite">
                {failed ? "Couldn't load the price comparison just now." : "Loading the price comparison…"}
              </p>
              <OutboundLink
                href={ebayHref}
                retailer="pkmn_ebay_search"
                country={country}
                kind="sealed"
                pageType="pokemon_quickview"
                surface="ebay_search"
                className="btn-ebay w-full justify-center text-sm"
              >
                Search eBay for this →
              </OutboundLink>
              <AffiliateDisclosure partner="ebay" tight />
            </div>
          )}
        </>
      }
    />
  );
}
