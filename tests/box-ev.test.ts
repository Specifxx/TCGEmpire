import test from "node:test";
import assert from "node:assert/strict";

import {
  poolOf,
  poolStats,
  computeEv,
  derivedRates,
  oneInPacks,
  DEFAULT_BASE_RATES,
  DEFAULT_SPECIALS_PER_BOX,
  DEFAULT_PACKS,
  SPECIAL_POOLS,
  CHASE_POOLS,
  CHASE_RATES,
  type PoolKey,
} from "../src/lib/box-ev";
import { chasePrintRarity, isOvernumbered, isSignature } from "../src/lib/constants";

// ─────────────────────────────────────────────────────────────────────────────
// The Box EV model.
//
// The bug this file exists to prevent, concretely: the old page hand-rolled its
// chase-print detection, tested for a LETTER in the collector number, and
// documented an example shape ("223s/221") that appears nowhere in the data.
// Real signatures carry a star. So the letter branch never fired, and signatures
// were kept out of the base pools only because they happen ALSO to be numbered
// above the set total — a coincidence of this set's numbering, not a rule.
// Everything below pins the real behaviour so it cannot drift back.
// ─────────────────────────────────────────────────────────────────────────────

const card = (over: Partial<Parameters<typeof poolOf>[0]> = {}) => ({
  setCode: "VEN",
  collectorNumber: "012/166",
  rarity: "Common",
  variant: null,
  isPromo: false,
  ...over,
});

// A signature's collector number: 197, a star, then the set total.
const SIG = `197${"*"}/166`;
const SIG_INSIDE_BASE = `045${"*"}/166`;

test("a base card lands in its printed rarity", () => {
  assert.equal(poolOf(card({ rarity: "Common" })), "Common");
  assert.equal(poolOf(card({ collectorNumber: "101/166", rarity: "Epic" })), "Epic");
  assert.equal(poolOf(card({ collectorNumber: "160/166", rarity: "Showcase" })), "Showcase");
});

test("THE BUG: a signature is caught by the star, not by being over-numbered", () => {
  // Every signature in the data today is ALSO numbered past the set total, which
  // is why the old letter-matching code appeared to work. This one is not.
  assert.equal(isSignature(SIG_INSIDE_BASE), true, "the shared helper sees the star");
  assert.equal(isOvernumbered(SIG_INSIDE_BASE), false, "…and it is NOT over-numbered");

  // The old predicate: /[a-z]/i on the numerator, then num > denom.
  const oldIsSpecialPrint = (n: string) => {
    const [numPart, denomPart] = n.split("/");
    if (!numPart) return false;
    if (/[a-z]/i.test(numPart.trim())) return true;
    const num = parseInt(numPart, 10);
    const denom = parseInt((denomPart ?? "").trim(), 10);
    return Number.isFinite(num) && Number.isFinite(denom) && denom > 0 && num > denom;
  };
  assert.equal(oldIsSpecialPrint(SIG_INSIDE_BASE), false, "the old code missed it entirely");

  // The new model gets it right, which is the whole point.
  assert.equal(poolOf(card({ collectorNumber: SIG_INSIDE_BASE, rarity: "Epic" })), "Signature");
});

test("signature, over-numbered and alt-art each get their OWN pool", () => {
  assert.equal(poolOf(card({ collectorNumber: SIG, rarity: "Showcase" })), "Signature");
  assert.equal(poolOf(card({ collectorNumber: "196/166", rarity: "Rare" })), "Overnumbered");
  assert.equal(poolOf(card({ collectorNumber: "021a/166", variant: "a", rarity: "Showcase" })), "AltArt");
});

test("Crystal Rose shares the alt-art PULL SLOT without changing the rarity rule", () => {
  // These are two different questions and they are allowed to differ:
  //   • what rarity is this card?  → Epic (pinned by tests/rarity.test.ts)
  //   • which pack slot produced it? → the alt-art slot
  assert.equal(poolOf(card({ collectorNumber: "SP1/006", rarity: "Epic" })), "AltArt");
  assert.equal(chasePrintRarity({ collectorNumber: "SP1/006", rarity: "Epic" }), "Epic");
});

test("promos are not pack pulls at all", () => {
  assert.equal(poolOf(card({ isPromo: true, rarity: "Rare" })), null);
  assert.equal(poolOf(card({ collectorNumber: "196/166", isPromo: true, rarity: "Rare" })), null);
});

