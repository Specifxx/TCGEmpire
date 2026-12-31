import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { signSisterSignIn, signInSite } from "../src/lib/sister-sign-in";
import { maskEmail, SISTER_PREMIUM_SITES, premiumSite, premiumSiteForOrigin, premiumCors, signPremiumSession, verifyPremiumSession } from "../src/lib/sister-premium";
import { SISTER_ALERT_SITES } from "../src/lib/sister-alerts/sites";
import { evaluateAlert, isRestockTarget, RESTOCK_TARGET_CENTS } from "../src/lib/sister-alerts/evaluate";
import { buildAlertEmail, buildConfirmEmail } from "../src/lib/sister-alerts/email";

// DexCompare Premium is a RiftCompare Premium account (2026-11-10).
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

test("only DexCompare's exact https origin may ask", () => {
  assert.equal(premiumSiteForOrigin("https://dexcompare.io")?.key, "dex");
  assert.equal(premiumSiteForOrigin("https://dexcompare.app")?.key, "dex");
  for (const o of [null, "http://dexcompare.app", "https://dexcompare.io:8443", "https://dexcompare.io.evil.com", "https://mtgcompare.app.evil.com", "https://riftcompare.com"]) {
    assert.equal(premiumSiteForOrigin(o), null, String(o));
  }
  assert.equal(premiumCors("https://evil.com")["Access-Control-Allow-Origin"], undefined);
  assert.equal(premiumCors("https://dexcompare.io")["Access-Control-Allow-Origin"], "https://dexcompare.io");
  assert.deepEqual(SISTER_PREMIUM_SITES.map((s) => s.key), ["dex", "mtg", "tcgprices", "gundam", "ygo", "scent", "kaeyoung", "lorcana", "cyberpunk", "wax", "ce", "brick", "fab", "swu", "figure", "wargame", "cam", "trd", "rtb"]);
  assert.equal(premiumSiteForOrigin("https://brickcompare.app")?.key, "brick");
  assert.equal(premiumSiteForOrigin("https://www.gundamcompare.com")?.key, "gundam");
  assert.equal(premiumSiteForOrigin("https://tcgprices.app")?.key, "tcgprices");
  assert.equal(premiumSiteForOrigin("https://mtgcompare.app")?.key, "mtg");
});

test("every shared-alert site is a premium site too, so none ships a sign-in that is refused (WargameCompare, 2026-12-31)", () => {
  const premium = new Set(SISTER_PREMIUM_SITES.map((s) => s.key));
  // BandaiCompare is merged into TCG Prices: it has no pages left to sign in on.
  assert.deepEqual(SISTER_ALERT_SITES.map((s) => s.key as string).filter((k) => !premium.has(k)), ["bandai"]);
  for (const o of ["https://wargamecompare.com", "https://www.wargamecompare.com"]) assert.equal(premiumCors(o)["Access-Control-Allow-Origin"], o);
});

test("a premium session verifies for its own site and address only; a sign-in link never stands in", async () => {
  const dex = premiumSite("dex")!;
  const token = await signPremiumSession(dex, "a@b.co");
  assert.equal(await verifyPremiumSession(token, dex), "a@b.co");
  assert.equal(await verifyPremiumSession(token, premiumSite("mtg")!), null, "a Dex token never works on MTG");
  assert.equal(await verifyPremiumSession(token + "x", dex), null);
  assert.equal(await verifyPremiumSession(undefined, dex), null);
  // an OP sign-in link (no `use` claim) is refused, even re-audienced
  const link = await signSisterSignIn(signInSite("opcompare")!, "a@b.co");
  assert.equal(await verifyPremiumSession(link, dex), null);
  assert.equal(await verifyPremiumSession(link, { key: "o", name: "o", url: "https://opcompare.app" }), null);
});

const base = { targetCents: RESTOCK_TARGET_CENTS, lastNotifiedCents: null, lastNotifiedAt: null, missingSince: null, createdAt: new Date("2026-11-01") };
const now = new Date("2026-11-10");

test("a back-in-stock watch fires on the first price, then waits, re-arms when sold out, never fires on a drop", () => {
  assert.equal(isRestockTarget(RESTOCK_TARGET_CENTS), true);
  assert.equal(isRestockTarget(5000), false);
  assert.deepEqual(evaluateAlert(base, 12900, now), { kind: "fire", priceCents: 12900 });
  const sent = { ...base, lastNotifiedCents: 12900, lastNotifiedAt: new Date("2026-11-02") };
  assert.equal(evaluateAlert(sent, 9000, now).kind, "hold", "a lower price is not a restock");
  const out = evaluateAlert(sent, null, now);
  assert.equal(out.kind, "hold");
  assert.equal(out.kind === "hold" && out.rearm, true);
  assert.equal(evaluateAlert(base, null, now).kind, "hold");
  // sold out for over 90 days does not remove a restock watch
  assert.equal(evaluateAlert({ ...base, missingSince: new Date("2026-06-01") }, null, now).kind, "hold");
  // an ordinary price alert still expires then
  assert.equal(evaluateAlert({ ...base, targetCents: 5000, missingSince: new Date("2026-06-01") }, null, now).kind, "expire");
});

test("the restock email says back in stock, not price drop", () => {
  const row = { id: "1", site: "dex", name: "Delta Reign Booster Box", path: "/us/p/x", region: "US" as const, priceCents: 14999, targetCents: RESTOCK_TARGET_CENTS, restock: true };
  const m = buildAlertEmail("dex", [row], "tok", null);
  assert.match(m.subject, /^Back in stock: Delta Reign Booster Box from US\$149\.99/);
  assert.doesNotMatch(m.html + m.text, /your alert:/);
  const p = buildAlertEmail("dex", [{ ...row, restock: false, targetCents: 15000 }], "tok", null);
  assert.match(p.subject, /^Price drop:/);
});

