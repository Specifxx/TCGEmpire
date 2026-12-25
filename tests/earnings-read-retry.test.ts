import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getJson } from "../src/lib/earnings/sources";

// One lost page used to fail a whole earnings source for three hours (DECISIONS.md, 2026-12-25).
const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});

/** Answers in order; an Error is a lost connection. Returns the number of requests made. */
function answers(list: (Response | Error)[]): () => number {
  let n = 0;
  globalThis.fetch = (async () => {
    const a = list[n++];
    if (!a) throw new Error("asked too often");
    if (a instanceof Error) throw a;
    return a;
  }) as typeof fetch;
  return () => n;
}

test("a lost connection or a 5xx is asked for once more", async () => {
  let asked = answers([new Error("socket closed"), new Response('{"a":1}')]);
  assert.deepEqual(await getJson("https://x.test", {}, 0), { a: 1 });
  assert.equal(asked(), 2);
  asked = answers([new Response("busy", { status: 503 }), new Response('{"a":2}')]);
  assert.deepEqual(await getJson("https://x.test", {}, 0), { a: 2 });
  assert.equal(asked(), 2);
});

test("a second failure is reported, not asked for again", async () => {
  const asked = answers([new Response("busy", { status: 503 }), new Response("still busy", { status: 502 })]);
  await assert.rejects(getJson("https://x.test", {}, 0), /502 still busy/);
  assert.equal(asked(), 2);
});

test("a refusal or a rate limit is final, and a POST is never sent twice", async () => {
  for (const status of [401, 429]) {
    const asked = answers([new Response("no", { status })]);
    await assert.rejects(getJson("https://x.test", {}, 0), new RegExp(`${status} no`));
    assert.equal(asked(), 1);
  }
  const asked = answers([new Error("socket closed")]);
  await assert.rejects(getJson("https://x.test", { method: "POST" }, 0), /socket closed/);
  assert.equal(asked(), 1);
});
