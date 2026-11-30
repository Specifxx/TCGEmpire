import test from "node:test";
import assert from "node:assert/strict";
import { affiliateUrl, affiliateUrlDirect, isPaidLink, OUT_LINK_PATH, unwrapOutLink } from "../src/lib/affiliate";
import { classifyLink } from "../src/lib/affiliate-gaps";
import { GET, HEAD } from "../src/app/out/link/route";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const human = { "user-agent": CHROME, "accept-language": "en-US", "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin" };
const EBAY = "https://www.ebay.com/itm/123456789012";
const AMAZON = "https://www.amazon.com/dp/B0TEST1234";
const call = (href: string, h: Record<string, string> = human, method = "GET") => (method === "HEAD" ? HEAD : GET)(new Request(href, { headers: h, method }));

test("owner, 2026-11-30: an eBay or Amazon link in a page is our /out/link, never a raw affiliate URL", () => {
  for (const plain of [EBAY, AMAZON]) {
    const href = affiliateUrl(plain, "ebay_us", "https://riftcompare.com/card/x");
    const u = new URL(href);
    assert.equal(u.pathname, OUT_LINK_PATH, plain);
    assert.doesNotMatch(href, /campid|mkevt|tag=riftcompare|ascsubtag/i);
    assert.equal(unwrapOutLink(href), plain);
    assert.equal(isPaidLink(href), true);
  }
});

test("an email keeps the direct tagged link; a TCGplayer link is still /out/tcgplayer; a plain store link is untouched", () => {
  assert.match(affiliateUrl(EBAY, "ebay_us", "https://riftcompare.com/email-alert"), /campid=/);
  assert.match(affiliateUrl("https://www.tcgplayer.com/product/1", "tcgplayer", "https://riftcompare.com/card/x"), /\/out\/tcgplayer\?/);
  assert.doesNotMatch(affiliateUrl("https://some-shop.example/products/x", "shop", "https://riftcompare.com/card/x"), /\/out\/link/);
});

test("the wrapped link classifies exactly as the URL the route sends a person to", () => {
  assert.equal(classifyLink(affiliateUrl(EBAY, "ebay_us", "https://riftcompare.com/card/x")), "ebay");
  assert.equal(classifyLink(affiliateUrl(AMAZON, "amazon_us", "https://riftcompare.com/card/x")), "amazon");
});

test("/out/link: a person gets the same tagged URL the page used to carry", () => {
  const href = affiliateUrl(EBAY, "ebay_us", "https://riftcompare.com/card/x");
  const r = call(href);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), affiliateUrlDirect(EBAY, "ebay_us", "https://riftcompare.com/card/x"));
  assert.match(r.headers.get("x-robots-tag")!, /noindex, nofollow/);
  assert.match(r.headers.get("cache-control")!, /no-store/);
});

test("/out/link: HEAD, crawlers and a missing User-Agent or Accept-Language go to the plain page, never a 403", () => {
  const href = affiliateUrl(AMAZON, "amazon_us", "https://riftcompare.com/card/x");
  for (const [h, m] of [
    [human, "HEAD"],
    [{ ...human, "user-agent": "Googlebot/2.1" }, "GET"],
    [{ ...human, "user-agent": "" }, "GET"],
    [{ "user-agent": CHROME }, "GET"],
  ] as const) {
    const r = call(href, { ...h }, m);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), AMAZON);
  }
});

test("/out/link: not an open redirect", () => {
  for (const u of ["https://evil.example/", "http://www.ebay.com/itm/1", "https://some-shop.example/products/x", ""]) {
    assert.equal(call(`https://riftcompare.com/out/link?u=${encodeURIComponent(u)}&s=x&l=card`).headers.get("location"), "/", u);
  }
});