test("an unparseable collector number stays in its base tier rather than vanishing", () => {
  // The old code dropped these from every pool. Runes and tokens are ordinary
  // cards as far as an average is concerned.
  for (const n of ["R01", "R04a", "TBA", "t06/000"]) {
    assert.equal(poolOf(card({ collectorNumber: n, rarity: "Common" })), "Common", n);
  }
});

test("a card with an unknown rarity is excluded rather than crashing the pools", () => {
  assert.equal(poolOf(card({ rarity: "Mythic" })), null);
});

// ── Averages ─────────────────────────────────────────────────────────────────

test("the average divides by EVERY card in the pool, not just the priced ones", () => {
  // Two priced at $10, two unpriced. A box opener pulling at random gets $5 on
  // average, not $10 — dividing by the priced subset would claim the bulk tail
  // is as valuable as the priced head.
  const stats = poolStats([
    { ...card({ collectorNumber: "001/166" }), valueCents: 1000 },
    { ...card({ collectorNumber: "002/166" }), valueCents: 1000 },
    { ...card({ collectorNumber: "003/166" }), valueCents: null },
    { ...card({ collectorNumber: "004/166" }), valueCents: 0 },
  ]);
  const c = stats.get("Common")!;
  assert.equal(c.total, 4);
  assert.equal(c.priced, 2);
  assert.equal(c.avgCents, 500);
  assert.equal(c.topCents, 1000);
});

test("NO outlier cap — the expensive chase card is the signal, not noise", () => {
  // The old model capped each card at 4x the pool minimum when n < 6. On a small
  // signature pool that shaves off exactly the card people open boxes for.
  const stats = poolStats([
    { ...card({ collectorNumber: SIG, rarity: "Showcase" }), valueCents: 100 },
    { ...card({ collectorNumber: `191${"*"}/166`, rarity: "Showcase" }), valueCents: 30_000 },
  ]);
  const sig = stats.get("Signature")!;
  assert.equal(sig.avgCents, 15_050, "the $300 card must survive into the average");
  assert.equal(sig.topCents, 30_000);
});

// ── Rates ────────────────────────────────────────────────────────────────────

test("AltArt, Overnumbered and Signature take Riot's own published rate, not a shared split", () => {
  // 2026-09-04 site-owner correction: "Alt art is 1 in 12 packs and
  // overnumbered is 1 in 72 packs" — exactly PULL_RATES' own figures
  // (lib/pack-composition.ts), which is what caught the old model inverting
  // them (see the next test).
  const counts = new Map<PoolKey, number>([
    ["Showcase", 10],
    ["AltArt", 24],
    ["Overnumbered", 31],
    ["Signature", 9],
  ]);
  const rates = derivedRates({ counts, packs: DEFAULT_PACKS, specialsPerBox: DEFAULT_SPECIALS_PER_BOX });

  assert.ok(Math.abs(rates.AltArt - 1 / 12) < 1e-9, `got ${rates.AltArt}`);
  assert.ok(Math.abs(rates.Overnumbered - 1 / 72) < 1e-9, `got ${rates.Overnumbered}`);
  assert.ok(Math.abs(rates.Signature - 1 / 720) < 1e-9, `got ${rates.Signature}`);
  assert.deepEqual(rates.AltArt, CHASE_RATES.AltArt);
  assert.deepEqual(rates.Overnumbered, CHASE_RATES.Overnumbered);
  assert.deepEqual(rates.Signature, CHASE_RATES.Signature);
});

test("THE BUG: a bigger pool of cards must not change its own chase rate", () => {
  // The old model split one shared budget by card count, so Overnumbered (31
  // cards in this fixture) outweighed AltArt (24 cards) — backwards from
  // Riot's real numbers, where AltArt is six times MORE common than
  // Overnumbered. A per-pool count can never move a rate that is Riot's own
  // published figure.
  const small = derivedRates({
    counts: new Map<PoolKey, number>([["AltArt", 1], ["Overnumbered", 1]]),
    packs: DEFAULT_PACKS,
    specialsPerBox: DEFAULT_SPECIALS_PER_BOX,
  });
  const big = derivedRates({
    counts: new Map<PoolKey, number>([["AltArt", 500], ["Overnumbered", 500]]),
    packs: DEFAULT_PACKS,
    specialsPerBox: DEFAULT_SPECIALS_PER_BOX,
  });
  assert.equal(small.AltArt, big.AltArt);
  assert.equal(small.Overnumbered, big.Overnumbered);
  assert.ok(small.AltArt > small.Overnumbered, "alt art is the more common chase print, not the rarer one");
});

