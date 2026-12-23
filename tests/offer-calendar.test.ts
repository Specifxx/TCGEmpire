import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BF_MODE, bfModeOn } from "../src/lib/bf-mode";
import { TCG_OFFER_COPY, TCGPLAYER_STANDING, activeEvent, offerCalendarOn, offerBarDue, offerBarPaid, offerPhase } from "../src/lib/offer-calendar";

test("the offer calendar takes over the moment TCGplayer's sale ends, with no gap and no overlap", () => {
  const end = BF_MODE.end;
  assert.equal(bfModeOn(end - 1), true);
  assert.equal(offerCalendarOn(end - 1), false);
  assert.equal(bfModeOn(end), false);
  assert.equal(offerCalendarOn(end), true);
  assert.equal(offerPhase(end), "christmas");
});

test("the season follows New York's calendar every year", () => {
  assert.equal(offerPhase(Date.parse("2026-12-05T12:00:00Z")), "christmas");
  assert.equal(offerPhase(Date.parse("2026-12-14T12:00:00Z")), "greenMonday");
  assert.equal(offerPhase(Date.parse("2026-12-15T12:00:00Z")), "lastOrders");
  assert.equal(offerPhase(Date.parse("2026-12-24T04:59:00Z")), "lastOrders");
  assert.equal(offerPhase(Date.parse("2026-12-24T05:00:00Z")), "boxingDay", "Boxing Day sales from Christmas Eve (owner, 2026-12-23)");
  assert.equal(offerPhase(Date.parse("2026-12-27T04:59:00Z")), "boxingDay");
  assert.equal(offerPhase(Date.parse("2026-12-27T05:00:00Z")), "afterChristmas");
  assert.equal(offerPhase(Date.parse("2027-01-03T12:00:00Z")), "newYear");
  assert.equal(offerPhase(Date.parse("2027-01-08T06:00:00Z")), "everyday");
  assert.equal(offerPhase(Date.parse("2027-06-01T12:00:00Z")), "everyday");
  assert.equal(offerPhase(Date.parse("2027-12-02T12:00:00Z")), "christmas");
});

test("an event runs only inside its own dates", () => {
  const ev = [{ from: "2026-12-13T00:00:00Z", to: "2027-01-22T00:00:00Z", label: "x", title: "x", href: "/x" }];
  assert.equal(activeEvent(ev, Date.parse("2026-12-12T23:59:59Z")), null);
  assert.equal(activeEvent(ev, Date.parse("2026-12-13T00:00:00Z"))?.href, "/x");
  assert.equal(activeEvent(ev, Date.parse("2027-01-22T00:00:00Z")), null);
  assert.equal(activeEvent(undefined, Date.now()), null);
});

test("the copy claims only TCGplayer's standing offer: no invented discount, code, credit or countdown", () => {
  const all = [TCGPLAYER_STANDING.short, TCGPLAYER_STANDING.long, ...Object.values(TCG_OFFER_COPY).flatMap((c) => [c.head, c.line])].join(" ");
  assert.doesNotMatch(all, /\d+\s*%|store credit|promo code|coupon|ends (soon|in)|hurry|only \d/i);
  assert.match(TCGPLAYER_STANDING.short, /US/);
});

