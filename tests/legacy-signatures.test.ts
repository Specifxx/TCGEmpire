import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ARTICLES } from "../src/lib/articles";
import {
  LEGACY_SIGNATURES_SLUG,
  buildRevealItems,
  chaseItems,
  chaseRows,
  legacySignaturesTitle,
  otherChaseLine,
  printKind,
  revealCounts,
  type RevealItem,
} from "../src/lib/reveals/legacy-items";
import {
  LEGACY_CHASE_PRICES_HEADING,
  LEGACY_CHASE_TABLE_HEADING,
  LEGACY_LEGENDS_CONFIRMED,
  LEGACY_LEGENDS_TOTAL,
  LEGACY_SET_CODE,
} from "../src/lib/sets/legacy";

// The Legacy Signature page (2026-12-22): its list, its Legend table and its title come from the reveal log, so a wrong reading
// of a card's number is wrong in three places at once. Its prices are typed, and recounted here from the stored days.
const ROOT = process.cwd();
const post = ARTICLES.find((a) => a.slug === LEGACY_SIGNATURES_SLUG)!;

/** A revealed card: "Vladimir, Crimson Reaper" 253* is a Signature. */
function card(name: string, collectorNumber: string, type = "Legend"): RevealItem {
  const base = buildRevealItems([])[0];
  return {
    ...base,
    key: `LGC ${collectorNumber}`,
    collectorNumber,
    entry: { ...base.entry, name, collectorNumber },
    facts: { type, energyCost: null, might: null, domain: null, rarity: null, text: null },
  };
}

test("a card's kind is read off its number, in the spellings the catalogue uses", () => {
  const kinds = {
    "001/239": "numbered",
    "239/239": "numbered",
    "240/239": "overnumbered",
    "252/239": "overnumbered",
    "252*/239": "signature",
    "252a*/239": "signature",
    "029a/239": "altart",
    "019A/239": "altart",
    "SP1/006": "special",
    R01: "basic",
    R01A: "rune",
    "R02b": "rune",
    T03: "basic",
    "t03/000": "basic",
  };
  for (const [number, kind] of Object.entries(kinds)) assert.equal(printKind(number), kind, number);
});

test("the chase list runs rarest first and leaves out the numbered cards", () => {
  const items = [card("Lux", "223/239"), card("Fury Rune", "R01A", "Rune"), card("Ashe", "241/239"), card("Garen", "250*/239"), card("Ashe", "241*/239"), card("Yordle", "029a/239", "Unit")];
  assert.deepEqual(chaseItems(items).map((i) => i.collectorNumber), ["241*/239", "250*/239", "241/239", "029a/239", "R01A"]);
  assert.equal(otherChaseLine(revealCounts(items)), "1 overnumbered card, 1 alternate art and 1 alternate-art rune");
  assert.equal(otherChaseLine(revealCounts([items[0], items[3]])), null, "a list of Signatures alone has nothing to add");
});

test("every named Legend has a row from the start, a print fills its cell, and a signed unit gets a row of its own", () => {
  const named = LEGACY_LEGENDS_CONFIRMED.map((l) => l.name);
  assert.deepEqual(chaseRows([]).rows.map((r) => r.label), [...named].sort((a, b) => a.localeCompare(b, "en")));
  assert.equal(chaseRows([]).unnamed, LEGACY_LEGENDS_TOTAL - named.length);

  const items = [
    card("Singed, Mad Chemist", "205/239"),
    card("Singed, Mad Chemist", "252/239"),
    card("Singed, Mad Chemist", "252*/239"),
    card("Zyra, Rise of the Thorns", "230/239"),
    card("Tryndamere, Wrathful", "260*/239", "Unit"),
    card("Scaled Snapper", "041/239", "Unit"),
  ];
  const { rows, unnamed } = chaseRows(items);
  const singed = rows.filter((r) => r.label.startsWith("Singed"));
  assert.equal(singed.length, 1, "the Legend's row takes over from its champion's placeholder");
  assert.deepEqual([singed[0].base, singed[0].overnumbered, singed[0].signature].map((i) => i?.collectorNumber), ["205/239", "252/239", "252*/239"]);
  assert.ok(rows.some((r) => r.label === "Zyra, Rise of the Thorns" && !r.signature), "a Legend Riot had not named joins when it is shown");
  assert.equal(unnamed, LEGACY_LEGENDS_TOTAL - named.length - 1);
  assert.equal(rows.at(-1)?.label, "Tryndamere, Wrathful", "a signed unit follows the Legends");
  assert.ok(rows.some((r) => r.label === "Tryndamere"), "and does not stand in for the champion's Legend");
  assert.ok(!rows.some((r) => r.label === "Scaled Snapper"), "a numbered card that is no Legend has no row");

  const untyped = chaseRows([{ ...card("Ashe, Frost Archer", "241*/239"), facts: null }]);
  assert.deepEqual(untyped.rows.filter((r) => r.label.startsWith("Ashe")).map((r) => r.label), ["Ashe, Frost Archer"], "no \"Not yet\" beside a card that is shown");
  assert.equal(untyped.unnamed, LEGACY_LEGENDS_TOTAL - named.length);
});

