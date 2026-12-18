import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BX_LAST_MAX, parseLast, returnPick, withSeen, PERSONAL_FROM, RETURN_AFTER_MS } from "../src/lib/bx-last";

const at = (n: number) => ({ slug: `s${n}`, n: `Box ${n}`, href: `/card/s${n}`, t: n });

test("newest first, deduped, five at most", () => {
  let l = [at(1), at(2)];
  l = withSeen(l, { ...at(2), t: 9 });
  assert.deepEqual(l.map((e) => e.slug), ["s2", "s1"]);
  for (let i = 3; i < 10; i++) l = withSeen(l, at(i));
  assert.equal(l.length, BX_LAST_MAX);
});

test("never another host, never a script image, never junk", () => {
  const raw = JSON.stringify([{ slug: "a", n: "A", href: "//evil.com", t: 1 }, { slug: "b", n: "B", href: "/card/b", img: "javascript:x", t: 1 }, { slug: "c", n: "C", href: "/card/c", t: 1 }]);
  assert.deepEqual(parseLast(raw).map((e) => e.slug), ["c"]);
  assert.deepEqual(parseLast("{bad"), []);
});

test("from 2 Jan, and only once the product was opened a while ago", () => {
  const start = Date.parse(PERSONAL_FROM);
  const e = { slug: "a", n: "A", href: "/card/a", t: start };
  assert.equal(returnPick([e], start - 1), null);
  assert.equal(returnPick([e], start + 1000), null);
  assert.equal(returnPick([e], start + RETURN_AFTER_MS)?.slug, "a");
});

test("the card is bx-only, reserves its height before paint and claims no price", () => {
  const card = readFileSync("src/components/ReturnCard.tsx", "utf8");
  assert.match(card, /bx-only bx-last-slot/);
  assert.match(card, /BX_LAST_BOOT/);
  assert.doesNotMatch(card, /money\(|priceCents/);
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /html\[data-bxl="1"\] \.bx-last-slot \{ display: block; height: 4\.5rem/);
});