test("Showcase alone still spends the full specials-per-box estimate", () => {
  const counts = new Map<PoolKey, number>([["Showcase", 10]]);
  const rates = derivedRates({ counts, packs: DEFAULT_PACKS, specialsPerBox: DEFAULT_SPECIALS_PER_BOX });
  assert.ok(Math.abs(rates.Showcase * DEFAULT_PACKS - DEFAULT_SPECIALS_PER_BOX) < 1e-9);
  assert.deepEqual(SPECIAL_POOLS, ["Showcase"]);
});

test("a pool with no cards in this set gets a zero rate, published or not", () => {
  const counts = new Map<PoolKey, number>([["Showcase", 5], ["Signature", 0]]);
  const rates = derivedRates({ counts, packs: 24, specialsPerBox: 0.33 });
  assert.equal(rates.Signature, 0);
  assert.ok(rates.Showcase > 0);
});

test("no special cards at all leaves every chase/special rate at zero rather than dividing by zero", () => {
  const rates = derivedRates({ counts: new Map(), packs: 24, specialsPerBox: 0.33 });
  for (const p of [...CHASE_POOLS, ...SPECIAL_POOLS]) assert.equal(rates[p], 0, p);
  assert.equal(rates.Common, DEFAULT_BASE_RATES.Common);
});

test("base rates are untouched by the special-slot split", () => {
  const rates = derivedRates({
    counts: new Map<PoolKey, number>([["Signature", 9]]),
    packs: 24,
    specialsPerBox: 5,
  });
  assert.equal(rates.Common, 7);
  assert.equal(rates.Uncommon, 3);
  // 1.75, not 2: an Epic replaces a rare in its slot (tests/pack-composition.test.ts).
  assert.equal(rates.Rare, 1.75);
  assert.equal(rates.Epic, 0.25);
});

test("a fractional rate reads as '1 in N packs' rather than 0.0139", () => {
  assert.equal(oneInPacks(0.0139), "≈ 1 in 72 packs");
  assert.equal(oneInPacks(0.25), "≈ 1 in 4 packs");
  assert.equal(oneInPacks(2), null, "whole-number rates need no translation");
  assert.equal(oneInPacks(0), null);
});

// ── EV ───────────────────────────────────────────────────────────────────────

test("EV is rate x average, summed, then multiplied by pack count", () => {
  const stats = new Map([
    ["Common" as PoolKey, { avgCents: 10, priced: 100, total: 100, topCents: 50 }],
    ["Signature" as PoolKey, { avgCents: 20_000, priced: 9, total: 9, topCents: 60_000 }],
  ]);
  const ev = computeEv({
    stats,
    rates: { Common: 7, Signature: 0.001 },
    packs: 24,
    boxPriceCents: 0,
  });
  // 7 x 10 = 70 ; 0.001 x 20000 = 20 ; = 90/pack ; x24 = 2160
  assert.equal(ev.evPackCents, 90);
  assert.equal(ev.evBoxCents, 2160);
  assert.equal(ev.ratio, null, "no box price entered → no ratio");
  assert.equal(ev.cardsPerPack, 7.001);
});

test("THE HEADLINE FIX: chase cards actually move the EV", () => {
  const base = new Map([["Common" as PoolKey, { avgCents: 10, priced: 100, total: 100, topCents: 50 }]]);
  const withChase = new Map(base).set("Signature", {
    avgCents: 20_000,
    priced: 9,
    total: 9,
    topCents: 60_000,
  });
  const rates = { Common: 7, Signature: 0.001 };
  const a = computeEv({ stats: base, rates, packs: 24, boxPriceCents: 0 });
  const b = computeEv({ stats: withChase, rates, packs: 24, boxPriceCents: 0 });
  assert.ok(b.evBoxCents > a.evBoxCents, "the old model returned the lower figure");
});

