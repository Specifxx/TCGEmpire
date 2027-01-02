import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allowedOrigin, corsHeaders, SISTER_ALERT_SITES, sisterSite } from "../src/lib/sister-alerts/sites";
import { parseFeed, feedIsFresh, feedItem, resolvePath, type AlertFeed } from "../src/lib/sister-alerts/feed";
import { evaluateAlert, MIN_GAP_MS, MAX_AGE_MS, MISSING_TTL_MS, suggestedTarget } from "../src/lib/sister-alerts/evaluate";
import { buildAlertEmail, buildConfirmEmail, fromFor, listUnsubscribeHeaders, money } from "../src/lib/sister-alerts/email";
import { pickDeal, runSisterAlerts, runHasSiteFailure } from "../src/lib/sister-alerts/run";
import { PUBLIC_MODELS } from "../src/lib/public-data/models";

// DECISIONS.md, "One price alert service for the sister sites" (2026-11-02).

const DAY = 86_400_000;
const now = new Date("2026-11-10T14:20:00Z");

test("only the sister sites' own origins may call the signup API", () => {
  assert.equal(allowedOrigin("https://dexcompare.io")?.key, "dex");
  assert.equal(allowedOrigin("https://dexcompare.app")?.key, "dex", "Dex's old host still posts (moved 2026-11-17)");
  assert.equal(allowedOrigin("https://www.dexcompare.app")?.key, "dex");
  assert.equal(allowedOrigin("https://mtgcompare.app")?.key, "mtg");
  assert.equal(allowedOrigin("https://www.figurecompare.com")?.key, "figure");
  assert.equal(allowedOrigin("http://mtgcompare.app"), null, "https only");
  assert.equal(allowedOrigin("https://mtgcompare.app.evil.com"), null);
  assert.equal(allowedOrigin("https://evil-mtgcompare.app"), null);
  assert.equal(allowedOrigin("https://riftcompare.com"), null, "RiftCompare has its own alerts");
  assert.equal(allowedOrigin("https://kaeyoung.com")?.key, "kaeyoung", "KaeYoung joined 2026-11-19 (owner: accounts on every site)");
  assert.equal(allowedOrigin("https://scentcompare.app")?.key, "scent");
  assert.equal(allowedOrigin("https://opcompare.app"), null, "OP Compare has its own alerts");
  assert.equal(allowedOrigin(null), null);
  assert.equal(corsHeaders("https://evil.com")["Access-Control-Allow-Origin"], undefined);
  assert.equal(corsHeaders("https://ygocompare.com")["Access-Control-Allow-Origin"], "https://ygocompare.com");
});

test("the private tables never reach the public export", () => {
  assert.ok(!(PUBLIC_MODELS as readonly string[]).includes("SisterAlert"));
  assert.ok(!(PUBLIC_MODELS as readonly string[]).includes("SisterAlertAddress"));
});

const rawFeed = {
  v: 1,
  site: "mtg",
  generatedAt: "2026-11-10T08:00:00Z",
  items: {
    a1: { n: "Foundations Play Booster Box", u: "/us/sealed/foundations", p: { US: 9000, UK: 8000, XX: 5, AU: -3 } },
    bad: { n: "", u: "/x", p: { US: 1 } },
    evil: { n: "x", u: "https://evil.com", p: { US: 1 } },
  },
  deals: [
    { n: "Bloomburrow Bundle", u: "/us/sealed/bloomburrow-bundle", r: "US", p: 3999, ref: 5999, refLabel: "TCGplayer market" },
    { n: "No ref label", u: "/a", r: "US", p: 100, ref: 200 },
    { n: "Bad region", u: "/a", r: "ZZ", p: 100 },
  ],
};

