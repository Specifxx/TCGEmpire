import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { FAMILY_SITES } from "../src/lib/family-network";
import { SISTER_FROM, SISTER_LINKS } from "../src/components/home/FlagshipSisters";

// The flagship card sites link each other near the top of the home page (owner, 2026-12-17; DECISIONS.md).
const ROOT = new URL("../", import.meta.url).pathname;
const HOME_FILES: readonly string[] = ["src/app/page.tsx", "src/components/home/RegionHome.tsx"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

test("sister strip: two to four card-side sister sites, each linked to its own home", () => {
  assert.ok(SISTER_LINKS.length >= 2 && SISTER_LINKS.length <= 4);
  assert.equal(new Set(SISTER_LINKS.map((s) => s.to)).size, SISTER_LINKS.length);
  for (const s of SISTER_LINKS) {
    assert.notEqual(s.to, SISTER_FROM);
    const site = FAMILY_SITES.find((f) => f.id === s.to);
    assert.ok(site, `${s.to} is a family site`);
    assert.ok(site.clusters.includes("cards"), `${s.to} is on the card side (two-sides rule)`);
    assert.equal(new URL(s.href).origin, new URL(site.url).origin, `${s.to} links its own host`);
    assert.ok(s.name.length > 2 && s.ask.length > 2, "descriptive text, not a bare URL");
  }
});

test("sister strip: plain followed links with a cross_site_click {from, to} event, the same for everyone", () => {
  const src = readFileSync(join(ROOT, "src/components/home/FlagshipSisters.tsx"), "utf8");
  assert.doesNotMatch(src, /nofollow|sponsored|utm_/);
  assert.match(src, /"cross_site_click", \{ from: SISTER_FROM, to: s\.to \}/);
  const code = src.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
  assert.doesNotMatch(code, /premium|isMember|useMember/i, "Premium members see it too");
});

test("sister strip: on the home page only, never sitewide", () => {
  const users = walk(join(ROOT, "src"))
    .filter((p) => !p.endsWith("FlagshipSisters.tsx") && /<FlagshipSisters\b/.test(readFileSync(p, "utf8")))
    .map((p) => p.slice(ROOT.length))
    .sort();
  assert.deepEqual(users, [...HOME_FILES].sort());
});
