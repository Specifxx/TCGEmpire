import "./helpers/trial-on";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { silverRisen } from "../src/lib/plans";
import { brevoPayload, buildPremiumOfferEmail, feedbackStarLinks, premiumEmailFeedbackUrl, premiumEmailGoldTools, premiumEmailToolLinks, premiumOfferSubject, priceDropLinks, PRICE_DROP_CAMPAIGN, PRICE_DROP_SRC, type PremiumEmailDeal, type PremiumOfferEmailOpts } from "../src/lib/email";
import {
  DEFAULT_BATCH,
  PREMIUM_OFFER_CAP,
  announcementUnsubUrls,
  premiumOfferArm,
  premiumOfferArmRead,
  priceDropAudience,
  runPremiumOfferBlast,
  type PriceDropDeps,
  type PriceDropUserRow,
} from "../src/lib/premium-offer";
import {
  PLUS_ANNUAL_AMOUNT,
  PLUS_PRICE_AMOUNT,
  PREMIUM_ANNUAL_AMOUNT,
  PREMIUM_PRICE_AMOUNT,
  annualSavingPct,
  premiumEffectiveMonthly,
} from "../src/lib/site";
import { premiumPriceIncreaseAnnounced } from "../src/lib/site";
import { DIAMOND_PRICE, GOLD_PRICE, GOLD_TOOLS, usd } from "../src/lib/plans";
import { isPremiumClickSource, isPremiumSurface } from "../src/lib/premium-surface";
import { parseStartSrc } from "../src/lib/premium-start";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// ─────────────────────────────────────────────────────────────────────────────
// The one-off PRICE-DROP announcement (2026-09-27) — the "month on us" offer's
// machinery, repurposed. See lib/premium-offer.ts. DB-free: the audience is a
// pure function and the run takes injectable deps, so the real loop (dry run,
// stamping, resumability) is exercised here with fakes.
// ─────────────────────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const future = () => new Date(Date.now() + 30 * DAY);
const past = () => new Date(Date.now() - 30 * DAY);

function user(id: string, over: Partial<PriceDropUserRow> = {}): PriceDropUserRow {
  return {
    id,
    email: `${id}@example.com`,
    displayName: id,
    isAdmin: false,
    premiumUntil: null,
    premiumTier: null,
    premiumTierFloor: null,
    priceDropEmailSentAt: null,
    ...over,
  };
}

const ROWS: PriceDropUserRow[] = [
  user("never-paid"),
  user("lapsed", { premiumUntil: past(), premiumTier: "premium" }),
  user("cancelled-trialist", { premiumUntil: past(), premiumTier: "plus" }),
  user("paying-plus", { premiumUntil: future(), premiumTier: "plus" }),
  user("paying-premium", { premiumUntil: future(), premiumTier: "premium" }),
  user("floor-premium", { premiumUntil: future(), premiumTier: "plus", premiumTierFloor: "premium" }),
  user("admin", { isAdmin: true }),
  user("seed", { email: "persona@tcgempire.au" }),
  user("seed2", { email: "test@test.com" }),
  user("opted-out"),
  user("stamped", { priceDropEmailSentAt: new Date() }),
  // The OLD campaign's stamp is a different column and never read: an account
  // the "month on us" offer reached is still in this audience.
  user("got-old-offer"),
  user("dupe", { email: "Never-Paid@Example.com " }),
];
const OPTED_OUT = new Set(["opted-out@example.com"]);

test("the audience: not paying, not admin, not seed, not opted out; lapsed and never-paid included", () => {
  const a = priceDropAudience(ROWS, OPTED_OUT);
  const ids = a.audience.map((r) => r.id).sort();
  assert.deepEqual(ids, ["cancelled-trialist", "got-old-offer", "lapsed", "never-paid", "stamped"]);
  assert.equal(a.paying, 3, "active Plus, active Premium and a floor-raised account are paying");
  assert.equal(a.admins, 1);
  assert.equal(a.seeds, 2);
  assert.equal(a.suppressed, 1);
  assert.deepEqual(a.pending.map((r) => r.id).sort(), ["cancelled-trialist", "got-old-offer", "lapsed", "never-paid"], "the stamped account is not pending");
  assert.ok(!a.audience.some((r) => r.id === "dupe"), "deduped by lowercased, trimmed email");
});