test("a feed is validated: wrong site refused, bad items and deals dropped, never guessed", () => {
  const f = parseFeed(rawFeed, { key: "mtg" });
  assert.deepEqual(Object.keys(f.items), ["a1"]);
  assert.deepEqual(f.items.a1!.p, { US: 9000, UK: 8000 });
  assert.equal(f.deals.length, 2);
  assert.equal(f.deals[1]!.ref, undefined, "a reference is shown only with its label");
  assert.throws(() => parseFeed(rawFeed, { key: "dex" }), /not "dex"/);
  assert.throws(() => parseFeed({ ...rawFeed, v: 2 }, { key: "mtg" }), /version/);
  assert.ok(feedIsFresh(f, now));
  assert.ok(!feedIsFresh(f, new Date(now.getTime() + 5 * DAY)));
});

const base = { targetCents: 8500, lastNotifiedCents: null, lastNotifiedAt: null, missingSince: null, createdAt: new Date(now.getTime() - 10 * DAY) };

test("an alert fires at or below its target, once, then only on a further 5% drop", () => {
  assert.equal(evaluateAlert(base, 9000, now).kind, "hold");
  assert.deepEqual(evaluateAlert(base, 8500, now), { kind: "fire", priceCents: 8500 });
  const sent = { ...base, lastNotifiedCents: 8000, lastNotifiedAt: new Date(now.getTime() - 4 * DAY) };
  assert.equal(evaluateAlert(sent, 7800, now).kind, "hold", "under 5% further is quiet");
  assert.equal(evaluateAlert(sent, 7600, now).kind, "fire");
  const justSent = { ...sent, lastNotifiedAt: new Date(now.getTime() - MIN_GAP_MS + 1000) };
  assert.equal(evaluateAlert(justSent, 5000, now).kind, "hold", "never twice inside the gap");
  const v = evaluateAlert(sent, 9900, now);
  assert.ok(v.kind === "hold" && v.rearm, "back above target re-arms");
});

test("missing products and old alerts expire", () => {
  const v = evaluateAlert(base, null, now);
  assert.ok(v.kind === "hold" && v.missingSince?.getTime() === now.getTime());
  assert.deepEqual(evaluateAlert({ ...base, missingSince: new Date(now.getTime() - MISSING_TTL_MS - DAY) }, null, now), { kind: "expire", reason: "missing" });
  assert.deepEqual(evaluateAlert({ ...base, createdAt: new Date(now.getTime() - MAX_AGE_MS - DAY) }, 1, now), { kind: "expire", reason: "old" });
  assert.equal(suggestedTarget(13999), 12500);
});

test("a follow (price alert + back in stock) emails once on a restock after selling out, never twice in the gap", () => {
  const follow = { ...base, alsoRestock: true };
  // Sold out: waits, marks when, and is never expired for it.
  const out = evaluateAlert(follow, null, now);
  assert.ok(out.kind === "hold" && out.missingSince?.getTime() === now.getTime());
  const longOut = { ...follow, missingSince: new Date(now.getTime() - MISSING_TTL_MS - DAY) };
  assert.equal(evaluateAlert(longOut, null, now).kind, "hold", "a follow is not removed for being sold out");
  // Back in stock above the target: one restock email.
  const wasOut = { ...follow, missingSince: new Date(now.getTime() - DAY) };
  assert.deepEqual(evaluateAlert(wasOut, 9900, now), { kind: "fire", priceCents: 9900, restock: true });
  // Back in stock under the target: still ONE email (the restock one), not two.
  assert.deepEqual(evaluateAlert(wasOut, 8000, now), { kind: "fire", priceCents: 8000, restock: true });
  // Inside the gap after another email: dropped, and missingSince cleared so it never fires days late.
  const recent = { ...wasOut, lastNotifiedCents: 8400, lastNotifiedAt: new Date(now.getTime() - DAY) };
  const quiet = evaluateAlert(recent, 9900, now);
  assert.ok(quiet.kind === "hold" && quiet.missingSince === null);
  // Never sold out: an ordinary price alert.
  assert.equal(evaluateAlert(follow, 9000, now).kind, "hold");
  assert.deepEqual(evaluateAlert(follow, 8500, now), { kind: "fire", priceCents: 8500 });
  // A plain price alert is unchanged: back in stock above target is quiet.
  assert.equal(evaluateAlert({ ...base, missingSince: new Date(now.getTime() - DAY) }, 9900, now).kind, "hold");
  assert.match(buildConfirmEmail("dex", "t", 8500, "US", false, true).text, /back in stock after selling out/);
  assert.doesNotMatch(buildConfirmEmail("dex", "t", 8500, "US").text, /back in stock/);
});

