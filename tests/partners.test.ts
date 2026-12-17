import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  normalisePartnerCode, partnerMarker, suggestCode, partnerLink, siteForOrigin, looksLikeBot,
  qualityFor, capFor, monthLines, balanceFor, rowCents, MIN_PAYOUT_CENTS, NEW_PARTNER_MONTHLY_CAP_CENTS,
  PARTNER_MONTHLY_CAP_CENTS, SHOPPER_RATE_CENTS, isReservedCode, visitorNet,
} from "../src/lib/partners/rules";
import { partnerCodeFrom, partnerMarkOf, isShopHref, markHref } from "../src/lib/partner-ref";
import { PUBLIC_MODELS } from "../src/lib/public-data/models";

test("partner codes: lower case, 3-20, letter first, no double or trailing hyphen", () => {
  assert.equal(normalisePartnerCode(" NerdSnack "), "nerdsnack");
  assert.equal(normalisePartnerCode("ab"), null);
  assert.equal(normalisePartnerCode("1abc"), null);
  assert.equal(normalisePartnerCode("a--b"), null);
  assert.equal(normalisePartnerCode("abc-"), null);
  assert.equal(normalisePartnerCode(42), null);
  assert.equal(suggestCode("Nerd Snack!"), "nerdsnack");
  assert.equal(suggestCode("4 Pillars"), "p4pillars");
  assert.ok(isReservedCode("admin"));
});

test("the client and server read codes and markers the same way", () => {
  for (const raw of ["nerdsnack", "a--b", "abc-", "Card-Gamer", "x1", "rift-mana"]) {
    assert.equal(partnerCodeFrom(`?via=${encodeURIComponent(raw)}`), normalisePartnerCode(raw), raw);
  }
  assert.equal(partnerMarker("rift-mana"), "ptriftma");
  assert.equal(partnerMarkOf("rift-mana"), partnerMarker("rift-mana"));
});

test("partner links only for our five sites", () => {
  assert.equal(partnerLink("https://riftcompare.com/sealed?x=1", "nerdsnack"), "https://riftcompare.com/sealed?x=1&via=nerdsnack");
  assert.equal(partnerLink("https://dexcompare.io/us", "nerdsnack"), "https://dexcompare.io/us?via=nerdsnack");
  assert.equal(partnerLink("https://evil.example/", "nerdsnack"), null);
  assert.equal(siteForOrigin("https://tcgprices.app", true)?.key, "tcgprices");
  assert.equal(siteForOrigin("http://localhost:3000", true), null);
});

