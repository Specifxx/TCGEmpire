import assert from "node:assert/strict";
import { test } from "node:test";
import { CASE_AD_MAX_CENTS, casesFirst, isCaseName, leadCase } from "../src/lib/case-first";
import { caseCount } from "../src/lib/sealed-rank";

// Cases first in every ad (owner, 2026-12-31). The same file on every card site.
test("a sealed case is told from a storage case, a case-fresh box and Lorcana's case file cards", () => {
  for (const n of ["Origins - Booster Display Case", "Prismatic Evolutions Elite Trainer Box Case", "Murders at Karlov Manor Commander Deck Case", "Everfest Booster Box Case [1st Edition]", "Romance Dawn Booster Box Case (12 Boxes)"]) assert.ok(isCaseName(n), n);
  for (const n of ["Evolving Skies Booster Box", "Yugioh Dark Neostorm Booster Box Case Fresh New", "Lost Origin Elite Trainer Box (ETB) with Soft Case", "Eevee Heroes Booster Box SEALED + ACRYLIC CASE", "Whispers in the Well Case File Cards (Set of 18)", "Booster box fresh from case", "Ultimate Guard Boulder 100+ Classic Deck Case"]) assert.ok(!isCaseName(n), n);
});

test("case, box, case, box, each in its own order; a case past the limit waits at the end", () => {
  const rows = [{ n: "A Box", c: 1 }, { n: "B Case", c: CASE_AD_MAX_CENTS + 1 }, { n: "C Case", c: 2 }, { n: "D Box", c: 3 }, { n: "E Case", c: 4 }, { n: "F Box", c: 5 }];
  assert.deepEqual(casesFirst(rows, (r) => r.n, (r) => r.c).map((r) => r.n[0]).join(""), "CAEDFB");
  assert.equal(leadCase(rows, (r) => r.n, (r) => r.c)?.n, "C Case");
  assert.equal(leadCase([rows[0]], (r) => r.n), null);
});

test("big ticket items (US$600 and up) lead, whatever they are called; a cheaper case comes after them", () => {
  const rows = [{ n: "Box", c: 120_00 }, { n: "Bundle Case", c: 300_00 }, { n: "Old Booster Box", c: 900_00 }, { n: "Booster Box Case", c: 700_00 }, { n: "Deck", c: 40_00 }];
  assert.deepEqual(casesFirst(rows, (r) => r.n, (r) => r.c).map((r) => r.n), ["Old Booster Box", "Box", "Booster Box Case", "Deck", "Bundle Case"]);
  assert.equal(leadCase(rows, (r) => r.n, (r) => r.c)?.n, "Booster Box Case");
});

test("One Piece's US$22 \"Mini Case Set\" is no case; its display case is", () => {
  assert.equal(isCaseName("One Piece Mini Case Set Vol. 3 -Shanks- (Ryuda Artwork)"), false);
  assert.equal(isCaseName("One Piece Mini Case Set Vol. 3 Display Case"), true);
});

test("a volume or a name's own number is never the boxes in a case", () => {
  assert.equal(caseCount("Yu-Gi-Oh! Phantom Revenge Booster Box Case (12 Boxes)"), 12);
  assert.equal(caseCount("Phantom Revenge 12-Box Case"), 12);
  for (const n of ["Extra Booster: One Piece Heroines Edition Vol.2 - Booster Box Case", "TEKKEN 8 Booster Box Case", "Story Booster 02 Booster Box Case"]) assert.equal(caseCount(n), null, n);
});
