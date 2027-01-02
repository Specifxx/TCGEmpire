import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  MIN_AGE_DAYS,
  STARTER_TOKEN_PREFIX,
  STARTER_TTL_MS,
  buildStarterEmail,
  pickProducts,
  signStarter,
  starterAudience,
  starterCounterKey,
  starterTapKey,
  STARTER_COUNTER_PREFIX,
  starterLink,
  starterRegionOf,
  starterSiteOf,
  verifyStarter,
  type StarterUserRow,
} from "../src/lib/watch-starter";
import { MARKETING_ALLOWED } from "../src/lib/email";

// "Pick one to watch" (owner, 2026-12-11; lib/watch-starter.ts): one email to accounts that watch nothing.

const NOW = new Date("2026-12-11T00:00:00Z");
const day = 86_400_000;
const row = (over: Partial<StarterUserRow>): StarterUserRow => ({
  id: "u1",
  email: "a@example.com",
  displayName: "Sam Lee",
  isAdmin: false,
  emailVerified: new Date(NOW.getTime() - 20 * day),
  signupSource: null,
  preferredCountry: "AU",
  createdAt: new Date(NOW.getTime() - 20 * day),
  ...over,
});
const none = () => new Set<string>();
const opts = (o: Partial<Parameters<typeof starterAudience>[1]> = {}) => ({
  sent: none(),
  optedOut: none(),
  watchingIds: none(),
  watchingEmails: none(),
  isSeed: () => false,
  now: NOW.getTime(),
  ...o,
});

test("the campaign is let through the marketing gate", () => {
  assert.ok(MARKETING_ALLOWED.has("watch-starter"), "back since 2027-01-02 (Bill: email to retain users), one per account");
});

test("site of an account: no prefix is RiftCompare, a served sister is itself, anything else is left alone", () => {
  assert.equal(starterSiteOf(null), "rift");
  assert.equal(starterSiteOf("giveaway"), "rift");
  assert.equal(starterSiteOf("sister:dex:corner"), "dex");
  assert.equal(starterSiteOf("sister:mtg"), "mtg");
  assert.equal(starterSiteOf("sister:op"), null);
  assert.equal(starterSiteOf("sister:figure"), null);
  assert.equal(starterSiteOf("sister:ygo"), null);
  assert.equal(starterRegionOf("rift", "uk"), "UK");
  assert.equal(starterRegionOf("rift", "NZ"), "US");
  assert.equal(starterRegionOf("dex", "NZ"), "NZ");
});

test("audience: only verified, old enough, not opted out, never sent, watching nothing; deduped by address", () => {
  const rows = [
    row({ id: "ok", email: "ok@example.com" }),
    row({ id: "dup", email: "OK@example.com", createdAt: new Date(NOW.getTime() - 30 * day) }),
    row({ id: "new", email: "new@example.com", createdAt: new Date(NOW.getTime() - (MIN_AGE_DAYS - 1) * day) }),
    row({ id: "unv", email: "unv@example.com", emailVerified: null }),
    row({ id: "out", email: "out@example.com" }),
    row({ id: "sent", email: "sent@example.com" }),
    row({ id: "w1", email: "w1@example.com" }),
    row({ id: "w2", email: "w2@example.com" }),
    row({ id: "adm", email: "adm@example.com", isAdmin: true }),
    row({ id: "seed", email: "seed@example.com" }),
    row({ id: "op", email: "op@example.com", signupSource: "sister:op" }),
    row({ id: "dex", email: "dex@example.com", signupSource: "sister:dex:home", preferredCountry: "UK" }),
  ];
  const a = starterAudience(
    rows,
    opts({
      optedOut: new Set(["out@example.com"]),
      sent: new Set([starterCounterKey("sent")]),
      watchingIds: new Set(["w1"]),
      watchingEmails: new Set(["w2@example.com"]),
      isSeed: (e) => e.startsWith("seed@"),
    }),
  );
  assert.deepEqual(
    a.pending.map((p) => p.user.id).sort(),
    ["dex", "ok"],
  );
  assert.equal(a.tooNew, 1);
  assert.equal(a.unverified, 1);
  assert.equal(a.optedOut, 1);
  assert.equal(a.alreadySent, 1);
  assert.equal(a.watching, 2);
  assert.equal(a.unsupported, 1);
  assert.deepEqual(a.bySite, { rift: 1, dex: 1 });
  assert.equal(a.pending.find((p) => p.user.id === "dex")?.region, "UK");
});

