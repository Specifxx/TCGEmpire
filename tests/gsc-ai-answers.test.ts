import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROPERTIES, body, markdown, type SiteRead } from "../scripts/gsc-ai-answers";

const none = { clicks: 0, impressions: 0 };

test("the read asks for Google's AI answers, not ordinary search", () => {
  assert.equal(body("2026-12-02", "2026-12-29").scope, "generativeAi");
  assert.equal(new Set(PROPERTIES).size, PROPERTIES.length);
});

test("sites by showings, copies of one page on one line, and a site we could not read is never a zero", () => {
  const reads: SiteRead[] = [
    { host: "b.example", now: { clicks: 1, impressions: 10 }, before: none, pages: [] },
    {
      host: "a.example", now: { clicks: 4, impressions: 200 }, before: none,
      pages: [
        { keys: ["https://a.example/x"], clicks: 1, impressions: 60 },
        { keys: ["https://www.a.example/x"], clicks: 2, impressions: 50 },
        { keys: ["https://a.example/y"], clicks: 1, impressions: 90 },
      ],
    },
    { host: "c.example", now: none, before: none, pages: [], error: "HTTP 403" },
  ];
  const md = markdown(reads, "2026-12-02", "2026-12-29");
  assert.ok(md.indexOf("| a.example") < md.indexOf("| b.example"));
  assert.match(md, /- \/x: shown 110, 3 clicks \(2\.7%\)\n- \/y: shown 90/);
  assert.match(md, /Not read: c\.example \(HTTP 403\)/);
  assert.doesNotMatch(md, /\| c\.example/);
});

test("the weekly audit runs it, and it can never stop the audit", () => {
  const yml = readFileSync(".github/workflows/aeo-audit.yml", "utf8");
  assert.match(yml, /continue-on-error: true\n\s+env:\n\s+GSC_SA_KEY[^\n]+\n\s+run: [^\n]+gsc-ai-answers\.ts aeo-report\/summary\.md/);
});
