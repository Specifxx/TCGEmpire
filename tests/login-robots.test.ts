import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// /login?next=<page> must stay crawlable so Google reads the login page's noindex. Blocked by "/*?", 627 of them sat in
// Google's index as "Indexed, though blocked by robots.txt" (Search Console, 3 Dec 2026).
test("robots.txt lets crawlers reach /login?next= so its noindex is seen", () => {
  const robots = fs.readFileSync("src/app/robots.ts", "utf8");
  assert.match(robots, /LOGIN_ALLOWS = \["\/login\?"\]/);
  assert.match(robots, /\.\.\.LOGIN_ALLOWS\]/);
  assert.match(fs.readFileSync("src/app/login/page.tsx", "utf8"), /robots:\s*\{\s*index:\s*false/);
});