test("picks: most clicked this week first, priced in the region, never an unclicked product", () => {
  const cands = [
    { id: "a", name: "Alpha Box", path: "/{r}/p/alpha-box", prices: { US: 10000 } },
    { id: "b", name: "Beta Box", path: "/{r}/p/beta-box", prices: { US: 9000, UK: 8000 } },
    { id: "c", name: "Gamma Box", path: "/{r}/p/gamma-box", prices: { UK: 7000 } },
    { id: "d", name: "Delta Box", path: "/{r}/p/delta-box", prices: { US: 5000 } },
  ];
  const demand: Record<string, [number, number]> = { "alpha-box": [50, 2], "beta-box": [10, 9], "gamma-box": [99, 99] };
  const us = pickProducts(cands, demand, "US");
  assert.deepEqual(
    us.map((p) => p.id),
    ["b", "a"],
  );
  assert.ok(!us[0]!.path.includes("{r}"));
  assert.equal(us[0]!.priceCents, 9000);
  assert.deepEqual(pickProducts(cands, {}, "US"), []);
});

test("the signed link round-trips, and refuses tampering, expiry and a foreign site", () => {
  const t = signStarter({ userId: "u1", site: "dex", productId: "123", region: "US", priceCents: 4999 }, NOW);
  assert.ok(t.startsWith(STARTER_TOKEN_PREFIX));
  const c = verifyStarter(t, NOW);
  assert.equal(c?.userId, "u1");
  assert.equal(c?.site, "dex");
  assert.equal(c?.priceCents, 4999);
  assert.equal(verifyStarter(t, new Date(NOW.getTime() + STARTER_TTL_MS + 60_000)), null);
  const [p, s] = t.slice(STARTER_TOKEN_PREFIX.length).split(".");
  const forged = Buffer.from(JSON.stringify(["u2", "dex", "123", "US", 4999, 9e9])).toString("base64url");
  assert.equal(verifyStarter(`${STARTER_TOKEN_PREFIX}${forged}.${s}`, NOW), null);
  assert.equal(verifyStarter(`${STARTER_TOKEN_PREFIX}${p}.${s}x`, NOW), null);
  assert.equal(verifyStarter("plain-address-token", NOW), null);
  assert.throws(() => signStarter({ userId: "u1", site: "dex", productId: "1\n2", region: "US", priceCents: 1 }, NOW));
  assert.ok(starterLink("dex", t).startsWith("https://dexcompare.io/account-service/alerts/confirm?t="));
  assert.ok(starterLink("rift", t).includes("/api/watch-starter?t="));
});

test("the email: three Watch buttons, an unsubscribe link, no eBay link, and a sister email never names RiftCompare", () => {
  const picks = [1, 2, 3].map((i) => ({ id: String(i), name: `Box <${i}>`, path: `/us/p/box-${i}`, priceCents: 1000 * i, watchUrl: `https://dexcompare.io/account-service/alerts/confirm?t=ws1.x${i}` }));
  const e = buildStarterEmail({ site: "dex", region: "US", displayName: "Sam Lee", picks, unsubUrl: "https://example.com/unsub" });
  assert.equal(e.subject, "Pick one to watch on DexCompare");
  assert.equal((e.html.match(/>Watch<\/a>/g) ?? []).length, 3);
  assert.ok(e.html.includes("https://example.com/unsub"));
  assert.ok(e.text.includes("https://example.com/unsub"));
  assert.ok(e.html.includes("Box &lt;1&gt;"));
  assert.ok(!/ebay/i.test(e.html + e.text));
  assert.ok(!/riftcompare/i.test(e.html + e.text));
  assert.ok(e.html.includes("utm_campaign=watch-starter"));
  assert.ok(e.html.startsWith("<!doctype html>"));
  const rift = buildStarterEmail({ site: "rift", region: "AU", displayName: "a@b.com", picks, unsubUrl: "https://x/u" });
  assert.ok(rift.html.includes("Hi,"));
});

test("the sister confirm route hands ws1 tokens to the starter pages before its 100-character address lookup", () => {
  const src = readFileSync(join(__dirname, "../src/app/api/sister-alerts/confirm/route.ts"), "utf8");
  const get = src.indexOf("starterGet(req)");
  const post = src.indexOf('starterPost(req, "sister", token)');
  assert.ok(get > 0 && post > 0);
  assert.ok(get < src.indexOf("const a = await lookup(token);"));
  const pages = readFileSync(join(__dirname, "../src/lib/watch-starter-pages.ts"), "utf8");
  // A GET never writes: only starterPost touches the database.
  const getBody = pages.slice(pages.indexOf("export function starterGet"), pages.indexOf("export async function starterPost"));
  assert.ok(!/prisma\./.test(getBody));
});

test("a Watch tap is counted once per account under its own prefix, never mistaken for a sent row", () => {
  assert.equal(starterTapKey("u1"), "wsw:u1");
  assert.ok(!starterTapKey("u1").startsWith(STARTER_COUNTER_PREFIX));
  const pages = readFileSync(join(__dirname, "../src/lib/watch-starter-pages.ts"), "utf8");
  // both the Rift and the sister success paths count the tap, after the watch is set
  assert.equal((pages.match(/await countTap\(user\.id\)/g) ?? []).length, 2);
  assert.match(pages, /update: \{\}/);
  const server = readFileSync(join(__dirname, "../src/lib/watch-starter-server.ts"), "utf8");
  assert.match(server, /tapped,/);
  assert.match(server, /sentNowWatching,/);
});