test("shares sum to 1 and drive the contribution bars", () => {
  const stats = new Map([
    ["Common" as PoolKey, { avgCents: 10, priced: 10, total: 10, topCents: 10 }],
    ["Rare" as PoolKey, { avgCents: 100, priced: 10, total: 10, topCents: 100 }],
  ]);
  const ev = computeEv({ stats, rates: { Common: 5, Rare: 5 }, packs: 1, boxPriceCents: 0 });
  const total = ev.lines.reduce((a, l) => a + l.share, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test("a zero-EV configuration yields shares of 0 rather than NaN", () => {
  const stats = new Map([["Common" as PoolKey, { avgCents: 0, priced: 0, total: 10, topCents: 0 }]]);
  const ev = computeEv({ stats, rates: { Common: 7 }, packs: 24, boxPriceCents: 5000 });
  assert.equal(ev.evBoxCents, 0);
  for (const l of ev.lines) assert.equal(l.share, 0);
  assert.equal(ev.ratio, 0);
});

test("the box-price ratio compares EV against what you'd pay", () => {
  const stats = new Map([["Common" as PoolKey, { avgCents: 100, priced: 10, total: 10, topCents: 100 }]]);
  const ev = computeEv({ stats, rates: { Common: 1 }, packs: 24, boxPriceCents: 1200 });
  assert.equal(ev.evBoxCents, 2400);
  assert.equal(ev.ratio, 2);
});

test("pools with no cards never reach the EV table", () => {
  const stats = new Map([["Common" as PoolKey, { avgCents: 10, priced: 1, total: 1, topCents: 10 }]]);
  const ev = computeEv({ stats, rates: { Common: 7, Signature: 99 }, packs: 1, boxPriceCents: 0 });
  assert.deepEqual(ev.lines.map((l) => l.pool), ["Common"]);
});

// ── The sealed page's "Is this box worth it?" card (lib/box-ev-summary.ts) ──
import { boxEvSummaries, usdByCardFrom, MIN_PRICED_SHARE, quotableSets } from "../src/lib/box-ev";

test("boxEvSummaries: the calculator's default model, one number per set", () => {
  const cards = [
    { id: "c1", setCode: "OGN", collectorNumber: "001/166", rarity: "Common" },
    { id: "c2", setCode: "OGN", collectorNumber: "050/166", rarity: "Uncommon" },
    { id: "c3", setCode: "OGN", collectorNumber: "100/166", rarity: "Rare" },
    { id: "c4", setCode: "OGN", collectorNumber: "120/166", rarity: "Epic" },
  ];
  const usd = new Map([["c1", 10], ["c2", 20], ["c3", 100], ["c4", 1000]]);
  const [s] = boxEvSummaries(cards, usd, new Set(["OGN"]));
  const stats = poolStats(cards.map((c) => ({ ...c, valueCents: usd.get(c.id)! })));
  const rates = derivedRates({ counts: new Map([...stats].map(([k, v]) => [k, v.total])), packs: DEFAULT_PACKS, specialsPerBox: DEFAULT_SPECIALS_PER_BOX });
  assert.equal(s.evBoxUsdCents, computeEv({ stats, rates, packs: DEFAULT_PACKS, boxPriceCents: 0 }).evBoxCents);
  assert.equal(s.priced, 4);
});

test("boxEvSummaries: a thinly priced set, a set not asked for and a no-booster set get no number", () => {
  const cards = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, setCode: "SFD", collectorNumber: `${i + 1}/221`, rarity: "Common" }));
  const usd = new Map(cards.slice(0, Math.floor(10 * MIN_PRICED_SHARE) - 1).map((c) => [c.id, 25]));
  assert.deepEqual(boxEvSummaries(cards, usd, new Set(["SFD"])), []);
  assert.deepEqual(boxEvSummaries(cards, new Map(cards.map((c) => [c.id, 25])), new Set(["OGN"])), []);
  const ogs = [{ id: "p", setCode: "OGS", collectorNumber: "1/24", rarity: "Common" }];
  assert.deepEqual(boxEvSummaries(ogs, new Map([["p", 50]]), new Set(["OGS"])), []);
});

test("quotableSets: a thinly priced set waits, but the calculator is never left with no set at all", () => {
  const share = (s: { priced: number }) => s.priced;
  const [thin, well] = [{ code: "LGC", priced: MIN_PRICED_SHARE - 0.01 }, { code: "RAD", priced: MIN_PRICED_SHARE }];
  assert.deepEqual(quotableSets([thin, well], share), [well]);
  // No prices anywhere (a price import that failed): every set stays, and each line says how many of its cards are priced.
  assert.deepEqual(quotableSets([thin, { code: "RAD", priced: 0 }], share).length, 2);
  assert.deepEqual(quotableSets([], share), []);
});