test("the confirmation email carries no text from the form, and alerts carry unsubscribe, share and one sister deal", () => {
  const c = buildConfirmEmail("mtg", "tok123", 12500, "US");
  assert.match(c.subject, /MTG Compare/);
  assert.match(c.html, /https:\/\/mtgcompare\.app\/account-service\/alerts\/confirm\?t=tok123/);
  assert.match(c.html, /US\$125\.00/);
  const feeds = new Map<string, AlertFeed>([["dex", { ...parseFeed({ ...rawFeed, site: "dex" }, { key: "dex" }) }]]);
  const deal = pickDeal(sisterSite("mtg")!, "US", feeds, now);
  assert.equal(deal?.site.key, "dex");
  assert.equal(pickDeal(sisterSite("wax")!, "US", feeds, now), null, "deals only come from the same group");
  const m = buildAlertEmail("mtg", [{ id: "x1", site: "mtg", name: "Foundations <b>Box</b>", path: "/us/sealed/f", region: "US", priceCents: 8000, targetCents: 8500 }], "tok123", deal);
  assert.match(m.subject, /Foundations <b>Box<\/b> is now US\$80\.00/);
  assert.ok(!m.html.includes("<b>Box</b>"), "names are escaped");
  assert.match(m.html, /Send this to a friend/);
  assert.match(m.html, /mailto:\?subject=/);
  assert.match(m.html, /A deal on DexCompare/);
  assert.match(m.html, /stop=x1/);
  assert.match(m.html, /stop=all/);
  assert.match(m.html, /utm_source=alert-email/);
  assert.ok(!/ebay\./i.test(m.html), "no eBay links in email (EPN)");
  assert.equal(listUnsubscribeHeaders("t")["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const env = { EMAIL_FROM: "RiftCompare <noreply@riftcompare.com>" };
  assert.equal(fromFor(sisterSite("mtg")!, env), "MTG Compare alerts <alerts@mtgcompare.app>", "a site with a verified domain sends from it");
  assert.equal(fromFor(sisterSite("lorcana")!, env), "Lorcana Compare alerts <noreply@riftcompare.com>", "a site without one keeps the shared address");
  assert.equal(money(4999, "AU"), "A$49.99");
  assert.equal(resolvePath("/{r}/p/box", "UK"), "/uk/p/box");
  const regional = buildAlertEmail("mtg", [{ id: "x2", site: "mtg", name: "Box", path: "/{r}/p/box", region: "AU", priceCents: 100, targetCents: 200 }], "t", null);
  assert.match(regional.html, /mtgcompare\.app\/au\/p\/box\?utm_source/);
  assert.ok(!regional.html.includes("{r}"));
  assert.equal(money(4999, "UK"), "£49.99");
});

// A small in-memory stand-in for the four Prisma tables the run touches.
function fakeDb(alerts: Record<string, unknown>[], addresses: Record<string, unknown>[], digests: Record<string, unknown>[] = []) {
  const counters = new Map<string, number>();
  const updates: { id: string; data: Record<string, unknown> }[] = [];
  const deleted: string[] = [];
  const stamped: string[] = [];
  const unconfirmed = (a: Record<string, unknown>) => a.confirmedAt == null;
  const db = {
    sisterAlertAddress: {
      findMany: async ({ where }: { where: { confirmedAt: unknown; confirmSentAt?: unknown; OR?: unknown } }) => {
        if (where.confirmedAt !== null) return addresses.filter((a) => a.confirmedAt != null);
        // step 1b: never sent, within two weeks
        if (where.confirmSentAt === null) return addresses.filter((a) => unconfirmed(a) && a.confirmSentAt == null && (a.createdAt as Date) >= new Date(now.getTime() - 14 * DAY));
        // step 1: sent and a week old, or two weeks old
        return addresses.filter(
          (a) => unconfirmed(a) && ((a.confirmSentAt != null && (a.createdAt as Date) < new Date(now.getTime() - 7 * DAY)) || (a.createdAt as Date) < new Date(now.getTime() - 14 * DAY)),
        );
      },
      update: async ({ where, data }: { where: { email: string }; data: Record<string, unknown> }) => {
        if (data.confirmSentAt) stamped.push(where.email);
        return {};
      },
      deleteMany: async () => ({ count: 0 }),
    },
    sisterDigest: {
      findFirst: async ({ where }: { where: { email: string } }) => digests.find((d) => d.email === where.email) ?? null,
      deleteMany: async () => ({ count: 0 }),
    },
    sisterAlert: {
      findFirst: async ({ where }: { where: { email: string } }) => alerts.find((a) => a.email === where.email) ?? null,
      findMany: async () => alerts,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        updates.push({ id: where.id, data });
        return {};
      },
      deleteMany: async ({ where }: { where: { id?: { in: string[] } } }) => {
        deleted.push(...(where.id?.in ?? []));
        return { count: 0 };
      },
      groupBy: async () => [],
    },
    priceAlert: { groupBy: async () => [] },
    sealedWatch: { groupBy: async () => [] },
    deckWatch: { findMany: async () => [] },
    counter: {
      upsert: async ({ where }: { where: { key: string } }) => {
        const v = (counters.get(where.key) ?? 0) + 1;
        counters.set(where.key, v);
        return { key: where.key, value: v };
      },
    },
  };
  return { db, updates, deleted, stamped };
}

test("the run sends one email per address and site, stamps only what was sent, and fails loudly on a broken feed", async () => {
  const alert = (id: string, productId: string, extra: Record<string, unknown> = {}) => ({
    id, email: "a@example.com", site: "mtg", productId, region: "US", targetCents: 9500, name: null, path: null,
    lastPriceCents: null, lastNotifiedCents: null, lastNotifiedAt: null, missingSince: null, createdAt: new Date(now.getTime() - DAY), ...extra,
  });
  const { db, updates } = fakeDb(
    [alert("1", "a1"), alert("2", "gone"), alert("3", "a1", { email: "unconfirmed@example.com" })],
    [{ email: "a@example.com", token: "tok", confirmedAt: new Date(), createdAt: new Date() }],
  );
  const sent: { to: string; subject: string; from: string }[] = [];
  const s = await runSisterAlerts({
    db: db as never,
    now,
    fetchFeed: async (site) => {
      if (site.key === "mtg") return parseFeed(rawFeed, site);
      if (site.key === "dex") return parseFeed({ ...rawFeed, site: "dex" }, site);
      throw new Error("not deployed");
    },
    send: async (to, subject, _html, extras) => {
      sent.push({ to, subject, from: extras.from });
      return true;
    },
  });
  assert.equal(s.alerts, 2, "an unconfirmed address's alerts are never checked");
  assert.equal(s.fired, 1);
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.subject, /Foundations Play Booster Box/);
  assert.match(sent[0]!.from, /^MTG Compare alerts </);
  const u1 = updates.find((u) => u.id === "1")!;
  assert.equal(u1.data.lastNotifiedCents, 9000);
  assert.equal(u1.data.name, "Foundations Play Booster Box");
  const u2 = updates.find((u) => u.id === "2")!;
  assert.ok(u2.data.missingSince instanceof Date);
  assert.ok(!runHasSiteFailure(s), "a failing deal-only feed is not a failure");

  const broken = fakeDb([alert("1", "a1")], [{ email: "a@example.com", token: "tok", confirmedAt: new Date(), createdAt: new Date() }]);
  const s2 = await runSisterAlerts({ db: broken.db as never, now, fetchFeed: async () => { throw new Error("HTTP 500"); }, send: async () => true });
  assert.ok(runHasSiteFailure(s2));
  assert.equal(broken.updates.length, 0, "a failed feed leaves the alert untouched");
});