test("the card and the bar keep their UX rules after the sale", () => {
  const popup = readFileSync("src/components/TcgSalePopup.tsx", "utf8");
  assert.match(popup, /SHOWN_KEY\) === "1"\) return false/, "once a visit");
  assert.match(popup, /typingTarget\(document\.activeElement\)/, "never while typing");
  assert.match(popup, /OFFER_CLOSE_DAYS/);
  assert.doesNotMatch(popup, /window\.open\(/);
  const bar = readFileSync("src/components/BfModeBar.tsx", "utf8");
  assert.match(bar, /offerCalendarOn\(now\)/);
  assert.doesNotMatch(bar, /position:\s*["']?fixed|className="[^"]*\bfixed\b|window\.open|<dialog/);
});

test("the named shopping days land on their own dates every year, and none is guessed (owner, 2026-11-30)", () => {
  const at = (iso: string) => offerPhase(Date.parse(iso));
  assert.equal(at("2026-12-14T17:00:00Z"), "greenMonday", "the second Monday of December");
  assert.equal(at("2026-12-15T17:00:00Z"), "lastOrders");
  assert.equal(at("2027-12-13T17:00:00Z"), "greenMonday");
  assert.equal(at("2026-12-26T17:00:00Z"), "boxingDay");
  assert.equal(at("2026-12-27T17:00:00Z"), "afterChristmas");
  assert.equal(at("2027-02-06T17:00:00Z"), "lunarNewYear");
  assert.equal(at("2027-02-08T17:00:00Z"), "lunarNewYear");
  assert.equal(at("2027-02-09T17:00:00Z"), "valentines");
  assert.equal(at("2027-02-15T17:00:00Z"), "everyday");
  assert.equal(at("2027-11-11T17:00:00Z"), "singlesDay");
  assert.equal(at("2027-11-25T17:00:00Z"), "everyday", "Thanksgiving itself");
  assert.equal(at("2027-11-26T17:00:00Z"), "blackFriday");
  assert.equal(at("2027-11-28T17:00:00Z"), "blackFriday");
  assert.equal(at("2027-11-29T17:00:00Z"), "cyberMonday");
  assert.equal(at("2027-11-30T17:00:00Z"), "christmas");
  assert.equal(at("2028-01-26T17:00:00Z"), "lunarNewYear");
  assert.equal(at("2028-11-24T17:00:00Z"), "blackFriday", "the day after the fourth Thursday");
  // The year BF_MODE ran TCGplayer's own sale, its end hands straight to Christmas.
  assert.equal(at("2026-11-30T23:30:00Z"), "christmas");
  const src = readFileSync("src/lib/offer-calendar.ts", "utf8");
  assert.doesNotMatch(src, /prime day"|click frenzy"|eofy"/i, "announced sales are site events, never guessed dates");
});

test("the offer bar shows only while something dated is true, and its paid button only beside TCGplayer's order-by date (owner, 2026-12-04)", () => {
  const ms = (iso: string) => Date.parse(iso);
  // A TCGplayer site before the order-by date: bar and button.
  assert.equal(offerBarDue("christmas", false, true, ms("2026-12-05T12:00:00Z")), true);
  assert.equal(offerBarPaid("christmas", false, true, ms("2026-12-05T12:00:00Z")), true);
  // After it, an ordinary December day: no bar.
  assert.equal(offerBarDue("lastOrders", false, true, ms("2026-12-15T12:00:00Z")), false);
  assert.equal(offerBarDue("christmas", false, false, ms("2026-12-05T12:00:00Z")), false);
  // A named sale day or a site's own event: the bar, without the paid button.
  assert.equal(offerBarDue("boxingDay", false, false, ms("2026-12-26T12:00:00Z")), true);
  assert.equal(offerBarPaid("boxingDay", false, true, ms("2026-12-26T12:00:00Z")), false);
  assert.equal(offerBarDue("everyday", true, false, ms("2027-03-01T12:00:00Z")), true);
  assert.equal(offerBarPaid("christmas", true, true, ms("2026-12-05T12:00:00Z")), false);
  // Boxing Week and the January sales' first week carry the bar too (owner, 2026-12-23: "leverage as much Boxing Day promotions as possible").
  assert.equal(offerBarDue("afterChristmas", false, false, ms("2026-12-28T12:00:00Z")), true);
  assert.equal(offerBarDue("newYear", false, false, ms("2027-01-03T12:00:00Z")), true);
  assert.equal(offerBarPaid("afterChristmas", false, true, ms("2026-12-28T12:00:00Z")), false);
  for (const p of ["everyday", "valentines", "lunarNewYear", "singlesDay", "greenMonday"] as const)
    assert.equal(offerBarDue(p, false, false, ms("2027-01-03T12:00:00Z")), false, p);
  assert.match(readFileSync("src/components/BfModeBar.tsx", "utf8"), /offerBarDue\(/);
});

test("in the browser the named days start at the visitor's own midnight (owner, 2026-12-13: Boxing Day)", () => {
  // Sydney (+11 in summer): Boxing Day sales from its own Christmas Eve midnight, 16 hours before New York's.
  assert.equal(offerPhase(Date.parse("2026-12-23T13:00:00Z"), 660), "boxingDay");
  assert.equal(offerPhase(Date.parse("2026-12-23T13:00:00Z")), "lastOrders");
  assert.equal(offerPhase(Date.parse("2026-12-26T12:59:00Z"), 660), "boxingDay");
  assert.equal(offerPhase(Date.parse("2026-12-26T13:00:00Z"), 660), "afterChristmas");
  // London (0): its own Boxing Day; Toronto (-300) is New York's calendar.
  assert.equal(offerPhase(Date.parse("2026-12-24T00:00:00Z"), 0), "boxingDay");
  assert.equal(offerPhase(Date.parse("2026-12-24T04:59:00Z"), -300), "lastOrders");
  assert.equal(offerPhase(Date.parse("2026-12-31T13:00:00Z"), 660), "newYear");
});
