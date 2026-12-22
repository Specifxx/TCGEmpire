import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { ARTICLES } from "../src/lib/articles";
import type { RevealTile } from "../src/lib/radiance-reveals";
import { LEGACY_REVEALS, groupByRevealDay, legacyRevealFor, type RevealEntry, type RevealKind } from "../src/lib/reveals/legacy";
import {
  LEGACY_SPOILERS_SLUG,
  buildRevealItems,
  isNumberedCard,
  legacySpoilersDescription,
  legacySpoilersTitle,
  newestRevealDay,
  revealCountLine,
  revealCounts,
  revealShelves,
} from "../src/lib/reveals/legacy-items";
import { parseCapturedRows, parseRevealLog, revealImageSrc } from "../src/lib/reveals/legacy-live";
import { rulesParts } from "../src/lib/rules-text";
import { LEGACY_CARD_TEXT_HEADING, LEGACY_SCHEDULE_HEADING } from "../src/lib/sets/legacy";

// The Legacy spoiler gallery's reveal log (2026-12-17). Each entry is a card a
// person captured by hand from a stream, an event or a Riot post, so this pins
// what can go wrong between the log, the card row and the image.
const ROOT = process.cwd();
const MANUAL: Record<string, unknown>[] = JSON.parse(readFileSync(join(ROOT, "prisma/manual-cards.json"), "utf8"));
const KINDS: RevealKind[] = ["official", "partner", "stream", "event"];

test("every reveal-log entry is a catalogued card with the same set, number and name", () => {
  const byId = new Map(MANUAL.filter((m) => m.externalId).map((m) => [m.externalId as string, m]));
  for (const e of LEGACY_REVEALS) {
    const row = byId.get(e.externalId);
    assert.ok(row, `${e.externalId}: no prisma/manual-cards.json row`);
    assert.equal(row!.setCode, e.setCode, `${e.externalId}: setCode`);
    assert.equal(row!.collectorNumber, e.collectorNumber, `${e.externalId}: collectorNumber`);
    assert.equal(row!.name, e.name, `${e.externalId}: name`);
    assert.equal(row!.imageUrl, `https://riftcompare.com${e.image}`, `${e.externalId}: the card row must use the hosted image`);
  }
});

test("every hand-added Legacy spoiler row has a reveal-log entry (no card without its source)", () => {
  const logged = new Set(LEGACY_REVEALS.map((e) => e.externalId));
  for (const m of MANUAL) {
    const id = String(m.externalId ?? "");
    if (id.startsWith("spoiler-lgc-")) assert.ok(logged.has(id), `${id}: add it to src/lib/reveals/legacy-reveals.json`);
  }
});