test("an alert set on a page that joined another product's follows it there (2026-12-22)", async () => {
  const moving = { ...rawFeed, moved: { old1: "a1", a1: "old1", old2: "not-in-the-feed", "bad id": "a1" } };
  const feed = parseFeed(moving, { key: "mtg" });
  assert.equal(feedItem(feed, "old1"), feed.items.a1);
  assert.deepEqual(feed.moved, { old1: "a1" }, "an id with an item of its own, an unknown target and a malformed id are left out");
  assert.equal(feedItem(feed, "old2"), undefined);
  assert.equal(parseFeed(rawFeed, { key: "mtg" }).moved, undefined);

  const alert = (id: string, extra: Record<string, unknown>) => ({
    id, email: "a@example.com", site: "mtg", productId: "old1", region: "US", targetCents: 9500, alsoRestock: false, name: "Foundations Box", path: "/{r}/p/foundations-box",
    lastPriceCents: 9900, lastNotifiedCents: null, lastNotifiedAt: null, missingSince: null, createdAt: new Date(now.getTime() - DAY), ...extra,
  });
  const { db, updates } = fakeDb(
    [alert("hit", {}), alert("waits", { targetCents: 5000, alsoRestock: true, missingSince: new Date(now.getTime() - DAY) })],
    [{ email: "a@example.com", token: "tok", confirmedAt: new Date(), createdAt: new Date() }],
  );
  const s = await runSisterAlerts({ db: db as never, now, fetchFeed: async (site) => { if (site.key === "mtg") return parseFeed(moving, site); throw new Error("not deployed"); }, send: async () => true });
  assert.equal(s.fired, 1, "the price is under the first one's target; the second page was gone, not sold out");
  const hit = updates.find((u) => u.id === "hit")!;
  assert.equal(hit.data.lastNotifiedCents, 9000);
  assert.equal(hit.data.path, feed.items.a1!.u, "its link is the page that stays");
  assert.equal(updates.find((u) => u.id === "waits")!.data.missingSince, null);
});