test("the title counts the Signatures once there is one, and always fits a search result", () => {
  assert.equal(legacySignaturesTitle(0), post.seoTitle);
  assert.match(legacySignaturesTitle(1), /1 Shown So Far$/);
  for (const n of [0, 1, 12, 30]) assert.ok(legacySignaturesTitle(n).length <= 60, `${n}`);
  assert.ok(post.excerpt.length <= 155);
});

test("the page keeps the places its opening links to, and its priced galleries are Legacy's own", () => {
  assert.equal(post.reveals, "legacy-chase");
  for (const h of [LEGACY_CHASE_TABLE_HEADING, LEGACY_CHASE_PRICES_HEADING]) assert.ok(post.body.includes(`## ${h}\n`), h);
  assert.equal(post.body.split("[[reveals]]").length, 2, "the Legend table is drawn once");
  assert.deepEqual(post.embeds?.map((e) => [e.chaseSet, e.chaseTier]), [
    [LEGACY_SET_CODE, "signature"],
    [LEGACY_SET_CODE, "overnumbered"],
  ]);
  const purge = readFileSync(join(ROOT, "src/app/api/revalidate/route.ts"), "utf8");
  assert.match(purge, /LEGACY_SIGNATURES_SLUG/, "a new reveal purges this page too");
});

// ── The typed prices ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Past days never change (lib/price-history-store.ts), but the catalogue can: when it no longer holds exactly the 61 Signatures
// counted on 21 December the recount steps aside instead of failing an unrelated change.
type Row = { id: string; setCode: string; collectorNumber: string; type: string; isPromo: boolean };
const SETS = { OGN: "Origins", SFD: "Spiritforged", UNL: "Unleashed", VEN: "Vendetta", RAD: "Radiance" } as const;
const TOTALS: Record<string, number> = { OGN: 298, SFD: 221, UNL: 219, VEN: 166, RAD: 167 };

const dayFile = (day: string) => join(ROOT, `data/price-history/cards/${day}.json`);
const day = (d: string) => (JSON.parse(readFileSync(dayFile(d), "utf8")) as { prices: Record<string, number> }).prices;
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};
const usd = (cents: number) => `US$${Math.round(cents / 100).toLocaleString("en-US")}`;

test("every typed price is the one the stored days give", (t) => {
  const catalogue = (JSON.parse(readFileSync(join(ROOT, "data/public/cards.json"), "utf8")) as Row[]).filter((c) => c.setCode in SETS && !c.isPromo);
  // printKind reads a number against Legacy's 239, so another set's cards are told apart by their own total here.
  const over = (c: Row) => /^\d/.test(c.collectorNumber) && !c.collectorNumber.includes("*") && parseInt(c.collectorNumber, 10) > TOTALS[c.setCode];
  const signed = (c: Row) => c.collectorNumber.includes("*");
  if (!existsSync(dayFile("2026-12-21")) || !existsSync(dayFile("2026-10-20"))) return t.skip("no stored days here");
  const now = day("2026-12-21");
  const priced = (is: (c: Row) => boolean, prices: Record<string, number>, set?: string) =>
    catalogue.filter((c) => is(c) && (!set || c.setCode === set) && prices[c.id]).map((c) => prices[c.id]);
  if (priced(signed, now).length !== 61 || priced(over, now).length !== 110) return t.skip("the catalogue's chase prints changed since 21 December");

  const falls: string[] = [];
  const before = day("2026-10-20");
  for (const [code, name] of Object.entries(SETS)) {
    const p = priced(signed, now, code);
    assert.ok(post.body.includes(`| ${name} | ${usd(Math.min(...p))} | ${usd(median(p))} | ${usd(Math.max(...p))} |`), `${name}: ${usd(median(p))}`);
    falls.push(`${Math.round((1 - median(p) / median(priced(signed, before, code))) * 100)}% in ${name}`);
  }
  assert.ok(post.body.includes(`has lost ${falls.slice(0, -1).join(", ")} and ${falls.at(-1)}.`), falls.join(", "));

  const all = usd(median(priced(signed, now)));
  assert.ok(post.body.includes(`Across all 61 the middle price is **${all}**`) && post.summary!.join(" ").includes(all));
  assert.ok(post.body.includes(`| Overnumbered | 299/298 | 110 | ${usd(median(priced(over, now)))} |`));
  assert.ok(post.body.includes(`${priced(over, now).filter((c) => c < 5000).length} of the 110, were under US$50`));

  // Radiance, day by day: its 16 Signatures beside its unsigned overnumbered Legends.
  const DAYS = { "17 October": "2026-10-17", "20 October": "2026-10-20", "**23 October, release**": "2026-10-23", "6 November": "2026-11-06", "20 November": "2026-11-20", "18 December": "2026-12-18", "21 December": "2026-12-21" };
  for (const [label, d] of Object.entries(DAYS)) {
    if (!existsSync(dayFile(d))) continue;
    const prices = day(d);
    const unsigned = priced((c) => over(c) && c.type === "Legend", prices, "RAD");
    assert.ok(post.body.includes(`| ${label} | ${usd(median(priced(signed, prices, "RAD")))} | ${usd(median(unsigned))} |`), label);
  }
});
