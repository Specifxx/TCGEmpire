// HOW FAST A NEW SET'S PRICES FALL (lib/new-set-prices.ts, 2026-12-22): one measured example, said in three places.
import test from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";

import { setByCode } from "../src/lib/constants";
import type { Country } from "../src/lib/country";
import { isNewSet, NEW_SET_DAYS, NEW_SET_EXAMPLE, NEW_SET_LEAD, newSetFallInWords, newSetWarning, wholeMoney } from "../src/lib/new-set-prices";

(globalThis as { React?: typeof React }).React = React;

const DAY = 86_400_000;

test("the measured rows run from the day before release to two months after, and each says when it was", () => {
  const release = Date.parse(setByCode(NEW_SET_EXAMPLE.setCode)!.releasedOn!);
  const after = NEW_SET_EXAMPLE.rows.map((r) => [r.when, (Date.parse(r.day) - release) / DAY]);
  assert.deepEqual(after, [
    ["Day before release", -1],
    ["Release day", 0],
    ["Next day", 1],
    ["A week later", 7],
    ["Two weeks later", 14],
    ["A month later", 30],
    ["Two months later", 58],
  ]);
  const cards = NEW_SET_EXAMPLE.rows.map((r) => r.cardsUsdCents);
  assert.deepEqual(cards, [...cards].sort((a, b) => b - a), "the cards only fell");
});

test("the sentence above the table says what the table shows", () => {
  assert.equal(
    newSetFallInWords(),
    "On release day the cards in an average Radiance box added up to twice the price of the box. A week later they were 12% above it, and after a month level with it.",
  );
  assert.equal(
    newSetWarning("Legacy"),
    "Legacy is new, and a new set's card prices fall fast: the cards in an average Radiance box went from US$280 on release day to US$124 a week later.",
  );
});

test("averages are shown in whole dollars or pounds, in the visitor's currency", () => {
  assert.equal(wholeMoney(27967), "US$280");
  for (const currency of ["AUD", "GBP", "CAD", "EUR", "SGD"]) {
    assert.match(wholeMoney(27967, currency), /^\D+\d{3}$/, currency);
    assert.notEqual(wholeMoney(27967, currency), wholeMoney(27967), currency);
  }
});

test("a set is new from midnight in Sydney on its street date, for 30 days", () => {
  const release = Date.parse("2027-01-28T13:00:00Z"); // 29 January, 00:00 in Sydney
  assert.equal(isNewSet("LGC", new Date(release - 60_000)), false, "not before it is out");
  assert.equal(isNewSet("LGC", new Date(release)), true);
  assert.equal(isNewSet("LGC", new Date(release + NEW_SET_DAYS * DAY - 60_000)), true);
  assert.equal(isNewSet("LGC", new Date(release + NEW_SET_DAYS * DAY)), false);
  assert.equal(isNewSet("RAD", new Date("2026-12-22T00:00:00Z")), false, "Radiance has settled");
  for (const code of ["OGN", "XXX", null, undefined]) assert.equal(isNewSet(code), false, "no street date, never new");
});

// ── "Is this box worth it?" on a sealed page ─────────────────────────────────

async function card(props: { isNew: boolean; evBoxUsdCents: number; box?: number; isCase?: boolean }): Promise<string> {
  const { BoxEvCard } = await import("../src/components/BoxEvCard");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const router = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };
  const el = createElement(CountryProvider, {
    initial: "US" as Country,
    children: createElement(BoxEvCard, {
      setCode: "LGC", setName: "Legacy", evBoxUsdCents: props.evBoxUsdCents, isCase: !!props.isCase, isNew: props.isNew, boxPrices: { US: props.box ?? 12000 },
    }),
  });
  const err = console.error;
  console.error = () => {}; // useLayoutEffect on the server
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const wrap = createElement(AppRouterContext.Provider, { value: router as any }, createElement(PathnameContext.Provider, { value: "/sealed/x" }, createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never }, el)));
    return renderToStaticMarkup(wrap).replace(/&#x27;/g, "'").replace(/&rsquo;/g, "’");
  } finally {
    console.error = err;
  }
}

test("in a set's first month the box card never says the box is worth it", async () => {
  const good = "worth about what this box costs, or more";
  assert.ok((await card({ isNew: false, evBoxUsdCents: 24000 })).includes(good), "a settled set may say so");
  const fresh = await card({ isNew: true, evBoxUsdCents: 24000 });
  assert.ok(!fresh.includes(good));
  assert.ok(fresh.includes(NEW_SET_LEAD) && fresh.includes(newSetWarning("Legacy", "USD")));
  assert.ok(fresh.includes("US$240.00"), "the number itself stays");
  // A box that costs more than its cards already says "don't", and a falling price only makes it truer.
  const dear = await card({ isNew: true, evBoxUsdCents: 6000 });
  assert.ok(dear.includes("buying them as singles is cheaper") && dear.includes(NEW_SET_LEAD));
  // A case has no price of its own to compare with, but its number falls the same.
  assert.ok((await card({ isNew: true, evBoxUsdCents: 24000, isCase: true })).includes(NEW_SET_LEAD));
  assert.ok(!(await card({ isNew: false, evBoxUsdCents: 24000, isCase: true })).includes(NEW_SET_LEAD));
});
