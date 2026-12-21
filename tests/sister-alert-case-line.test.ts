import test from "node:test";
import assert from "node:assert/strict";
import { parseFeed } from "../src/lib/sister-alerts/feed";
import { buildAlertEmail } from "../src/lib/sister-alerts/email";

// Boxes and cases W9 (owner, 2026-12-18): a fired box alert names its case, from the same feed, with the case's own store price.
test("feed items may point at their case; a bad pointer is dropped, never guessed", () => {
  const f = parseFeed(
    {
      v: 1,
      site: "mtg",
      generatedAt: "2026-12-18T07:00:00Z",
      items: {
        "1": { n: "Foundations Play Booster Box", u: "/{r}/p/box", p: { US: 13999 }, c: "2" },
        "2": { n: "Foundations Play Booster Box Case", u: "/{r}/p/case", p: { US: 79999 } },
        "3": { n: "Self", u: "/x", p: { US: 1 }, c: "3" },
        "4": { n: "Bad", u: "/y", p: { US: 1 }, c: "<b>" },
      },
      deals: [],
    },
    { key: "mtg" },
  );
  assert.equal(f.items["1"].c, "2");
  assert.equal(f.items["3"].c, undefined);
  assert.equal(f.items["4"].c, undefined);
});

test("the alert email carries one case line, tagged email-case, only when the case has a price", () => {
  const base = { id: "a", site: "mtg", name: "Foundations Play Booster Box", path: "/{r}/p/box", region: "US" as const, priceCents: 12999, targetCents: 13000 };
  const m = buildAlertEmail("mtg", [{ ...base, kase: { name: "Foundations Play Booster Box Case", path: "/{r}/p/case", priceCents: 79999 } }], "t", null);
  assert.match(m.html, /Buying more than one\?/);
  assert.match(m.html, /utm_campaign=email-case/);
  assert.match(m.text, /Foundations Play Booster Box Case is US\$799\.99/);
  const none = buildAlertEmail("mtg", [base], "t", null);
  assert.doesNotMatch(none.html, /Buying more than one/);
});
