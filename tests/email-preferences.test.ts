import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeEmail } from "../src/lib/email-preferences";
import { withListUnsubscribe } from "../src/lib/email";

// Unsubscribe options (owner, 2026-11-30; Spam Act 2003 and CAN-SPAM).
test("normalizeEmail lowercases and refuses junk", () => {
  assert.equal(normalizeEmail("  DL@Gmail.com "), "dl@gmail.com");
  assert.equal(normalizeEmail("nope"), null);
  assert.equal(normalizeEmail(7), null);
});

test("a marketing send needs a List-Unsubscribe header or an https unsubUrl; anything else is refused", () => {
  assert.equal(withListUnsubscribe({ marketing: true }), null);
  assert.equal(withListUnsubscribe({ marketing: true, unsubUrl: "http://x.test/u" }), null);
  const a = withListUnsubscribe({ marketing: true, unsubUrl: "https://riftcompare.com/u?t=1" });
  assert.equal(a?.headers?.["List-Unsubscribe"], "<https://riftcompare.com/u?t=1>");
  const own = { marketing: true, headers: { "list-unsubscribe": "<https://x.test>" } };
  assert.equal(withListUnsubscribe(own), own);
  const plain = { text: "t" };
  assert.equal(withListUnsubscribe(plain), plain); // transactional mail is untouched
});

test("every marketing call site in email.ts passes an unsubscribe", () => {
  const src = readFileSync("src/lib/email.ts", "utf8");
  for (const line of src.split("\n")) {
    if (/marketing: true/.test(line) && /send(Email|EmailBrevo)\(/.test(line)) assert.match(line, /unsubUrl|headers|extras/, line.trim());
  }
});

test("admin route is gated; member route is same-site and own-address only", () => {
  const admin = readFileSync("src/app/api/admin/unsubscribe-email/route.ts", "utf8");
  assert.match(admin, /me\?\.isAdmin/);
  const me = readFileSync("src/app/api/account/email-prefs/route.ts", "utf8");
  assert.match(me, /sameSite\(req\)/);
  assert.doesNotMatch(me, /body\??\.email/);
});