test("usdByCardFrom: non-foil wins, foil only as a fallback", () => {
  const m = usdByCardFrom([
    { cardId: "a", priceCents: 900, isFoil: true },
    { cardId: "a", priceCents: 100, isFoil: false },
    { cardId: "b", priceCents: 700, isFoil: true },
  ]);
  assert.equal(m.get("a"), 100);
  assert.equal(m.get("b"), 700);
});

// ── Legacy's pack (2026-12-22): a slot that is always a Legend or a Battlefield ──
import { baseRates, verdictFor } from "../src/lib/box-ev";

test("an ordinary Legend or Battlefield has a pool of its own from Legacy on, and not before", () => {
  const legend = { rarity: "Rare", type: "Legend" };
  const battlefield = { rarity: "Uncommon", type: "Battlefield" };
  assert.equal(poolOf(card({ setCode: "LGC", collectorNumber: "200/239", ...legend })), "Legend");
  assert.equal(poolOf(card({ setCode: "LGC", collectorNumber: "230/239", ...battlefield })), "Battlefield");
  assert.equal(poolOf(card({ setCode: "RAD", collectorNumber: "150/167", ...legend })), "Rare");
  assert.equal(poolOf(card({ setCode: "RAD", collectorNumber: "160/167", ...battlefield })), "Uncommon");
  // Riot: "Showcase Legends and Battlefields will still occupy one of the slots for Overnumbers".
  assert.equal(poolOf(card({ setCode: "LGC", collectorNumber: "252/239", rarity: "Showcase", type: "Legend" })), "Overnumbered");
  assert.equal(poolOf(card({ setCode: "LGC", collectorNumber: "252*/239", rarity: "Showcase", type: "Legend" })), "Signature");
});

test("Legacy's box is valued on its own pack: 6 Commons, half a Legend and half a Battlefield", () => {
  assert.deepEqual(baseRates("LGC"), { Common: 6, Uncommon: 3, Battlefield: 0.5, Legend: 0.5, Rare: 1.75, Epic: 0.25 });
  assert.deepEqual(baseRates("RAD"), { Common: 7, Uncommon: 3, Battlefield: 0, Legend: 0, Rare: 1.75, Epic: 0.25 });
  assert.deepEqual(DEFAULT_BASE_RATES, baseRates());
  // The same six cards and prices as two sets: Legacy's Legend comes half the time instead of in a third of the rare slots.
  const cards = (setCode: string) =>
    [["1", "Common", "Unit", 10], ["2", "Uncommon", "Unit", 20], ["3", "Uncommon", "Battlefield", 40], ["4", "Rare", "Legend", 600], ["5", "Rare", "Unit", 60], ["6", "Epic", "Unit", 1000]].map(
      ([n, rarity, type, usd]) => ({ id: `${setCode}${n}`, setCode, collectorNumber: `${n}/167`, rarity: rarity as string, type: type as string, usd: usd as number }),
    );
  const ev = (setCode: string) => {
    const list = cards(setCode);
    return boxEvSummaries(list, new Map(list.map((c) => [c.id, c.usd])), new Set([setCode]))[0].evBoxUsdCents;
  };
  // Radiance: 7×10 + 3×avg(20,40) + 1.75×avg(600,60) + 0.25×1000 = 987.5 a pack. Legacy: 6×10 + 3×20 + ½×40 + ½×600 + 1.75×60 + 0.25×1000 = 795.
  assert.equal(ev("RAD"), Math.round(987.5 * DEFAULT_PACKS));
  assert.equal(ev("LGC"), 795 * DEFAULT_PACKS);
});

test("the verdict is plain words, and always says which of the two is higher", () => {
  const at = (ratio: number) => verdictFor(ratio)!;
  assert.match(at(1.35).text, /cards are worth more than this box costs/);
  assert.match(at(1.02).text, /^Just above break-even/);
  assert.match(at(0.9).text, /^Roughly break-even/);
  assert.match(at(0.6).text, /^The box costs well more than its cards are worth/);
  assert.deepEqual([1.35, 1.02, 0.9, 0.6].map((r) => at(r).tone), ["up", "up", "flat", "down"]);
  for (const r of [1.35, 1.02, 0.9, 0.6]) assert.doesNotMatch(at(r).text, /\bEV\b|\p{Extended_Pictographic}/u);
  assert.equal(verdictFor(null), null, "no box price, no verdict");
});
