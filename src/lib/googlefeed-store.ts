// A store whose singles reach us only through its Google Merchant (Google Shopping) feed: RetailerInfo
// platform "googlefeed" (2026-12-18, first Card Critter, AU). Its storefront has no public product JSON, and the
// shop sent us the feed it already publishes for Google. lib/google-shopping-feed.ts reads the file honestly (robots
// of the feed host, one request, a 401/403/429 stops the run, currency checked, new items only, links on the shop's
// own host); this file only turns its items into the singles importer's product shape. The title matcher
// (resolveCardId) still decides every printing exactly as for a Shopify title, and may refuse it.
//
// Strict on purpose: an item counts only when its title names Riftbound, and, when the store sets
// `feedProductType`, only when the shop's own product_type starts with it ("Singles"): a feed is the whole shop.
import type { RetailerInfo } from "./retailers";
import type { ShopifyProduct } from "./price-import";
import { readGoogleShoppingFeed } from "./google-shopping-feed";
import { currencyOf } from "./country";
import { CONTACT_EMAIL } from "./site";

export const FEED_USER_AGENT = `RiftCompareBot/1.0 (+https://riftcompare.com; ${CONTACT_EMAIL})`;

type FeedItem = Awaited<ReturnType<typeof readGoogleShoppingFeed>>["items"][number];

/** "Party Crasher – Radiance 122/167 – Riftbound TCG card (Near Mint)" → "Near Mint" (the variant label conditionRank reads). */
export function feedConditionLabel(title: string): string {
  const m = /\(([^()]{2,40})\)\s*$/.exec(title);
  return m ? m[1].trim() : "Default Title";
}

export function feedItemsToProducts(items: FeedItem[], productType?: string): ShopifyProduct[] {
  const want = productType?.trim().toLowerCase();
  const out: ShopifyProduct[] = [];
  for (const it of items) {
    if (!/\briftbound\b/i.test(it.title)) continue;
    if (want && !(it.productType ?? "").trim().toLowerCase().startsWith(want)) continue;
    out.push({
      title: it.title,
      handle: it.id,
      url: it.link,
      variants: [{ title: feedConditionLabel(it.title), price: (it.priceCents / 100).toFixed(2), available: it.availability === "in_stock" }],
    });
  }
  return out;
}

/** [] when the feed cannot be read: the importer keeps the store's rows (and expires them after its max age). */
export async function fetchGoogleFeedStoreProducts(store: RetailerInfo): Promise<ShopifyProduct[]> {
  if (!store.feed) {
    console.warn(`  ⚠ ${store.name}: platform googlefeed without a feed URL — nothing read.`);
    return [];
  }
  const currency = store.currency ?? currencyOf(store.country ?? "AU");
  const read = await readGoogleShoppingFeed(store.feed, store.base, currency, { userAgent: FEED_USER_AGENT });
  if (!read.ok) {
    console.warn(`  ⚠ ${store.name}: Google feed not read (${read.error}) — keeping this store's existing rows for this run.`);
    return [];
  }
  const products = feedItemsToProducts(read.items, store.feedProductType);
  console.log(`  ${store.name}: Google feed ${read.items.length} items, ${products.length} Riftbound singles (skipped: ${JSON.stringify(read.skipped)}).`);
  return products;
}