test("a confirmation that never left is sent by the daily run, once, and its address is not deleted before it can be clicked", async () => {
  const day = (n: number) => new Date(now.getTime() - n * DAY);
  const alerts = [
    { id: "n1", email: "never@example.com", site: "mtg", productId: "a1", region: "US", targetCents: 9500, createdAt: day(9) },
    { id: "s1", email: "sent@example.com", site: "mtg", productId: "a1", region: "US", targetCents: 9500, createdAt: day(2) },
  ];
  const addresses = [
    { email: "never@example.com", token: "t1", confirmedAt: null, confirmSentAt: null, createdAt: day(9) },
    { email: "weekly@example.com", token: "t2", confirmedAt: null, confirmSentAt: null, createdAt: day(1) },
    { email: "sent@example.com", token: "t3", confirmedAt: null, confirmSentAt: day(2), createdAt: day(2) },
  ];
  const { db, stamped } = fakeDb(alerts, addresses, [{ email: "weekly@example.com", site: "dex", region: "UK" }]);
  const sent: { to: string; subject: string }[] = [];
  const s = await runSisterAlerts({ db: db as never, now, fetchFeed: async () => { throw new Error("unused"); }, send: async (to, subject) => (sent.push({ to, subject }), true) });
  assert.equal(s.confirmRetried, 2);
  assert.equal(s.unconfirmedRemoved, 0, "nine days old but never emailed: kept for its second week");
  assert.deepEqual(sent.map((m) => m.to).sort(), ["never@example.com", "weekly@example.com"]);
  assert.match(sent.find((m) => m.to === "never@example.com")!.subject, /Confirm your MTG Compare price alert/);
  assert.match(sent.find((m) => m.to === "weekly@example.com")!.subject, /weekly price drops/);
  assert.deepEqual(stamped.sort(), ["never@example.com", "weekly@example.com"], "only a sent confirmation is stamped");

  const failing = fakeDb(alerts, addresses);
  const s2 = await runSisterAlerts({ db: failing.db as never, now, fetchFeed: async () => { throw new Error("unused"); }, send: async () => false });
  assert.equal(s2.confirmRetried, 0);
  assert.equal(failing.stamped.length, 0, "a failed send stays unstamped and is tried again tomorrow");
});

