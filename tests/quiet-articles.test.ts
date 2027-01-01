import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getArticles } from "../src/lib/articles";

// Twenty quiet articles folded into the stronger page (DECISIONS.md, 2026-12-31): an old address always redirects in one step to a page
// that is there, and none comes back beside its redirect.
const config = readFileSync("next.config.js", "utf8");
const block = config.slice(config.indexOf('"Twenty quiet articles"'), config.indexOf('"Competing pages folded"'));
const moves = [...block.matchAll(/source: "([^"]+)", destination: "([^"]+)", permanent: true/g)].map((m) => [m[1], m[2]] as const);
const articles = getArticles();
const paths = new Set(articles.map((a) => `/${a.category === "guide" ? "guides" : "blog"}/${a.slug}`));

test("each folded article redirects once, to a live page", () => {
  assert.equal(moves.length, 20);
  for (const [from, to] of moves) {
    assert.ok(!paths.has(from), `${from} is still published`);
    if (/^\/(blog|guides)\//.test(to)) assert.ok(paths.has(to), `${from} goes to ${to}, which is not an article`);
    assert.ok(!config.includes(`source: "${to}"`), `${to} is itself redirected`);
    assert.ok(!config.includes(`destination: "${from}"`), `an older redirect still goes through ${from}`);
  }
});

test("no article links a folded one, or itself", () => {
  const old = new Set(moves.map(([from]) => from));
  for (const a of articles) {
    const own = `/${a.category === "guide" ? "guides" : "blog"}/${a.slug}`;
    for (const m of JSON.stringify(a).matchAll(/\]\((\/[^)#?]*)\)/g)) {
      assert.ok(!old.has(m[1]), `${own} links ${m[1]}`);
      assert.notEqual(m[1], own, `${own} links itself`);
    }
  }
});
