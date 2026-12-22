// The daily visitor-report triage (scripts/reports-triage.mjs): reads each site's
// own `reports` branch, flags what needs a look, and never quotes a note in the
// public issue it writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadSite, issueBody, flag, fold, groupKey, feedbackCounts, SITE_REPOS } from "../scripts/reports-triage.mjs";

const report = (o: Record<string, unknown>) => ({ v: 1, at: "2026-10-30T01:00:00Z", site: "riftcompare", kind: "wrong-price", page: "/card/x", product: "Jinx", store: "Shop", note: "secret words", ...o });

test("loadSite reads inbox/<site>/ on the site's reports branch only", async () => {
  const real = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = (async (url: string) => {
    seen.push(url);
    if (url.includes("/git/trees/reports")) {
      return Response.json({ tree: [
        { type: "blob", path: "inbox/riftcompare/2026-10-30/010000-wrong-price-a.json", sha: "a" },
        { type: "blob", path: "done/riftcompare/2026-10-29/010000-wrong-price-b.json", sha: "b" },
        { type: "blob", path: "README.md", sha: "c" },
      ] });
    }
    return Response.json({ content: Buffer.from(JSON.stringify(report({}))).toString("base64") });
  }) as typeof fetch;
  try {
    const r = (await loadSite("riftcompare"))!;
    assert.equal(r.length, 1);
    assert.equal(r[0].url, "https://github.com/Specifxx/TCGEmpire/blob/reports/inbox/riftcompare/2026-10-30/010000-wrong-price-a.json");
    assert.ok(seen.every((u) => u.includes("/repos/Specifxx/TCGEmpire/")));
    globalThis.fetch = (async () => new Response("", { status: 404 })) as typeof fetch;
    assert.equal(await loadSite("riftcompare"), null, "a missing branch is reported, not read as empty");
  } finally {
    globalThis.fetch = real;
  }
});

test("repeat wrong prices are flagged first and notes are never quoted", () => {
  const rs = [report({ url: "u1" }), report({ url: "u2" }), report({ kind: "suggest-store", store: "New", url: "u3" })];
  const f = flag(rs, Date.parse("2026-10-31T00:00:00Z"));
  assert.equal(f[0].kind, "wrong-price");
  assert.match(f[0].why.join(), /reported 2 times/);
  const body = issueBody("riftcompare", rs);
  assert.ok(!body.includes("secret words"), "public issue: link the file, never quote the note");
  assert.match(body, /\[report\]\(u1\)/);
});

test("the triage knows the same eighteen sites as the writer", () => {
  const src = readFileSync("src/lib/reports-github.ts", "utf8");
  for (const [site, repo] of Object.entries(SITE_REPOS as Record<string, string>)) assert.ok(src.includes(`${site}: "${repo}"`), site);
  assert.equal(Object.keys(SITE_REPOS).length, 18);
});

test("a store owner's own request is flagged first and asks for a reply within two days", () => {
  const rs = [
    { v: 1, at: new Date().toISOString(), site: "lorcanacompare", kind: "suggest-store", store: "Shop A", storeUrl: "a.example", issue: null, note: null, url: "u1" },
    { v: 1, at: new Date().toISOString(), site: "lorcanacompare", kind: "suggest-store", store: "Shop B", storeUrl: "b.example", issue: "owner", note: "Store owner request. Platform: shopify.", url: "u2" },
  ];
  const f = flag(rs as never);
  assert.equal(f[0].store, "Shop B");
  assert.ok(f[0].attention);
  assert.match(f[0].why[0], /store owner asked.*two days/);
  assert.match(issueBody("lorcanacompare", rs as never), /Needs a look[\s\S]*Shop B/);
});

test("feedback is counted per site for the last 7 days from file names alone", () => {
  const paths = [
    "votes/x/2026-11-18/010101-up-ab12.json",
    "votes/x/2026-11-17/010101-down-ab12.json",
    "inbox/x/2026-11-18/010101-feedback-abc123.json",
    "done/x/2026-11-18/010101-feedback-abd123.json",
    "inbox/x/2026-11-18/010101-wrong-price-abe123.json",
    "votes/y/2026-11-18/010101-up-ab12.json",
    "votes/x/2026-10-01/010101-up-ab12.json",
  ];
  assert.deepEqual(feedbackCounts(paths, "x", Date.parse("2026-11-18T12:00:00Z")), { up: 1, down: 1, notes: 2, acted: 1 });
});

test("a feedback note always needs a look, and is never quoted", () => {
  const rs = [report({ kind: "feedback", issue: "idea", store: null, product: null, url: "u9" })];
  const f = flag(rs, Date.parse("2026-10-31T00:00:00Z"));
  assert.ok(f[0].attention);
  const body = issueBody("riftcompare", rs);
  assert.match(body, /\*\*Feedback\*\* \(idea\)/);
  assert.ok(!body.includes("secret words"));
});

test("the same shop and product reported twice is one line with both report links (Reddit feedback, 2026-12-21)", () => {
  const rs = [
    report({ url: "u1", key: "wrong-price|shop|jinx|us", ref: "AB12CD" }),
    report({ url: "u2", key: "wrong-price|shop|jinx|us", ref: "EF34GH", at: "2026-10-30T02:00:00Z" }),
    report({ url: "u3", key: "wrong-price|shop|vi|us", product: "Vi" }),
  ];
  const f = flag(rs, Date.parse("2026-10-31T00:00:00Z"));
  assert.equal(fold(f).length, 2);
  const body = issueBody("riftcompare", rs);
  assert.equal((body.match(/\*\*Jinx\*\*/g) ?? []).length, 1, "one line for the repeat");
  assert.match(body, /\[report\]\(u\d\) · \[2\]\(u\d\)/);
  assert.match(body, /ref (AB12CD, EF34GH|EF34GH, AB12CD)/);
  assert.match(body, /reported 2 times/);
});

test("older reports without a key still group: product + store, or the suggested store's host", () => {
  assert.equal(groupKey({ kind: "wrong-price", product: "Jinx ", store: "Shop" }), groupKey({ kind: "wrong-price", product: "jinx", store: "shop" }));
  assert.equal(groupKey({ kind: "suggest-store", storeUrl: "https://www.a.example/x" }), groupKey({ kind: "suggest-store", storeUrl: "a.example" }));
  assert.notEqual(groupKey({ kind: "feedback", url: "a" }), groupKey({ kind: "feedback", url: "b" }));
});
