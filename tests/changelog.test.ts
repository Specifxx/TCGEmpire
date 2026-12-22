import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHANGES, changeDate } from "../src/lib/changelog";

test("changelog: newest first, real dates, plain text", () => {
  assert.ok(CHANGES.length > 0);
  for (let i = 0; i < CHANGES.length; i++) {
    assert.match(CHANGES[i].date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!Number.isNaN(Date.parse(CHANGES[i].date)));
    if (i > 0) assert.ok(CHANGES[i - 1].date >= CHANGES[i].date, "newest first");
    assert.ok(CHANGES[i].what.length > 10);
  }
  assert.equal(changeDate("2026-12-21"), "21 Dec 2026");
});

test("changelog page: noindex, linked from /feedback, no request reads", () => {
  const page = readFileSync("src/app/changelog/page.tsx", "utf8");
  assert.match(page, /index: false/);
  assert.doesNotMatch(page, /cookies\(|headers\(|getCurrentUser|force-dynamic/);
  assert.match(readFileSync("src/app/feedback/page.tsx", "utf8"), /href="\/changelog"/);
});
