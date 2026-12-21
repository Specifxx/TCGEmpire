import test from "node:test";
import assert from "node:assert/strict";
import { parseGoogleShoppingFeed, readGoogleShoppingFeed } from "../src/lib/google-shopping-feed";
import { feedConditionLabel, feedItemsToProducts, FEED_USER_AGENT } from "../src/lib/googlefeed-store";
import { buildCardIndex, resolveCardId } from "../src/lib/price-import";
import { RETAILERS } from "../src/lib/retailers";
import { offerCurrencyOk } from "../src/lib/offer-currency";

// Card Critter's Google Merchant feed as read on 2026-12-18 (three real items), plus items it must refuse.
const item = (id: string, title: string, price: string, extra = "", type = "Singles &gt; Riftbound &gt; Radiance") => `
<item>
  <g:id>${id}</g:id>
  <title>${title}</title>
  <link>https://cardcritter.com.au/riftbound/cards/x?copy=${id.slice(1)}</link>
  <g:image_link>https://cardcritter.com.au/api/media/file/scan-${id}-front.jpg</g:image_link>
  <g:price>${price}</g:price>
  <g:availability>${extra || "in_stock"}</g:availability>
  <g:condition>new</g:condition>
  <g:brand>Riftbound</g:brand>
  <g:identifier_exists>no</g:identifier_exists>
  <g:product_type>${type}</g:product_type>
  <g:shipping><g:country>AU</g:country><g:price>2.50 AUD</g:price></g:shipping>
</item>`;
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Card Critter</title>
${item("v85", "Skystrike Squadron – Radiance 075/167 – Riftbound TCG card (Near Mint)", "0.12 AUD")}
${item("v86", "Party Crasher – Radiance 122/167 – Riftbound TCG card (Near Mint)", "0.10 AUD")}
${item("v114", "For Demacia! – Radiance 117/167 – Riftbound TCG card (Near Mint)", "0.19 AUD", "out_of_stock")}
${item("v900", "Radiance Booster Box – Riftbound TCG", "199.00 AUD", "", "Sealed &gt; Riftbound")}
${item("v901", "Charizard ex – 199/165 (Near Mint)", "80.00 AUD", "", "Singles &gt; Pokemon")}
</channel></rss>`;

const CARDS = [
  { id: "rad075", name: "Skystrike Squadron", setCode: "RAD", collectorNumber: "075/167", variant: null, isPromo: false, rarity: "Common" },
  { id: "rad122", name: "Party Crasher", setCode: "RAD", collectorNumber: "122/167", variant: null, isPromo: false, rarity: "Common" },
  { id: "rad117", name: "For Demacia!", setCode: "RAD", collectorNumber: "117/167", variant: null, isPromo: false, rarity: "Common" },
  { id: "ogn075", name: "Something Else", setCode: "OGN", collectorNumber: "075/298", variant: null, isPromo: false, rarity: "Common" },
] as never;

test("Card Critter is an AU googlefeed store, singles only, priced in AUD", () => {
  const s = RETAILERS.cardcritter;
  assert.ok(s);
  assert.equal(s.platform, "googlefeed");
  assert.equal(s.country ?? "AU", "AU");
  assert.equal(s.feed, "https://cardcritter.com.au/feeds/google-merchant.xml");
  assert.equal(s.feedProductType, "Singles");
  assert.equal(offerCurrencyOk("cardcritter", "AU"), true);
});

test("the feed's Riftbound singles become products the title matcher resolves; sealed and other games are left out", () => {
  const { items } = parseGoogleShoppingFeed(FEED, "https://cardcritter.com.au");
  assert.equal(items.length, 5);
  const ps = feedItemsToProducts(items, "Singles");
  assert.deepEqual(ps.map((p) => p.handle), ["v85", "v86", "v114"]);
  assert.deepEqual(ps[0], {
    title: "Skystrike Squadron – Radiance 075/167 – Riftbound TCG card (Near Mint)",
    handle: "v85",
    url: "https://cardcritter.com.au/riftbound/cards/x?copy=85",
    variants: [{ title: "Near Mint", price: "0.12", available: true }],
  });
  assert.equal(ps[2].variants[0].available, false);
  const idx = buildCardIndex(CARDS);
  assert.deepEqual(ps.map((p) => resolveCardId(p, idx)), ["rad075", "rad122", "rad117"]);
});

test("without a product_type filter, a title must still name Riftbound", () => {
  const { items } = parseGoogleShoppingFeed(FEED, "https://cardcritter.com.au");
  assert.deepEqual(feedItemsToProducts(items).map((p) => p.handle), ["v85", "v86", "v114", "v900"]);
});

test("condition label comes from the title's closing bracket", () => {
  assert.equal(feedConditionLabel("X – Radiance 001/167 – Riftbound TCG card (Lightly Played)"), "Lightly Played");
  assert.equal(feedConditionLabel("X 001/167"), "Default Title");
});

test("the read is honest: robots first, our own bot named, a 403 stops it", async () => {
  const seen: string[] = [];
  const fetchImpl = (async (url: string, init: any) => {
    seen.push(`${url} ${init.headers["User-Agent"]}`);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    return new Response(FEED, { status: 200 });
  }) as typeof fetch;
  const ok = await readGoogleShoppingFeed("https://cardcritter.com.au/feeds/google-merchant.xml", "https://cardcritter.com.au", "AUD", { userAgent: FEED_USER_AGENT, fetchImpl });
  assert.equal(ok.ok, true);
  assert.equal(seen.length, 2);
  assert.ok(seen.every((s) => s.includes("RiftCompareBot/1.0")));
  const blocked = await readGoogleShoppingFeed("https://cardcritter.com.au/feeds/google-merchant.xml", "https://cardcritter.com.au", "AUD", {
    userAgent: FEED_USER_AGENT,
    fetchImpl: (async () => new Response("", { status: 403 })) as typeof fetch,
  });
  assert.equal(blocked.ok, false);
  const wrongCurrency = await readGoogleShoppingFeed("https://cardcritter.com.au/feeds/google-merchant.xml", "https://cardcritter.com.au", "USD", { userAgent: FEED_USER_AGENT, fetchImpl });
  assert.equal(wrongCurrency.ok, false);
});