test("a hand-picked selection narrows but never widens, and re-send needs a named selection", () => {
  const picked = priceDropAudience(ROWS, OPTED_OUT, { only: new Set(["paying-plus", "admin", "opted-out", "never-paid", "stamped"]) });
  assert.deepEqual(picked.pending.map((r) => r.id), ["never-paid"]);
  const resendNamed = priceDropAudience(ROWS, OPTED_OUT, { only: new Set(["stamped"]), resend: true });
  assert.deepEqual(resendNamed.pending.map((r) => r.id), ["stamped"]);
  const resendAll = priceDropAudience(ROWS, OPTED_OUT, { resend: true });
  assert.ok(!resendAll.pending.some((r) => r.id === "stamped"), "resend without userIds is inert — never a second blast to everyone");
});

function fakeDeps(rows: PriceDropUserRow[], optedOut = OPTED_OUT) {
  const sent: { to: string; opts: PremiumOfferEmailOpts }[] = [];
  const stamped: string[] = [];
  const tokens: string[] = [];
  let failFor: string | null = null;
  const deps: PriceDropDeps = {
    loadUsers: async () => rows.map((r) => ({ ...r, priceDropEmailSentAt: stamped.includes(r.id) ? new Date() : r.priceDropEmailSentAt })),
    loadOptedOut: async () => optedOut,
    optOutToken: async (email) => {
      tokens.push(email);
      return `tok-${email}`;
    },
    send: async (to, opts) => {
      if (to === failFor) return false;
      sent.push({ to, opts });
      return true;
    },
    stamp: async (id) => {
      stamped.push(id);
    },
    providerConfigured: () => true,
    lastError: () => "Brevo 500: boom",
    sleep: async () => {},
  };
  return { deps, sent, stamped, tokens, failOn: (to: string) => (failFor = to) };
}

test("a dry run sends nothing, mints nothing, stamps nothing — and reports the reach", async () => {
  const f = fakeDeps(ROWS);
  const r = await runPremiumOfferBlast({ dryRun: true }, f.deps);
  assert.equal(r.ok, true);
  assert.equal(r.sent, 0);
  assert.equal(f.sent.length, 0);
  assert.equal(f.stamped.length, 0);
  assert.equal(f.tokens.length, 0, "no opt-out row is written on a dry run");
  assert.equal(r.audienceSize, 5);
  assert.equal(r.alreadySent, 1);
  assert.equal(r.pending, 4);
  assert.equal(r.remaining, 4);
  assert.equal(r.suppressed, 1);
  assert.equal(r.paying, 3);
});

test("a live run is idempotent and resumable: stamped on success only, a re-run sends only what is left", async () => {
  const f = fakeDeps(ROWS);
  f.failOn("lapsed@example.com");
  const first = await runPremiumOfferBlast({ dryRun: false, limit: 3 }, f.deps);
  assert.equal(first.sent, 2);
  assert.equal(first.failed, 1);
  assert.deepEqual(first.errors, ["Brevo 500: boom"], "a failure says why");
  assert.equal(f.stamped.length, 2, "the failed send is not stamped, so it is retried");
  assert.ok(!f.stamped.includes("lapsed"));
  assert.equal(first.remaining, 2);
  // Each email carries its own opt-out links, minted before the send.
  for (const s of f.sent) {
    assert.equal(s.opts.unsubUrl, announcementUnsubUrls(`tok-${s.to}`).unsubUrl);
    assert.match(s.opts.oneClickUrl ?? "", /\/api\/announcements\/unsubscribe\?token=/);
  }

  f.failOn("nobody");
  const second = await runPremiumOfferBlast({ dryRun: false }, f.deps);
  assert.equal(second.pending, 2);
  assert.equal(second.sent, 2);
  assert.equal(second.remaining, 0);
  const third = await runPremiumOfferBlast({ dryRun: false }, f.deps);
  assert.equal(third.sent, 0, "nothing is ever sent twice");
  assert.equal(new Set(f.sent.map((s) => s.to)).size, f.sent.length);
  assert.ok(!f.sent.some((s) => /paying|admin|tcgempire|test@test|opted-out/.test(s.to)));
});

