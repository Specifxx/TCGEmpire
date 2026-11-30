import test from "node:test";
import assert from "node:assert/strict";
import { looksLikeBot, noAlpn, suspectClick } from "../src/lib/bot-click";

// DECISIONS.md, 2026-12-01 "A script with no ALPN": the 26 Nov TCGplayer click flood.
const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36";
const click = { "user-agent": chrome, "accept-language": "en-US", "sec-fetch-mode": "navigate", "sec-fetch-site": "same-origin" };
const SCRIPT_JA4 = "t13d131100_f57a46bbacb6_f50d94e863eb"; // the flood's fingerprint: no ALPN
const CHROME_JA4 = "t13d1516h2_8daaf6152771_02713d6af862"; // a browser: ALPN h2

test("a no-ALPN client that did not click on our page is a bot", () => {
  assert.ok(noAlpn(new Headers({ "x-vercel-ja4-digest": SCRIPT_JA4 })));
  assert.ok(looksLikeBot(new Headers({ "user-agent": chrome, "x-vercel-ja4-digest": SCRIPT_JA4 })));
  assert.ok(looksLikeBot(new Headers({ ...click, "sec-fetch-site": "none", "x-vercel-ja4-digest": SCRIPT_JA4 })));
});

test("owner, 2026-11-22: a person is never untagged by the JA4 rule", () => {
  // A browser always offers ALPN, whatever headers it leaves out.
  for (const h of [{ "user-agent": chrome }, { ...click, "sec-fetch-site": "cross-site" }, click])
    assert.equal(looksLikeBot(new Headers({ ...h, "x-vercel-ja4-digest": CHROME_JA4 })), false);
  // Even with no ALPN, a request that carries every sign of a click on our page keeps its tag.
  assert.equal(looksLikeBot(new Headers({ ...click, "x-vercel-ja4-digest": SCRIPT_JA4 })), false);
  // No digest (dev, tests, another host): the rule does nothing.
  assert.equal(looksLikeBot(new Headers({ "user-agent": chrome })), false);
  assert.equal(noAlpn(new Headers({ "x-vercel-ja4-digest": "" })), false);
  assert.equal(noAlpn(new Headers({ "x-vercel-ja4-digest": "t13d1517h2_8daaf6152771_cb7bf5808d99" })), false);
});

test("our own crawlers are bots", () => {
  assert.ok(looksLikeBot(new Headers({ ...click, "user-agent": "Mozilla/5.0 (compatible; CompareEmpireAffiliateAudit/1.0; +https://compareempire.com)" })));
  assert.ok(looksLikeBot(new Headers({ ...click, "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36 CompareEmpireQABot/1.0 (+site QA; headless)" })));
  assert.ok(suspectClick(new Headers({ "user-agent": chrome, "x-vercel-ja4-digest": SCRIPT_JA4 })));
});
