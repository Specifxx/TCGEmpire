import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hasWrapped, pickPersona, wrappedModel, wrappedPhase, wrappedText, WRAPPED_CLOSES, WRAPPED_OPENS, type WrappedStats } from "../src/lib/wrapped-card";
import { riftWrappedStats, type WrappedRow } from "../src/lib/wrapped-server";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const base: WrappedStats = { noun: "cards", units: 10, addedThisYear: 4, valueCents: 10000, currency: "AUD" };
const money = (c: number) => `$${(c / 100).toFixed(2)}`;

test("the window is 18 Dec (Sydney) to the end of 5 Jan (Pacific); preview opens it early, never after", () => {
  assert.equal(new Date(WRAPPED_OPENS).toISOString(), "2026-12-17T13:00:00.000Z");
  assert.equal(new Date(WRAPPED_CLOSES).toISOString(), "2027-01-06T08:00:00.000Z");
  assert.equal(wrappedPhase(Date.parse("2026-12-14T00:00:00Z")), "soon");
  assert.equal(wrappedPhase(Date.parse("2026-12-14T00:00:00Z"), true), "open");
  assert.equal(wrappedPhase(Date.parse("2026-12-20T00:00:00Z")), "open");
  assert.equal(wrappedPhase(Date.parse("2027-01-07T00:00:00Z"), true), "closed");
});

test("persona follows the member's own numbers in a fixed order", () => {
  assert.equal(pickPersona({ ...base, packs: 24 }).key, "ripper");
  assert.equal(pickPersona({ ...base, top: { name: "X", cents: 5000 } }).key, "chaser");
  assert.equal(pickPersona({ ...base, sincePct: 20 }).key, "early");
  assert.equal(pickPersona({ ...base, sealedShare: 0.7 }).key, "vault");
  assert.equal(pickPersona({ ...base, spread: 5 }).key, "explorer");
  assert.equal(pickPersona({ ...base, units: 150 }).key, "builder");
  assert.equal(pickPersona(base).key, "collector");
  assert.doesNotMatch(JSON.stringify([pickPersona({ ...base, sincePct: 20 })]), /profit|invest|portfolio|return/i);
});

test("the model only shows stats that exist, at most four tiles, and refuses unsafe images and colours", () => {
  const m = wrappedModel({ site: "RiftCompare", host: "www.riftcompare.com", accent: "red;x", stats: { ...base, top: { name: "Jinx", cents: 2500, image: "javascript:alert(1)" } }, money });
  assert.equal(m.accent, "#3b82f6");
  assert.equal(m.image, null);
  assert.equal(m.host, "riftcompare.com");
  assert.ok(m.tiles.length <= 4);
  assert.ok(!m.tiles.some((t) => t.label === "Packs opened"), "no packs tile without packs");
  const full = wrappedModel({ site: "S", host: "s.com", accent: "#34d17e", stats: { ...base, top: { name: "A", cents: 900, image: "/card-art/a.webp" }, favourite: { label: "set", name: "Origins" }, packs: 3, riser: { name: "B", pct: 40 }, busiestMonth: 11 }, money });
  assert.equal(full.tiles.length, 4);
  assert.equal(full.image, "/card-art/a.webp");
  assert.match(wrappedText(full), /2026 collector Wrapped: .*worth \$100\.00 today/);
  assert.equal(hasWrapped({ ...base, units: 0 }), false);
});

test("Rift stats: this year's adds, value with condition already applied, riser and since-added from recorded prices only", () => {
  const row = (o: Partial<WrappedRow>): WrappedRow => ({ quantity: 1, condition: "NM", createdAt: new Date("2026-03-02T00:00:00Z"), costBasisCents: null, costBasisIsTotal: false, name: "C", setCode: "OGN", setName: "Origins", image: null, unitCents: 100, ...o });
  const s = riftWrappedStats(
    [
      row({ name: "Old", createdAt: new Date("2025-11-01T00:00:00Z"), unitCents: 5000 }),
      row({ name: "Riser", quantity: 2, costBasisCents: 100, unitCents: 300, setCode: "SFD", setName: "Spiritforged" }),
      row({ name: "Total", quantity: 3, costBasisCents: 600, costBasisIsTotal: true, unitCents: 150, createdAt: new Date("2026-03-20T00:00:00Z") }),
      row({ name: "Unpriced", unitCents: null, createdAt: new Date("2026-07-01T00:00:00Z") }),
    ],
    [{ packs: 24, hits: [{ name: "Hit", cents: 2000 }, { name: "Dud", cents: 10 }] }],
    "AUD",
  );
  assert.equal(s.units, 7);
  assert.equal(s.addedThisYear, 6);
  assert.equal(s.valueCents, 5000 + 600 + 450);
  assert.equal(s.top?.name, "Old");
  assert.equal(s.riser?.name, "Riser");
  assert.equal(Math.round(s.riser!.pct), 200);
  // paid 200 + 600 = 800, worth 600 + 450 = 1050
  assert.equal(s.sincePct, 31.3);
  assert.equal(s.favourite?.name, "Origins");
  assert.equal(s.packs, 24);
  assert.equal(s.bestPull, "Hit");
  assert.equal(s.busiestMonth, 2);
});

test("the page is personal: noindex, dynamic, reads only the signed-in member, and tracks its events", () => {
  const page = read("src/app/portfolio/wrapped/page.tsx");
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /force-dynamic/);
  assert.match(page, /getRiftWrapped\(user\.id,/);
  const server = read("src/lib/wrapped-server.ts");
  assert.match(server, /where: \{ userId \}/);
  assert.doesNotMatch(server, /unstable_cache/);
  const view = read("src/components/WrappedView.tsx");
  for (const e of ["wrapped_view", "wrapped_share", "wrapped_save", "wrapped_cta"]) assert.match(view, new RegExp(`trackEvent\\("${e}"`));
  assert.match(view, /trackEvent\("brag_share", \{ kind: "wrapped", how \}\)/);
  assert.match(read("src/app/portfolio/page.tsx"), /wrappedPhase\(Date\.now\(\), user\.isAdmin\) === "open"/);
});