test("a live run refuses without a configured provider, and the default batch stays under Brevo's daily cap", async () => {
  const f = fakeDeps(ROWS);
  const r = await runPremiumOfferBlast({ dryRun: false }, { ...f.deps, providerConfigured: () => false });
  assert.equal(r.ok, false);
  assert.match(r.error ?? "", /BREVO_API_KEY/);
  assert.equal(f.sent.length, 0);
  assert.ok(DEFAULT_BATCH > 0 && DEFAULT_BATCH <= 300);
  const many = Array.from({ length: DEFAULT_BATCH + 10 }, (_, i) => user(`u${i}`));
  const g = fakeDeps(many, new Set());
  const run = await runPremiumOfferBlast({ dryRun: false }, g.deps);
  assert.equal(run.sent, DEFAULT_BATCH);
  assert.equal(run.remaining, 10);
});

test("the campaign has a hard end: newest first, never past PREMIUM_OFFER_CAP in all, a re-send included", async () => {
  assert.equal(PREMIUM_OFFER_CAP, 600);
  const many = Array.from({ length: PREMIUM_OFFER_CAP + 50 }, (_, i) => user(`u${i}`, i < 5 ? { priceDropEmailSentAt: new Date("2026-11-22T06:00:00Z") } : {}));
  const f = fakeDeps(many, new Set(["u3@example.com"]));
  const dry = await runPremiumOfferBlast({ dryRun: true, limit: 100 }, f.deps);
  assert.equal(dry.room, PREMIUM_OFFER_CAP, "November's stamps belong to the last email and take no room");
  const first = await runPremiumOfferBlast({ dryRun: false, limit: PREMIUM_OFFER_CAP + 200 }, f.deps);
  assert.equal(first.sent, PREMIUM_OFFER_CAP);
  assert.equal(first.room, 0);
  assert.deepEqual(f.sent.map((s) => s.to), many.filter((u) => u.id !== "u3").slice(0, PREMIUM_OFFER_CAP).map((u) => u.email), "the newest who can be emailed");
  for (const again of [{ limit: 100 }, { userIds: [`u${PREMIUM_OFFER_CAP + 49}`] }, { userIds: ["u0"], resend: true }]) {
    assert.equal((await runPremiumOfferBlast({ dryRun: false, ...again }, f.deps)).sent, 0);
  }
  assert.equal(f.sent.length, PREMIUM_OFFER_CAP);
});

test("only members seen in the last 30 days, and none who had another marketing email this week (Bill, 2027-01-02)", async () => {
  const seen = (days: number) => ({ createdAt: new Date(Date.now() - 200 * DAY), lastActiveAt: new Date(Date.now() - days * DAY) });
  const f = fakeDeps([user("here", seen(3)), user("had-one", seen(3)), user("quiet", seen(45)), user("gone", seen(120)), user("bounces", seen(1))]);
  const given: string[] = [];
  f.failOn("bounces@example.com");
  const deps: PriceDropDeps = { ...f.deps, claim: async (email) => (email.startsWith("had-one") ? null : async () => void given.push(email)) };
  const r = await runPremiumOfferBlast({ dryRun: false }, deps);
  assert.deepEqual(f.sent.map((s) => s.to), ["here@example.com"]);
  assert.equal(r.quiet, 2);
  assert.equal(r.tooSoon, 1);
  assert.deepEqual(given, ["bounces@example.com"], "a failed send gives the week's slot back");
});

test("the stop rule: with spam reports or opt-outs too high, nobody is emailed", async () => {
  const f = fakeDeps(ROWS);
  const r = await runPremiumOfferBlast({ dryRun: false }, { ...f.deps, stop: async () => "too many opt-outs" });
  assert.equal(r.ok, false);
  assert.match(r.error!, /too many opt-outs/);
  assert.equal(f.sent.length, 0);
});

