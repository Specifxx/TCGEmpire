// 2026-12-03 (Search Console review after the November core update): the Pokémon section is noindex, follow by header and
// out of the sitemap unless POKEMON_INDEX_SECTION=1. DECISIONS.md, same date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the Pokémon section is noindex, follow and out of the sitemap by default", async () => {
  const cfg = readFileSync("next.config.js", "utf8");
  assert.match(cfg, /POKEMON_INDEX_SECTION === "1" \? \[\] : \[/);
  assert.match(cfg, /source: "\/:section\(pokemon\)", headers: \[\{ key: "X-Robots-Tag", value: "noindex, follow" \}\]/);
  assert.match(cfg, /source: "\/pokemon\/:path\*", headers: \[\{ key: "X-Robots-Tag", value: "noindex, follow" \}\]/);
  const { pokemonSectionIndexed } = await import("../src/lib/pokemon/flag");
  delete process.env.POKEMON_INDEX_SECTION;
  assert.equal(pokemonSectionIndexed(), false);
  const src = readFileSync("src/lib/sitemap-sections.ts", "utf8");
  assert.match(src, /s !== "pokemon" \|\| \(pokemonSectionOn\(\) && pokemonSectionIndexed\(\)\)/);
});
