import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { LEGACY_REVEALS, groupByRevealDay, legacyRevealFor, type RevealKind } from "../src/lib/reveals/legacy";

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