test("opt-outs that cannot be read stop the run: nobody is emailed", async () => {
  const f = fakeDeps(ROWS);
  await assert.rejects(runPremiumOfferBlast({ dryRun: false }, { ...f.deps, loadOptedOut: async () => { throw new Error("db down"); } }));
  assert.equal(f.sent.length, 0);
  const lib = read("src/lib/premium-offer.ts");
  const at = lib.indexOf("loadOptedOut: async () =>");
  assert.doesNotMatch(lib.slice(at, lib.indexOf("optOutToken:", at)), /\.catch\(/);
});

// ── The email ────────────────────────────────────────────────────────────────

const email = buildPremiumOfferEmail({
  displayName: "Bill Yang",
  unsubUrl: "https://riftcompare.com/announcements/unsubscribe?token=abc",
  oneClickUrl: "https://riftcompare.com/api/announcements/unsubscribe?token=abc",
});

test("the prices are the site's own constants ($5.99, $4.17 billed yearly; $7.79 and $5.42 from 1 March 2027)", () => {
  const risen = silverRisen();
  assert.equal(premiumEffectiveMonthly("premium"), risen ? "$5.42" : "$4.17");
  assert.equal(premiumEffectiveMonthly("plus"), "$2.00");
  assert.equal(annualSavingPct("premium"), 30, "the year against twelve months");
  assert.equal(annualSavingPct("plus"), 33);
  assert.equal(premiumOfferSubject(), "9 new Riftbound price tools in Premium");
  assert.equal(email.subject, premiumOfferSubject());
  for (const body of [email.html, email.text]) {
    for (const amount of [PREMIUM_PRICE_AMOUNT, PREMIUM_ANNUAL_AMOUNT]) {
      assert.ok(body.includes(amount), `must state ${amount}`);
    }
    assert.ok(body.includes(`${premiumEffectiveMonthly("premium")}/mo billed yearly (${PREMIUM_ANNUAL_AMOUNT} a year)`));
    // Plus is off sale since 2026-10-23 (PLUS_ON_SALE): the email sells Premium
    // alone and quotes no Plus price.
    for (const amount of [PLUS_PRICE_AMOUNT, PLUS_ANNUAL_AMOUNT]) {
      assert.ok(!body.includes(amount), `must not quote Plus's ${amount}`);
    }
    assert.doesNotMatch(body, /\bPlus\b/, "no Plus offer");
  }
  assert.doesNotMatch(email.preheader, /\bPlus\b/);
  // lib/email.ts types no price: every figure is interpolated.
  const src = read("src/lib/email.ts");
  const region = src.slice(src.indexOf("One-off price-drop announcement"), src.indexOf("export async function sendPremiumOfferEmail"));
  assert.doesNotMatch(region.replace(/^\s*\/\/.*$/gm, ""), /\$\d/, "no typed dollar amount in the template");
});

test("a yearly plan's per-month figure never appears without 'billed yearly'", () => {
  for (const body of [email.html, email.text]) {
    for (const eff of [premiumEffectiveMonthly("premium"), premiumEffectiveMonthly("gold"), premiumEffectiveMonthly("plus"), "$1.99"]) {
      let at = body.indexOf(eff);
      while (at >= 0) {
        assert.equal(body.slice(at, at + eff.length + "/mo billed yearly".length), `${eff}/mo billed yearly`, `${eff} must be followed by "/mo billed yearly"`);
        at = body.indexOf(eff, at + 1);
      }
    }
    assert.ok(!body.includes("$1.99"), "Plus yearly stayed $23.99, so $1.99 is never quoted");
  }
  assert.ok(!email.subject.includes(premiumEffectiveMonthly("premium")), "the subject quotes the monthly price, never a bare per-month-of-a-year figure");
});

test("the Premium subscribe links through /premium/start with tier, plan, src and the campaign, plus a compare link", () => {
  const links = priceDropLinks();
  // Plus's links still exist (re-enabling Plus is one line) but the email
  // carries none while Plus is off sale (2026-10-23).
  for (const url of [links.plusAnnual, links.plusMonthly]) {
    assert.ok(!email.html.includes(url) && !email.text.includes(url), "no Plus checkout link while Plus is off sale");
  }
  const expect = [
    [links.premiumAnnual, "premium", "annual"],
    [links.premiumMonthly, "premium", "monthly"],
    [links.goldAnnual, "gold", "annual"],
    [links.goldMonthly, "gold", "monthly"],
  ] as const;
  for (const [url, tier, plan] of expect) {
    const u = new URL(url);
    assert.equal(u.origin + u.pathname, "https://riftcompare.com/premium/start");
    assert.equal(u.searchParams.get("tier"), tier);
    assert.equal(u.searchParams.get("plan"), plan);
    assert.equal(u.searchParams.get("src"), "price-drop-email");
    assert.equal(u.searchParams.get("utm_campaign"), "premium-plans-2026-12");
    assert.equal(u.searchParams.get("utm_source"), "email");
    assert.ok(email.html.includes(url), `the html carries ${tier} ${plan}`);
    assert.ok(email.text.includes(url), `the text part carries ${tier} ${plan}`);
  }
  const compare = new URL(links.compare);
  assert.equal(compare.pathname, "/premium");
  assert.equal(compare.searchParams.get("src"), "price-drop-email");
  assert.ok(email.html.includes(links.compare));
  assert.equal(PRICE_DROP_SRC, "price-drop-email");
  assert.equal(PRICE_DROP_CAMPAIGN, "premium-plans-2026-12");
});

test("the attribution source is valid end to end: click allow-list, start step, launcher, /premium beacon", () => {
  assert.ok(isPremiumClickSource("price-drop-email"));
  assert.ok(isPremiumSurface("price-drop-email"), "a surface, so checkout stamps it on PremiumClick.surface and Stripe metadata");
  assert.equal(parseStartSrc("price-drop-email"), "price-drop-email", "/premium/start keeps the src through the sign-in round trip");
  const launcher = read("src/components/CheckoutLauncher.tsx");
  assert.match(launcher, /if \(isPremiumSurface\(src\)\) firePremiumClickBeacon\(src\);\s*void launch\(\);/, "the click is recorded (signed in) before checkout reads the remembered surface");
  const beacon = read("src/components/PremiumRecoveryBeacon.tsx");
  assert.match(beacon, /src === "price-drop-email"\) firePremiumClickBeacon\("price-drop-email"\)/);
  assert.match(beacon, /firePremiumClickBeacon\("offer"\)/, "links in the old offer email keep working");
  // Signed out, /premium/start's sign-in form returns to the same URL, src included.
  const start = read("src/app/premium/start/page.tsx");
  assert.match(start, /const selfQuery = new URLSearchParams\(\{ tier, plan, src \}\);/);
});

