import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HEARD_OPTIONS, isHeardFrom } from "../src/lib/heard-about";

const read = (p: string) => readFileSync(p, "utf8");

test("how-did-you-find-us: a friend is an answer; keys are fixed", () => {
  assert.ok(isHeardFrom("friend"));
  assert.ok(!isHeardFrom("anything"));
  assert.equal(new Set(HEARD_OPTIONS.map((o) => o.key)).size, HEARD_OPTIONS.length);
});

test("inline, optional, one event, nothing stored about the member", () => {
  const c = read("src/components/HeardAboutUs.tsx");
  assert.ok(c.includes('trackEvent("heard", { from })'));
  assert.ok(c.includes("Skip"));
  assert.ok(!/fetch\(|prisma|position:\s*fixed|fixed inset|<dialog/.test(c), "no request, no database, no pop-up");
  for (const p of ["src/app/dashboard/page.tsx", "src/app/profile/page.tsx"]) assert.ok(read(p).includes("<HeardAboutUs />"), p);
});
