// Address-bar search: /opensearch.xml and the layout's <link rel="search"> (2026-12-18).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openSearchTemplate, openSearchXml } from "../src/lib/opensearch";
import { OPENSEARCH } from "../src/lib/opensearch-site";

test("the description names the site's own results page, tagged for counting", () => {
  const xml = openSearchXml(OPENSEARCH);
  assert.match(xml, /<OpenSearchDescription xmlns="http:\/\/a9\.com\/-\/spec\/opensearch\/1\.1\/"/);
  assert.ok(OPENSEARCH.name.length <= 16, "ShortName is at most 16 characters");
  assert.ok(OPENSEARCH.path.includes("{searchTerms}"));
  assert.ok(openSearchTemplate(OPENSEARCH).startsWith(OPENSEARCH.origin + "/"));
  assert.match(openSearchTemplate(OPENSEARCH), /utm_source=browser-search$/);
  assert.ok(!/&(?!amp;|lt;|gt;|quot;)/.test(xml), "every & is escaped");
});

test("the root layout names it and the route is static", () => {
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /rel="search"[^>]*type="application\/opensearchdescription\+xml"[^>]*href="\/opensearch\.xml"/);
  const route = readFileSync("src/app/opensearch.xml/route.ts", "utf8");
  assert.match(route, /force-static/);
  assert.doesNotMatch(route, /headers\(\)|cookies\(\)|searchParams/);
});