test("it sells Silver and Gold with all nine Gold tools, and mentions Diamond for stores (owner, 2026-12-25 and 26)", () => {
  const gold = GOLD_TOOLS.filter((t) => t.tier === "gold");
  assert.equal(gold.length, 9);
  for (const body of [email.html, email.text]) {
    for (const t of gold) assert.ok(body.includes(t.name) && body.includes(t.line), t.name);
    for (const t of premiumEmailGoldTools()) assert.ok(body.includes(t.url), t.url);
    for (const p of [GOLD_PRICE.month, GOLD_PRICE.year, DIAMOND_PRICE.month]) assert.ok(body.includes(usd(p)), usd(p));
    assert.match(body, /only my cards/);
    assert.match(body, /Best Basket/);
    assert.match(body, /Market Insights/);
    assert.match(body, /Demand Finder/);
    assert.match(body, /cancel from your account page/i);
    assert.match(body, /30-day money-back guarantee on your first monthly or yearly payment/);
    assert.doesNotMatch(body, /No ads on any page|No pop-up ads/, "Premium keeps the ads (owner, 2026-12-01)");
    assert.equal(/goes up to \$7\.79 a month or \$64\.99 a year for new members on 1 March 2027/.test(body), premiumPriceIncreaseAnnounced(), "the rise is said while it is still ahead, and never after");
  }
});

test("honest: no deadline, no scarcity and no trial (2026-10-27: there is none)", () => {
  for (const body of [email.html, email.text]) {
    assert.doesNotMatch(body, /only \d+ (spots|left|places)|hours left|countdown|hurry|last chance|ends (on|soon)|before \d/i);
    assert.doesNotMatch(body, /\btrial\b|days? free|free for \d/i, "checkout gives no trial, so the email promises none");
    assert.match(body, /Cancel from your account page any time/);
    assert.match(body, /stay free either way/);
  }
});

test("no star rating any more: one plain feedback link, after the offer (2026-11-21)", () => {
  for (const url of feedbackStarLinks()) assert.ok(!email.html.includes(url) && !email.text.includes(url), "no star links");
  const fb = premiumEmailFeedbackUrl();
  const u = new URL(fb);
  assert.equal(u.origin + u.pathname, "https://riftcompare.com/feedback");
  assert.equal(u.searchParams.get("rating"), null);
  assert.ok(email.html.includes(fb) && email.text.includes(fb));
  assert.ok(email.html.indexOf(priceDropLinks().premiumMonthly) < email.html.indexOf(fb), "the offer comes first");
});