test("entries are dated, credited to a public source and never doubled", () => {
  const keys = new Set<string>();
  for (const e of LEGACY_REVEALS) {
    assert.ok(KINDS.includes(e.kind), `${e.externalId}: kind ${e.kind}`);
    assert.ok(!Number.isNaN(Date.parse(e.revealedAt)) && /^\d{4}-\d{2}-\d{2}T/.test(e.revealedAt), `${e.externalId}: revealedAt`);
    assert.ok(e.shownBy.trim().length > 3, `${e.externalId}: shownBy`);
    for (const l of [e.source, e.imageVia].filter(Boolean)) {
      assert.match(l!.url, /^https:\/\//, `${e.externalId}: source url`);
      // Never a private server's channel, a file share or a paste: only public posts and streams.
      assert.doesNotMatch(l!.url, /discord\.com\/channels|discordapp\.com\/attachments|drive\.google|dropbox|pastebin|mega\.nz/i, `${e.externalId}: private source`);
    }
    const k = `${e.setCode} ${e.collectorNumber}`;
    assert.ok(!keys.has(k), `${k} logged twice`);
    keys.add(k);
    assert.ok(legacyRevealFor(e.setCode, e.collectorNumber), k);
  }
});

test("each logged image is hosted and small enough to serve", () => {
  for (const e of LEGACY_REVEALS) {
    const p = join(ROOT, "public", e.image);
    assert.ok(existsSync(p), `${e.image} missing: push the log on a claude/* branch and reveal-images.yml fetches it`);
    assert.ok(statSync(p).size <= 150_000, `${e.image} is over 150 KB`);
    const thumb = join(ROOT, "public", revealImageSrc(e, "thumb"));
    assert.ok(existsSync(thumb), `${e.image} has no 300 px copy: python3 scripts/fetch-reveal-images.py writes it`);
    assert.ok(statSync(thumb).size <= 45_000, `${thumb} is over 45 KB`);
  }
});

test("the gallery groups newest reveal day first", () => {
  const days = groupByRevealDay([
    { revealedAt: "2026-08-03T16:00:00Z", collectorNumber: "041/239" },
    { revealedAt: "2026-12-13T20:30:00Z", collectorNumber: "223/239" },
    { revealedAt: "2026-12-13T20:30:00Z", collectorNumber: "029/239" },
  ]);
  assert.deepEqual(days.map((d) => d.day), ["2026-12-13", "2026-08-03"]);
  assert.deepEqual(days[0].items.map((i) => i.collectorNumber), ["029/239", "223/239"]);
});

// The spoilers post opens with the gallery and reads main's log, so a card shows minutes after it is committed (2026-12-22).
const ROWS = parseCapturedRows(MANUAL);
const NEW: RevealEntry = {
  ...LEGACY_REVEALS[0],
  externalId: "spoiler-lgc-001-test-card",
  collectorNumber: "001/239",
  name: "Test Card",
  revealedAt: "2027-01-05T17:00:00Z",
  image: "/legacy-spoilers/lgc-001-test-card.jpg",
};

test("a card newer than the release is drawn from main's log, its row and its image, with no page to link", () => {
  const items = buildRevealItems([], [...LEGACY_REVEALS, NEW], [
    ...ROWS,
    { externalId: NEW.externalId, type: "Unit", energyCost: 3, might: 2, domain: "Fury", rarity: "Common", text: "[Tank]" },
  ]);
  const item = items.find((i) => i.entry.externalId === NEW.externalId)!;
  assert.equal(item.tile, undefined);
  assert.equal(item.facts?.text, "[Tank]");
  assert.equal(newestRevealDay(items), "2027-01-05");
  assert.equal(revealShelves(items)[0].items[0].entry.name, "Test Card");
  assert.match(revealImageSrc(NEW, "thumb"), /^https:\/\/raw\.githubusercontent\.com\/.+\/main\/public\/legacy-spoilers\/thumb\/lgc-001-test-card\.webp$/);
  assert.equal(revealImageSrc(LEGACY_REVEALS[0]), LEGACY_REVEALS[0].image, "a card this release has is served by us");
});

test("a card only the database knows joins the gallery as Riot's own, once", () => {
  const known = LEGACY_REVEALS[0];
  const row = { id: "x", slug: "x", type: "Unit", domain: "Fury", rarity: "Common", description: "Printed text.", createdAt: new Date("2027-01-20T00:00:00Z") };
  const tiles = [
    { ...row, setCode: "LGC", collectorNumber: known.collectorNumber, name: known.name },
    { ...row, id: "y", setCode: "LGC", collectorNumber: "002/239", name: "Gallery Card" },
  ] as unknown as RevealTile[];
  const items = buildRevealItems(tiles);
  assert.equal(items.length, LEGACY_REVEALS.length + 1);
  const added = items.find((i) => i.entry.name === "Gallery Card")!;
  assert.equal(added.entry.kind, "official");
  assert.equal(added.facts?.text, "Printed text.");
  assert.ok(added.tile && !("createdAt" in added.tile) && !("description" in added.tile), "those two never ride to the browser");
});

test("a malformed entry on main is left out; a file with no list is refused, so the page keeps the release's log", () => {
  const bad = [{ ...NEW, image: "https://example.com/x.jpg" }, { ...NEW, setCode: "RAD" }, { ...NEW, kind: "leak" }, { ...NEW, source: undefined }, null];
  assert.deepEqual(parseRevealLog({ entries: [NEW, ...bad] }), [NEW]);
  assert.equal(parseRevealLog({ entries: LEGACY_REVEALS }).length, LEGACY_REVEALS.length, "every logged entry can be drawn");
  assert.throws(() => parseRevealLog({}));
  assert.throws(() => parseCapturedRows({ message: "Not Found" }));
});

test("the counts name numbered cards, Showcase prints and runes apart, and a day's chase prints come first", () => {
  const items = ["029/239", "223/239", "R01A", "252/239", "029a/239"].map((collectorNumber) => ({
    ...buildRevealItems([])[0],
    collectorNumber,
    facts: collectorNumber === "223/239" ? { type: "Legend", energyCost: null, might: null, domain: null, rarity: null, text: null } : null,
  }));
  assert.deepEqual(revealCounts(items), { total: 5, numbered: 2, signature: 0, overnumbered: 1, special: 0, altart: 1, rune: 1, basic: 0 });
  assert.equal(revealCountLine(revealCounts(items)), "2 of the 239 numbered cards, 2 Showcase prints and 1 alternate-art rune");
  assert.equal(revealCountLine(revealCounts(items.slice(0, 2))), "2 of the 239 numbered cards");
  assert.deepEqual(revealShelves(items)[0].items.map((i) => i.collectorNumber), ["029a/239", "252/239", "223/239", "029/239", "R01A"]);
  assert.ok(isNumberedCard("239/239") && !isNumberedCard("240/239") && !isNumberedCard("029a/239"));
});

test("the spoilers post keeps its gallery's places, and its title and description fit a search result", () => {
  const post = ARTICLES.find((a) => a.slug === LEGACY_SPOILERS_SLUG)!;
  for (const h of [LEGACY_CARD_TEXT_HEADING, LEGACY_SCHEDULE_HEADING]) assert.ok(post.body.includes(`## ${h}\n`), `the gallery's lead links to "${h}"`);
  assert.equal(post.body.split("[[reveals]]").length, 2, "the card-text list is drawn once");
  const items = buildRevealItems([]);
  assert.ok(legacySpoilersTitle(332).length <= 60);
  assert.ok(legacySpoilersDescription(items).length <= 155);
  assert.match(legacySpoilersDescription(items), new RegExp(`${items.length} cards with pictures and full text`));
});

test("rules text reads as words: icons, costs and keywords", () => {
  const read = (s: string) => rulesParts(s).map((p) => (p.keyword ? `<${p.text}${p.href ? ` ${p.href}` : ""}>` : p.text)).join("");
  assert.equal(read("[Deflect 3] (Opponents pay [A][A][A] more.)"), "<Deflect 3 /keywords/deflect> (Opponents pay 3 Power more.)");
  assert.equal(read("[1][A], [T]: Give a unit +2 [S] this turn."), "1 energy + 1 Power, Exhaust: Give a unit +2 Might this turn.");
  assert.equal(read("[Unheardof] Draw 1."), "<Unheardof> Draw 1.");
});
