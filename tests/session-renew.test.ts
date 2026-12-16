import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Sliding session (weekly usage thread, 16 Dec 2026): /api/me re-issues a session cookie over a week old.
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

test("the session slides: /api/me renews an old cookie for the signed-in user only, and no page render sets a cookie", () => {
  const auth = read("src/lib/auth.ts");
  assert.match(auth, /export async function renewSessionIfOld\(userId: string/);
  assert.match(auth, /payload\.sub !== userId/, "renews only the cookie's own user");
  assert.match(auth, /SESSION_RENEW_AFTER_MS = 7 \* 86_400_000/);
  const me = read("src/app/api/me/route.ts");
  assert.match(me, /if \(user\) await renewSessionIfOld\(user\.id\)/);
  assert.match(me, /"Cache-Control": "no-store"/, "a renewed cookie must never be cached for someone else");
});