test("the status route masks the address", () => {
  assert.equal(maskEmail("bill@gmail.com"), "bi**@gmail.com");
});

test("the signup route takes a member token, never trusts the form email for a member, and gates restock", () => {
  const s = read("src/app/api/sister-alerts/route.ts");
  assert.match(s, /verifyPremiumSession\(token, psite\)/);
  assert.match(s, /email = proven/);
  assert.match(s, /kind === "restock"/);
  assert.match(s, /status\.premium\) maxAlerts = MEMBER_MAX_ALERTS/);
});

test("the sign-in redirect fixes its destination and keeps the token in the fragment", () => {
  const s = read("src/app/sister-premium/[site]/route.ts");
  assert.match(s, /\$\{site\.url\}\/premium\/return#t=/);
  assert.doesNotMatch(s, /searchParams|return=|next=\$\{.*req/);
});

test("sign-in on the sister site: an email-link code is its own kind, for its own site, and never a session", async () => {
  const { signEmailLinkCode, verifyEmailLinkCode, signPremiumSession, verifyPremiumSession, premiumSite, emailLinkUrl, googleClientIdFor } = await import("../src/lib/sister-premium");
  const dex = premiumSite("dex")!;
  const code = await signEmailLinkCode(dex, "a@b.com");
  assert.equal(await verifyEmailLinkCode(code, dex), "a@b.com");
  assert.equal(await verifyPremiumSession(code, dex), null, "a link code is not a session");
  const sess = await signPremiumSession(dex, "a@b.com");
  assert.equal(await verifyEmailLinkCode(sess, dex), null, "a session is not a link code");
  assert.equal(await verifyEmailLinkCode(code, { ...dex, url: "https://evil.example" }), null);
  assert.match(emailLinkUrl(dex, code), /^https:\/\/dexcompare\.io\/account\/verify#c=/);
  assert.match(googleClientIdFor(dex, {}) ?? "", /^36388598689-.*\.apps\.googleusercontent\.com$/);
  assert.equal(googleClientIdFor(dex, { DEX_GOOGLE_CLIENT_ID: " abc.apps.googleusercontent.com " }), "abc.apps.googleusercontent.com");
});

test("a Google credential that is not a Google-signed token is refused", async () => {
  const { verifyGoogleCredential } = await import("../src/lib/sister-premium");
  assert.equal(await verifyGoogleCredential("x".repeat(200), "abc.apps.googleusercontent.com"), null);
  assert.equal(await verifyGoogleCredential(42, "abc"), null);
});

test("back in stock is free for everyone (owner, 2026-11-18): no Premium gate on kind restock", () => {
  const s = read("src/app/api/sister-alerts/route.ts");
  assert.doesNotMatch(s, /Back-in-stock alerts are for Premium/);
  assert.match(s, /if \(kind === "restock"\) targetCents = RESTOCK_TARGET_CENTS;/);
  const m = buildConfirmEmail("dex", "tok", RESTOCK_TARGET_CENTS, "US");
  assert.match(m.text, /back in stock/);
  assert.doesNotMatch(m.text, /or less/);
});

test("backing out restores the chosen plan on the same sister site", () => {
  const sub = read("src/app/api/sister-premium/checkout/route.ts");
  const pass = read("src/app/api/sister-premium/pass/route.ts");
  assert.ok(sub.includes('cancel: `${site.url}/premium?plan=${plan}`'));
  assert.ok(pass.includes('cancelUrl: `${site.url}/premium?plan=passes`'));
  for (const source of [sub, pass]) assert.ok(source.includes('`${site.url}/premium?welcome=1`'));
});

test("a sister session slides: a verified token over a week old is renewed by the status route, a fresh one is not", async () => {
  const { sessionNeedsRenewal, PREMIUM_RENEW_AFTER_DAYS } = await import("../src/lib/sister-premium");
  const dex = premiumSite("dex")!;
  const token = await signPremiumSession(dex, "a@b.co");
  assert.equal(sessionNeedsRenewal(token), false);
  assert.equal(sessionNeedsRenewal(token, Date.now() + (PREMIUM_RENEW_AFTER_DAYS + 1) * 86_400_000), true);
  assert.equal(sessionNeedsRenewal("not.a.token"), false);
  const s = read("src/app/api/sister-premium/status/route.ts");
  // Renewal happens only after verifyPremiumSession accepted the token, for the same site and address.
  assert.ok(s.indexOf("verifyPremiumSession(body?.token, site)") < s.indexOf("sessionNeedsRenewal("));
  assert.match(s, /signPremiumSession\(site, email\)/);
});

test("confirming an alert offers a free account only on the first confirm of an address with no account", () => {
  const s = read("src/app/api/sister-alerts/confirm/route.ts");
  assert.match(s, /const firstConfirm = !a\.confirmedAt;/);
  assert.match(s, /firstConfirm && psite && !hasAccount/);
  assert.match(s, /signEmailLinkCode\(psite, a\.email\.toLowerCase\(\)\)/, "the link is the ordinary 20-minute sign-in code");
  assert.ok(s.indexOf("<form method=\"post\">") < s.indexOf("signEmailLinkCode("), "the GET (mail scanners) never makes a sign-in link");
});