test("the routes keep their safety rails", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  const signup = read("src/app/api/sister-alerts/route.ts");
  assert.match(signup, /allowedOrigin\(origin\)/);
  assert.match(signup, /site !== fromSite\.key/, "a site adds alerts only for itself");
  assert.match(signup, /claimMailSlot/);
  assert.ok(!/productName|name:\s*parsed/.test(signup), "no product name from the form");
  for (const p of ["confirm", "manage"]) {
    const src = read(`src/app/api/sister-alerts/${p}/route.ts`);
    const get = src.slice(src.indexOf("export async function GET"), src.indexOf("export async function POST"));
    assert.ok(!/\.(update|delete|deleteMany|create)\(/.test(get), `${p}: a GET never changes anything`);
  }
  assert.equal(SISTER_ALERT_SITES.length, 16);
  assert.equal(allowedOrigin("https://fabcompare.app")?.key, "fab");
  assert.equal(allowedOrigin("https://www.fabcompare.app")?.key, "fab");
  assert.equal(allowedOrigin("https://swucompare.com")?.key, "swu");
  assert.equal(allowedOrigin("https://fabcompare.app.evil.com"), null);
  assert.equal(allowedOrigin("https://brickcompare.app")?.key, "brick");
  assert.equal(allowedOrigin("https://brickcompare.vercel.app")?.key, "brick");
  assert.equal(allowedOrigin("https://brickcompare.app.evil.com"), null);
  assert.equal(allowedOrigin("https://bandaicompare.com")?.key, "bandai");
  assert.equal(allowedOrigin("https://tcgprices.app")?.key, "tcgprices");
  assert.equal(allowedOrigin("https://compareempire.com"), null, "Compare Empire has its own alerts");
});

test("quiet sites (ScentCompare, KaeYoung, SportsCardCompare, FigureCompare) never name RiftCompare in their emails and get no other site's deal", async () => {
  const { buildConfirmEmail, buildWeeklyConfirmEmail } = await import("../src/lib/sister-alerts/email");
  for (const key of ["scent", "kaeyoung", "wax", "figure"]) {
    const site = sisterSite(key)!;
    assert.equal(site.quiet, true);
    assert.equal(SISTER_ALERT_SITES.filter((s) => s.group === site.group).length, 1, `${key} is alone in its group`);
    for (const m of [buildConfirmEmail(key, "tok", 4999, "US"), buildWeeklyConfirmEmail(key, "tok", "US")]) {
      assert.ok(!/riftcompare\.com\)|RiftCompare's/.test(m.html), `${key} email names RiftCompare`);
    }
  }
  assert.ok(!/RiftCompare's alert service/.test(buildConfirmEmail("mtg", "tok", 4999, "US").html), "since 2026-11-19 no site names RiftCompare");
});

test("DexCompare's Korea region is accepted, priced in US$ at US stores (2027-01-02)", async () => {
  const { SISTER_REGIONS, REGION_CURRENCY } = await import("../src/lib/sister-alerts/sites");
  const { REGION_LABEL, money } = await import("../src/lib/sister-alerts/email");
  assert.ok((SISTER_REGIONS as readonly string[]).includes("KR"));
  assert.equal(REGION_CURRENCY.KR, "USD");
  assert.equal(REGION_LABEL.KR, "US");
  assert.equal(money(16499, "KR"), "US$164.99");
});
