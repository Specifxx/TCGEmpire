import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cardApi, cardFetch, warmCard } from "../src/lib/quick-card-request";

// Owner, 2026-11-17: the quick view opens from every card link, not only the tiles that wrap CardQuickLink.
test("the quick view provider opens the popup for any plain /card/<slug> link nobody handled", () => {
  const s = readFileSync(new URL("../src/components/QuickView.tsx", import.meta.url), "utf8");
  assert.match(s, /document\.addEventListener\("click", onDocClick, true\)/, "capture phase: before Next's Link navigates");
  assert.match(s, /if \(openedAtRef\.current >= at\) return;/, "a tile's own handler is not doubled");
  assert.match(s, /openedAtRef\.current = performance\.now\(\);/);
  assert.match(s, /\/\^\\\/card\\\/\(\[\^\/\?#\]\+\)\\\/\?\$\//);
  assert.match(s, /\.catch\(\(\) => waitingRef\.current === w && window\.location\.assign\(href\)\)/, "a failed read falls back to the card page");
});

test("the pop-up opens on the click, before the card's data has arrived", () => {
  const s = readFileSync(new URL("../src/components/QuickView.tsx", import.meta.url), "utf8");
  assert.match(s, /<Dialog open=\{!!card \|\| !!waiting\}/);
  assert.match(s, /wait\(w\);\s+warmCard\(m\[1\]\);\s+cardFetch\(/, "shown first, asked for second");
  assert.match(s, /fetchImpl: cardFetch/, "the pop-up draws the same answer instead of asking twice");
});

test("one request serves the hover, the click and the pop-up; a failed one is asked again", async () => {
  const real = globalThis.fetch;
  let calls = 0;
  let ok = true;
  globalThis.fetch = (async () => (calls++, ok ? new Response(JSON.stringify({ id: "a" })) : new Response("", { status: 500 }))) as typeof fetch;
  try {
    warmCard("one");
    warmCard("one");
    assert.deepEqual(await (await cardFetch(cardApi("one"))).json(), { id: "a" });
    assert.deepEqual(await (await cardFetch(cardApi("one"))).json(), { id: "a" });
    assert.equal(calls, 1);
    ok = false;
    warmCard("two");
    ok = true;
    assert.equal((await cardFetch(cardApi("two"))).status, 200);
    assert.equal(calls, 3);
    const stop = new AbortController();
    globalThis.fetch = () => new Promise<Response>(() => {});
    warmCard("three");
    const waiting = cardFetch(cardApi("three"), { signal: stop.signal });
    stop.abort();
    await assert.rejects(waiting, { name: "AbortError" });
  } finally {
    globalThis.fetch = real;
  }
});