test("it lists the features, the scanner included, each linking to its own riftcompare.com page", () => {
  const t = premiumEmailToolLinks();
  for (const url of Object.values(t)) {
    assert.equal(new URL(url).hostname, "riftcompare.com");
    assert.ok(email.html.includes(url) && email.text.includes(url), url);
  }
  for (const body of [email.html, email.text]) {
    assert.match(body, /Every deal in Deal Finder/);
    assert.match(body, /100 card scans a day/);
    assert.match(body, /free accounts get 5/);
    assert.doesNotMatch(body, /No ads on any page/);
  }
});

const DEALS: PremiumEmailDeal[] = [
  { name: "Jinx <Loose Cannon>", setName: "Origins", href: "https://riftcompare.com/card/jinx?src=price-drop-email", imageUrl: "https://cdn.riftscribe.gg/cards/thumbnails/large/x.webp", price: "$10.00", store: "Store A", market: "$20.00", belowPct: 50 },
  { name: "Ahri", setName: "Spiritforged", href: "https://riftcompare.com/card/ahri?src=price-drop-email", imageUrl: null, price: "$5.00", store: "Store B", market: "$8.00", belowPct: 37.5 },
];

test("the Deal Finder snippet: real rows only, escaped, linked to our card pages; none means no snippet", () => {
  const withDeals = buildPremiumOfferEmail({ displayName: "Bill", unsubUrl: "https://riftcompare.com/announcements/unsubscribe?token=abc", deals: DEALS });
  assert.match(withDeals.html, /Live from Deal Finder/);
  assert.match(withDeals.text, /LIVE FROM DEAL FINDER/);
  assert.match(withDeals.html, /Jinx &lt;Loose Cannon&gt;/);
  assert.doesNotMatch(withDeals.html, /<Loose Cannon>/);
  assert.match(withDeals.html, /50% below/);
  assert.match(withDeals.text, /\$10\.00 at Store A, 50% below TCGplayer market \$20\.00/);
  assert.match(withDeals.preheader, /^Movers Board, Momentum Score, Steady Climbers and 6 more/);
  // Every LINK is ours; the card image is the only other host.
  const hrefs = [...withDeals.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  for (const h of hrefs) assert.equal(new URL(h).hostname, "riftcompare.com", h);
  assert.doesNotMatch(withDeals.html + withDeals.text, /ebay|campid|mkcid/i);
  assert.doesNotMatch(email.html, /Live from Deal Finder/, "no deals → no snippet, never a made-up one");
  const lib = read("src/lib/premium-offer.ts");
  assert.match(lib, /getArbitrageVsTcgplayer\(country, \{ buy, sort: "saving"/, "the tool's own ranking");
  assert.match(lib, /filter\(\(k\) => !k\.startsWith\("ebay"\)\)/, "store rows only");
  assert.match(lib, /orderBy: \{ createdAt: "desc" \}, \/\/ newest members first/);
});

test("no reward is offered for a rating (an incentivised review must not be solicited unlabelled)", () => {
  for (const body of [email.html, email.text]) assert.doesNotMatch(body, /thank-you|days of Premium|in return|reward/i);
  assert.doesNotMatch(read("src/lib/premium-offer.ts"), /FEEDBACK_PREMIUM_DAYS|feedbackPremiumActive/);
});

test("no affiliate link: every link in the email is riftcompare.com", () => {
  const full = buildPremiumOfferEmail({ displayName: "Bill", unsubUrl: "https://riftcompare.com/announcements/unsubscribe?token=abc" });
  for (const body of [full.html, full.text]) {
    const urls = body.match(/https?:\/\/[^\s"<>)]+/g) ?? [];
    assert.ok(urls.length > 5);
    for (const url of urls) assert.equal(new URL(url.replace(/[.,]$/, "")).hostname, "riftcompare.com", url);
  }
  assert.doesNotMatch(email.html + email.text, /ebay|tcgplayer\.com|campid|mkcid/i, "TCGplayer is named as the market reference, never linked");
});

test("the sender is named, with a contact link", () => {
  assert.match(email.html, /Sent by RiftCompare \(riftcompare\.com\)/);
  assert.match(email.html, /riftcompare\.com\/contact/);
  assert.match(email.text, /Sent by RiftCompare, https:\/\/riftcompare\.com\. Questions: https:\/\/riftcompare\.com\/contact/);
});

test("opt-out: footer link, plain-text link, and one-click List-Unsubscribe headers", () => {
  assert.match(email.html, /announcements\/unsubscribe\?token=abc/);
  assert.match(email.html, /Don't email me announcements/);
  assert.match(email.text, /Don't email me announcements: https:\/\/riftcompare\.com\/announcements\/unsubscribe\?token=abc/);
  assert.equal(email.headers["List-Unsubscribe"], "<https://riftcompare.com/api/announcements/unsubscribe?token=abc>");
  assert.equal(email.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const route = read("src/app/api/announcements/unsubscribe/route.ts");
  assert.match(route, /const fromQuery = new URL\(req\.url\)\.searchParams\.get\("token"\)/, "the one-click POST carries its token in the URL");
  // Brevo gets the text part and the headers too.
  const payload = brevoPayload(
    { sender: { name: "R", email: "r@x" }, to: [{ email: "a@b" }], subject: "s", htmlContent: "h" },
    { text: email.text, headers: email.headers },
  );
  assert.equal(payload.textContent, email.text);
  assert.deepEqual(payload.headers, email.headers);
  assert.deepEqual(Object.keys(brevoPayload({ sender: { name: "R", email: "r@x" }, to: [{ email: "a@b" }], subject: "s", htmlContent: "h" })).sort(), ["htmlContent", "sender", "subject", "to"], "callers passing no extras send exactly what they did");
  assert.match(read("src/lib/email.ts"), /const extras = \{ text, headers, marketing: true, campaign: "premium-offer" \} as const;\s*return opts\.via === "resend" \? sendEmail\(to, subject, html, extras\) : sendEmailBrevo\(to, subject, html, extras\);/);
});

test("an email-shaped display name falls back to a plain greeting, and names are HTML-escaped", () => {
  const emailish = buildPremiumOfferEmail({ displayName: "bill@example.com", unsubUrl: "u" }).html;
  assert.match(emailish, /Hi there,/);
  const hostile = buildPremiumOfferEmail({ displayName: "<img src=x onerror=alert(1)>", unsubUrl: "u" }).html;
  assert.doesNotMatch(hostile, /<img src=x/);
  assert.match(hostile, /&lt;img/);
  assert.match(email.html, /Hi Bill,/);
});

// ── Routes, workflow, console ────────────────────────────────────────────────

test("User.priceDropEmailSentAt is a NEW additive column; the old offer's stamp is left alone and unread", () => {
  const schema = read("prisma/schema.prisma");
  assert.match(schema, /priceDropEmailSentAt\s+DateTime\?/);
  assert.match(schema, /premiumOfferSentAt\s+DateTime\?/, "the old column stays");
  const lib = read("src/lib/premium-offer.ts").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(lib, /premiumOfferSentAt/, "accounts the old offer reached must still get this one");
  assert.match(lib, /data: \{ priceDropEmailSentAt: new Date\(\) \}/);
  assert.match(lib, /isPremium\(u\)/, "paying is the site's own entitlement check, floor included");
  assert.doesNotMatch(lib, /data: \{[^}]*premiumUntil/, "never grants anything");
  assert.doesNotMatch(lib, /from "\.\/stripe"|stripe\(\)/, "never touches Stripe");
});

test("the cron route fails CLOSED, defaults to a dry run, needs no deadline and caps the batch", () => {
  const src = read("src/app/api/cron/premium-offer/route.ts");
  assert.match(src, /if \(!secret\) return false;/);
  assert.match(src, /const dryRun = p\.get\("dry"\) !== "0";/);
  assert.doesNotMatch(src, /p\.get\("until"\)/);
  assert.match(src, /sendPremiumOfferTest\(CONTACT_EMAIL, via\)/, "a test copy goes to our own inbox, never an address from the request");
  assert.match(src, /Math\.min\(limitRaw, 300\)/);
});

test("the admin route: dual gate, three actions, only `send` delivers, a hand-typed limit stays under a day's cap", () => {
  const src = read("src/app/api/admin/premium-offer/route.ts");
  assert.match(src, /const keyOk = !!token && body\?\.key === token;/);
  assert.match(src, /if \(!\(keyOk \|\| me\?\.isAdmin\)\)/);
  assert.match(src, /status: 404/);
  assert.match(src, /dryRun: action === "preview"/);
  assert.match(src, /action must be preview, send or test/);
  assert.match(src, /Math\.min\(limitRaw, 300\)/);
  assert.doesNotMatch(src, /offerEnds/);
});

test("the admin page shows the reach before sending and is gated like the other admin pages", () => {
  const page = read("src/app/admin/premium-offer/page.tsx");
  assert.match(page, /if \(!\(keyOk \|\| me\?\.isAdmin\)\) notFound\(\);/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /runPremiumOfferBlast\(\{ dryRun: true \}\)/, "the counts come from a dry run over every account");
  for (const label of ["Audience", "Already sent", "Remaining", "Opted out"]) assert.ok(page.includes(`"${label}"`), `shows ${label}`);
  const console_ = read("src/components/admin/PremiumOfferConsole.tsx");
  assert.match(console_, /window\.confirm\(/);
  assert.match(console_, /action: "send", userIds: ids, resend/);
  assert.match(console_, /action: "test"/);
  assert.doesNotMatch(console_, /offerEnds|grant-premium/);
  assert.match(read("src/app/admin/page.tsx"), /href: "\/admin\/premium-offer"/);
});

test("the test send stamps nothing and mints no opt-out row", () => {
  const src = read("src/lib/premium-offer.ts");
  const at = src.indexOf("export async function sendPremiumOfferTest");
  const body = src.slice(at, at + 1200);
  assert.doesNotMatch(body, /prisma\./);
  assert.doesNotMatch(body, /stamp|optOutToken/);
});

// ── Subject-line test E1 (Premium team, 2026-11-22) ──────────────────────────

const e1Deals: PremiumEmailDeal[] = [
  { name: "Jinx, Rebel", setName: "Origins", href: "https://riftcompare.com/card/x", imageUrl: null, price: "$10.00", store: "Shop", market: "$14.00", belowPct: 28.6 },
  { name: "Ahri, Alluring", setName: "Origins", href: "https://riftcompare.com/card/y", imageUrl: null, price: "$20.00", store: "Shop", market: "$32.00", belowPct: 37.5 },
];

test("E1: arm B leads with the batch's real biggest gap; A and a deal-less B keep the original subject", () => {
  const a = "9 new Riftbound price tools in Premium";
  assert.equal(premiumOfferSubject("a", e1Deals), a);
  assert.equal(premiumOfferSubject("b", e1Deals), "Ahri, Alluring is 38% under TCGplayer market today");
  assert.equal(premiumOfferSubject("b", []), a);
  const built = buildPremiumOfferEmail({ displayName: "Bill", unsubUrl: "#", deals: e1Deals, subjectArm: "b" });
  assert.equal(built.subject, premiumOfferSubject("b", e1Deals));
});

test("E1: an account's arm is fixed by its id and splits about 50/50", () => {
  assert.equal(premiumOfferArm("user_1"), premiumOfferArm("user_1"));
  let b = 0;
  for (let i = 0; i < 2000; i++) if (premiumOfferArm(`cm${i.toString(36)}x${i * 7919}`) === "b") b++;
  assert.ok(b > 900 && b < 1100, `B got ${b} of 2000`);
});

test("E1: the read counts only emailed accounts, and a click only after the send", () => {
  const now = new Date("2026-11-30T00:00:00Z");
  const sent = new Date("2026-11-23T00:00:00Z");
  const ids = Array.from({ length: 40 }, (_, i) => `u${i}`);
  const rows = ids.map((id, i) => ({
    id,
    sentAt: i < 30 ? sent : null,
    clickedAt: i % 3 === 0 ? new Date(i % 2 ? "2026-11-24T00:00:00Z" : "2026-11-01T00:00:00Z") : null,
    premiumUntil: i === 3 ? new Date("2026-12-07T00:00:00Z") : null,
  }));
  const read = premiumOfferArmRead(rows, now);
  assert.equal(read[0]!.sent + read[1]!.sent, 30);
  // clicks: i % 3 === 0 and odd i (after the send) among the 30 sent: 3, 9, 15, 21, 27
  assert.equal(read[0]!.clicked + read[1]!.clicked, 5);
  assert.equal(read[0]!.paying + read[1]!.paying, 1);
});