test("bots are not counted", () => {
  assert.ok(looksLikeBot("Googlebot/2.1"));
  assert.ok(looksLikeBot(null));
  assert.ok(!looksLikeBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148"));
});

test("shop links: other shops and our /go redirects, never social or our own sites", () => {
  const here = "https://riftcompare.com/card/x";
  assert.ok(isShopHref("https://www.ebay.com/sch/i.html?customid=rift", here));
  assert.ok(isShopHref("/go/tcgplayer?u=1", here));
  assert.ok(!isShopHref("https://www.reddit.com/r/riftboundtcg", here));
  assert.ok(!isShopHref("https://dexcompare.io/us", here));
  assert.ok(!isShopHref("/sealed", here));
  assert.ok(!isShopHref("mailto:a@b.c", here));
});

test("markHref adds the marker once to each sub-id", () => {
  const out = markHref("https://ebay.us/x?campid=5339155912&customid=rift-card", "ptnerdsn");
  assert.equal(out, "https://ebay.us/x?campid=5339155912&customid=rift-card-ptnerdsn");
  assert.equal(markHref(out!, "ptnerdsn"), null);
  assert.equal(markHref("https://shop.example/p", "ptnerdsn"), null);
});

test("quality holds a month that looks like a bot or a click farm", () => {
  assert.ok(qualityFor(50, 49).ok); // too small to judge
  assert.ok(qualityFor(400, 80).ok);
  assert.ok(!qualityFor(200, 190).ok);
  assert.ok(!qualityFor(2_000, 5).ok);
});

test("caps: new partners A$100 a month for 60 days, then A$500", () => {
  assert.equal(capFor("2026-12", "2026-12-17"), NEW_PARTNER_MONTHLY_CAP_CENTS);
  assert.equal(capFor("2027-02", "2026-12-17"), NEW_PARTNER_MONTHLY_CAP_CENTS);
  assert.equal(capFor("2027-03", "2026-12-17"), PARTNER_MONTHLY_CAP_CENTS);
});

test("earnings: per shopper by site, held 30 days, capped, and paid on request above the minimum", () => {
  assert.equal(rowCents({ site: "rift", shoppers: 10 }), 10 * SHOPPER_RATE_CENTS.rift);
  assert.equal(rowCents({ site: "nope", shoppers: 10 }), 0);
  const rows = [
    { day: "2026-12-01", site: "rift", visits: 1000, fromSite: 900, shoppers: 200 }, // 1600c, cleared by 2027-01-31
    { day: "2026-12-20", site: "dex", visits: 500, fromSite: 400, shoppers: 100 }, //  700c
  ];
  const early = monthLines(rows, "2026-11-01", "2026-12-25");
  assert.equal(early[0].grossCents, 2300);
  assert.equal(early[0].clearedCents, 0);
  const later = monthLines(rows, "2026-11-01", "2027-02-01");
  assert.equal(later[0].earnedCents, 2300);
  assert.equal(later[0].clearedCents, 2300);
  const b = balanceFor(later, []);
  assert.equal(b.availableCents, 2300);
  assert.equal(b.canRequest, 2300 >= MIN_PAYOUT_CENTS);
  const b2 = balanceFor(later, [{ amountCents: 300, status: "paid" }]);
  assert.equal(b2.availableCents, 2000);
  const big = monthLines([{ day: "2026-12-01", site: "rift", visits: 20_000, fromSite: 0, shoppers: 5_000 }], "2026-12-01", "2027-02-01");
  assert.equal(big[0].earnedCents, NEW_PARTNER_MONTHLY_CAP_CENTS);
  assert.ok(!balanceFor(big, [{ amountCents: 5_000, status: "requested" }]).canRequest);
  assert.ok(!balanceFor(big, [], false).canRequest);
});

test("partner tables are private: never in the public export", () => {
  for (const m of ["partner", "partnerDailyStat", "partnerSeen", "partnerPayout"]) {
    assert.ok(!(PUBLIC_MODELS as readonly string[]).some((x) => x.toLowerCase() === m.toLowerCase()), m);
  }
});

test("the partner signup notifies the owner and the event route always answers 204", () => {
  const signup = readFileSync("src/app/api/partners/signup/route.ts", "utf8");
  assert.match(signup, /notifyOwnerBounded/);
  const event = readFileSync("src/app/api/partners/event/route.ts", "utf8");
  assert.match(event, /status: 204/);
});

test("ops check: ok with counts, warns on a payout request older than 10 days", async () => {
  const { partnerProgramme } = await import("../src/lib/ops/checks");
  const now = new Date("2026-12-30T00:00:00Z");
  const mk = (openPayouts: { code: string; amountCents: number; requestedAt: Date }[]) =>
    ({ now, db: { partners: async () => ({ active: 3, visits7d: 120, shoppers7d: 30, openPayouts }) } }) as never;
  const ok = await partnerProgramme(mk([{ code: "nerdsnack", amountCents: 3000, requestedAt: new Date("2026-12-25T00:00:00Z") }]));
  assert.equal(ok.severity, "ok");
  const warn = await partnerProgramme(mk([{ code: "nerdsnack", amountCents: 3000, requestedAt: new Date("2026-12-10T00:00:00Z") }]));
  assert.equal(warn.severity, "warn");
  assert.match(warn.summary, /nerdsnack A\$30\.00/);
});

test("one IPv6 home is one visitor: the address is cut to its /64, IPv4 kept whole (Fable audit, 17 Dec)", () => {
  assert.equal(visitorNet("203.0.113.7"), "203.0.113.7");
  assert.equal(visitorNet("2001:db8:12:34:aaaa:bbbb:cccc:dddd"), visitorNet("2001:0db8:0012:0034::1"));
  assert.notEqual(visitorNet("2001:db8:12:34::1"), visitorNet("2001:db8:12:35::1"));
  assert.equal(visitorNet("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(visitorNet("::ffff:203.0.113.7"), "203.0.113.7");
});

test("the dashboard token leaves the address before analytics reads it, and one open payout request stands", () => {
  const page = readFileSync("src/app/partners/dashboard/page.tsx", "utf8");
  assert.match(page, /history\.replaceState\(null,"","\/partners\/dashboard"\)/);
  assert.match(page, /Path=\/partners; Max-Age=31536000; SameSite=Lax; Secure/);
  assert.match(readFileSync("src/components/GAPageViewTracker.tsx", "utf8"), /pathname\.startsWith\("\/partners\/"\)\) params\.delete\("t"\)/);
  assert.match(readFileSync("src/lib/partners/server.ts", "utf8"), /only the oldest open request stands/);
});
