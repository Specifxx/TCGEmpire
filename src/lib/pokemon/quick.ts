// What the Pokémon quick view adds round its board (owner, 2026-12-28): the set's other products on TCGplayer (US$) and on each
// market's eBay, from the offers the daily import already stored, and the product's own price history. Server side (the links are
// tagged here). Nothing here enters a comparison or a headline.
import { affiliateUrl } from "../affiliate";
import { offerStock } from "../sealed-offers";
import type { Country } from "../country";
import { kindOrder } from "./kinds";
import type { StoredOffer, StoredProduct } from "./store";
import type { PkProductDetail, PkQuickExtras, PkQuickTile } from "./types";

const TCG = 5;
const EBAY = 7;

export function quickExtras(
  detail: Pick<PkProductDetail, "id" | "slug" | "name" | "imageUrl" | "history" | "set">,
  store: { products: readonly StoredProduct[]; offers: readonly StoredOffer[] },
  markets: readonly Country[],
  now: number = Date.now(),
  /** Our own click name for the TCGplayer links: the quick view's, or the item page's. */
  tcgSub = "pkmn_tcg_quickview",
): PkQuickExtras {
  const me = store.products.find((p) => p.id === detail.id);
  const shelf = store.products
    .filter((p) => p.active && p.imageUrl && (p.id === detail.id || (me?.setId != null && p.setId === me.setId)))
    .sort((a, b) => Number(b.id === detail.id) - Number(a.id === detail.id) || kindOrder(a.kind) - kindOrder(b.kind) || a.name.localeCompare(b.name));
  const ids = new Set(shelf.map((p) => p.id));
  const open = store.offers.filter(
    (o) => ids.has(o.productId) && o.priceCents > 0 && !!o.url && offerStock({ priceCents: o.priceCents, inStock: o.inStock, lastSeen: new Date(o.checkedAt).toISOString() }, now) === "open",
  );
  const page = `/pokemon/sealed/${detail.slug}`;
  const tiles = (market: string, source: "tcgplayer" | "ebay", sub: string, limit: number): PkQuickTile[] => {
    const out: PkQuickTile[] = [];
    for (const p of shelf) {
      const o = open.find((x) => x.productId === p.id && x.market === market && x.source === source);
      if (!o) continue;
      out.push({ slug: p.slug, name: p.name, imageUrl: p.imageUrl, priceCents: o.priceCents, currency: o.currency, shippingCents: o.shippingCents, href: affiliateUrl(o.url, sub, page) });
      if (out.length >= limit) break;
    }
    return out;
  };
  const ebay: PkQuickExtras["ebay"] = {};
  for (const m of markets) ebay[m] = tiles(m, "ebay", "pkmn_ebay", EBAY + 1);
  return {
    tcg: tiles("US", "tcgplayer", tcgSub, TCG + 1),
    ebay,
    history: detail.history.slice(-90),
    seeAllHref: affiliateUrl(`https://www.tcgplayer.com/search/pokemon/product?q=${encodeURIComponent(detail.set?.name ?? detail.name)}&ProductTypeName=Sealed+Products`, tcgSub, page),
  };
}
