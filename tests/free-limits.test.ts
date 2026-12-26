import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  FREE_LIMIT_STATUS,
  FREE_LIMITS_ON,
  FREE_PORTFOLIO_LIMIT,
  FREE_WATCHLIST_LIMIT,
  FREE_LIMIT_POPOVER,
  canonicalWatchEmail,
  checkFreeAllowance,
  freeLimitBody,
  freeLimitCounterText,
  freeLimitPopoverTop,
  parseFreeLimit,
  showFreeLimitCounter,
  wouldHitFreeLimit,
  type HoldingsCounter,
} from "../src/lib/free-limits";
import { portfolioAllowance, portfolioHoldings, watchAllowance, watchHoldings } from "../src/lib/free-limits-server";
import { BASKET_SAVING_MIN_CENTS, basketSavingPitch } from "../src/lib/basket-saving";
import { isPremiumSurface, LIMIT_SURFACES } from "../src/lib/premium-surface";
import { TIER_COMPARISON } from "../src/components/TierComparisonTable";
import { PREMIUM_COPY_VERSION, PREMIUM_PRICE_LABEL } from "../src/lib/site";

// ─────────────────────────────────────────────────────────────────────────────
// THE FREE LIMITS (owner, 2026-09-28 — DECISIONS.md, "Free limits: charge for
// what people use every week"): a free account watches up to 10 distinct cards
// and keeps up to 50 distinct cards in its portfolio; any paid tier is
// unlimited. NOBODY LOSES ANYTHING: only adding a NEW card is refused while the
// account already holds the limit. The upgrade prompt appears where the limit
// is hit, Best Basket leads with the list's own saving in money, and the
// signed-in slide-in and gold header CTAs are gone.
// ─────────────────────────────────────────────────────────────────────────────

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
// Block comments are matched only where one can start — at the beginning of a
// line — so prose like "/sets/* hub" or a Signature number such as "169*/167"
// inside an article string can't open or close one. Unanchored, a "/*" in
// articles.ts once paired with a "*/" 5,700 lines later and hid the text in
// between from every check below (2026-09-29).
const code = (p: string) => read(p).replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\*[\s\S]*?\*\//gm, "").replace(/^\s*\/\/.*$/gm, "");

const PAID_UNTIL = new Date("2099-01-01T00:00:00Z");
const free = { id: "u1", email: "a@x.com", isAdmin: false, premiumUntil: null, premiumTier: null, premiumTierFloor: null };
const plus = { ...free, premiumUntil: PAID_UNTIL, premiumTier: "plus" };
const lapsed = { ...plus, premiumUntil: new Date("2020-01-01T00:00:00Z") };
const admin = { ...free, isAdmin: true };

/** A counter over an in-memory set of held card ids, recording each query. */
function memCounter(held: string[]) {
  const calls: string[] = [];
  const counter: HoldingsCounter = {
    async held(ids) {
      calls.push("held");
      return new Set(ids.filter((id) => held.includes(id)));
    },
    async count() {
      calls.push("count");
      return new Set(held).size;
    },
  };
  return { counter, calls };
}
const ids = (n: number, prefix = "c") => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

// ── The numbers ────────────────────────────────────────────────────────────

test("the limits are 10 watched cards and 50 portfolio cards, and the refusal is a structured 402", () => {
  assert.equal(FREE_WATCHLIST_LIMIT, 10);
  assert.equal(FREE_PORTFOLIO_LIMIT, 50);
  assert.equal(FREE_LIMIT_STATUS, 402);
  const b = freeLimitBody("watchlist", 10);
  assert.deepEqual({ ...b, error: undefined }, { error: undefined, code: "free_limit", kind: "watchlist", limit: 10, count: 10 });
  assert.match(b.error, /10 cards, the free limit/);
  assert.match(freeLimitBody("portfolio", 64).error, /64 cards in your portfolio — over the free limit of 50, and you keep all of them/);
  assert.deepEqual(parseFreeLimit(JSON.parse(JSON.stringify(b))), b, "survives the JSON round trip");
  for (const bad of [null, {}, { code: "free_limit", kind: "other" }, { error: "x" }]) assert.equal(parseFreeLimit(bad), null);
});

// ── The check: under / at / over, grandfathering, paid ─────────────────────

test("under the limit a new card is allowed; at the limit it is refused", async () => {
  const under = memCounter(ids(9));
  const u = await checkFreeAllowance(under.counter, "watchlist", ["new"], false, true);
  assert.deepEqual(u, { allowed: ["new"], blocked: [], count: 9, limit: 10 });

  const at = memCounter(ids(10));
  const a = await checkFreeAllowance(at.counter, "watchlist", ["new"], false, true);
  assert.deepEqual(a.allowed, []);
  assert.deepEqual(a.blocked, ["new"]);
  assert.equal(a.count, 10);
});

test("grandfathered: an account over the limit keeps everything, may re-add a card it has, and is refused only a new one", async () => {
  const over = memCounter(ids(64));
  // Re-adding (more copies, another market/condition) a card already held:
  // allowed, and not even counted — the count query never runs.
  const again = await checkFreeAllowance(over.counter, "portfolio", ["c3"], false, true);
  assert.deepEqual(again.allowed, ["c3"]);
  assert.deepEqual(again.blocked, []);
  assert.deepEqual(over.calls, ["held"], "a held card costs one scoped read, no count");
  // A new card: refused, with the real count (64), not the limit.
  const fresh = await checkFreeAllowance(over.counter, "portfolio", ["new"], false, true);
  assert.deepEqual(fresh.blocked, ["new"]);
  assert.equal(fresh.count, 64);
  assert.equal(freeLimitBody("portfolio", fresh.count!).count, 64);
});

test("while the limits are off (the default since 2026-10-26) nothing is refused or counted", async () => {
  const m = memCounter(ids(500));
  const r = await checkFreeAllowance(m.counter, "portfolio", ["new"], false);
  assert.deepEqual(r.allowed, ["new"]);
  assert.deepEqual(m.calls, [], "no query at all");
  assert.equal(wouldHitFreeLimit("watchlist", { paid: false, held: new Set(ids(500)), cardId: "new" }), false);
  assert.equal(showFreeLimitCounter("watchlist", 9, false), false, "no 'N of 10' counter");
});

test("any paid tier is unlimited, and is never counted", async () => {
  const m = memCounter(ids(500));
  const r = await checkFreeAllowance(m.counter, "watchlist", ["new", "new2"], true, true);
  assert.deepEqual(r.allowed, ["new", "new2"]);
  assert.deepEqual(r.blocked, []);
  assert.deepEqual(m.calls, [], "no query at all for a paying account");
});

test("an import fills the remaining allowance in paste order and reports the rest", async () => {
  const m = memCounter(ids(47));
  const pasted = ["n1", "c5", "n2", "n3", "n4", "n5", "n1"];
  const r = await checkFreeAllowance(m.counter, "portfolio", pasted, false, true);
  assert.deepEqual(r.allowed, ["n1", "c5", "n2", "n3"], "the held card always, then 3 new cards (47 → 50), de-duplicated");
  assert.deepEqual(r.blocked, ["n4", "n5"]);
});

test("the client pre-check and the quiet counter", () => {
  const held = new Set(ids(10));
  assert.equal(wouldHitFreeLimit("watchlist", { paid: false, held, cardId: "new", on: true }), true);
  assert.equal(wouldHitFreeLimit("watchlist", { paid: false, held, cardId: "c1", on: true }), false, "a card already watched");
  assert.equal(wouldHitFreeLimit("watchlist", { paid: true, held, cardId: "new", on: true }), false);
  assert.equal(wouldHitFreeLimit("watchlist", { paid: false, held: new Set(ids(9)), cardId: "new", on: true }), false);
  // No nagging before 7 of 10 (40 of 50); never for a paid account.
  assert.equal(showFreeLimitCounter("watchlist", 6, false, true), false);
  assert.equal(showFreeLimitCounter("watchlist", 7, false, true), true);
  assert.equal(showFreeLimitCounter("watchlist", 12, true, true), false);
  assert.equal(showFreeLimitCounter("portfolio", 39, false, true), false);
  assert.equal(showFreeLimitCounter("portfolio", 40, false, true), true);
  assert.equal(freeLimitCounterText("watchlist", 8), "8 of 10 free");
  assert.equal(freeLimitCounterText("watchlist", 14), "14 cards · free accounts add up to 10");
});

// ── The database side, against a stub client ──────────────────────────────

function stubDb(opts: { rows?: { cardId: string }[]; distinct?: number; owner?: object | null } = {}) {
  const calls: { op: string; args: unknown }[] = [];
  const findMany = async (args: unknown) => {
    calls.push({ op: "findMany", args });
    return opts.rows ?? [];
  };
  const db = {
    priceAlert: { findMany },
    collectionCard: { findMany },
    user: {
      findUnique: async (args: unknown) => {
        calls.push({ op: "user", args });
        return opts.owner ?? null;
      },
    },
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ op: "raw", args: { sql: strings.join("?"), values } });
      return [{ n: opts.distinct ?? 0 }];
    },
  };
  return { db, calls };
}

test("watch counting is scoped to the address (and the account), and counted in Postgres", async () => {
  const s = stubDb({ rows: [], distinct: 3 });
  const h = watchHoldings(s.db as never, { emails: ["a@x.com"], userId: "u1" });
  await h.held(["k1", "k2"]);
  const fm = s.calls[0].args as { where: unknown; take: number };
  assert.deepEqual(fm.where, { AND: [{ OR: [{ email: "a@x.com" }, { userId: "u1" }] }, { cardId: { in: ["k1", "k2"] } }] });
  assert.equal(fm.take, 12, "bounded: one row per market per card at most");
  assert.equal(await h.count(), 3);
  const raw = s.calls[1].args as { sql: string; values: unknown[] };
  assert.match(raw.sql, /SELECT COUNT\(DISTINCT "cardId"\)::int AS n FROM "PriceAlert" WHERE "email" = \? OR "userId" = \?/);
  assert.deepEqual(raw.values, ["a@x.com", "u1"]);

  // Anonymous: the address alone.
  const anon = stubDb();
  const ah = watchHoldings(anon.db as never, { emails: ["b@x.com"] });
  await ah.held(["k1"]);
  await ah.count();
  assert.deepEqual((anon.calls[0].args as { where: unknown }).where, { AND: [{ email: "b@x.com" }, { cardId: { in: ["k1"] } }] });
  assert.match((anon.calls[1].args as { sql: string }).sql, /FROM "PriceAlert" WHERE "email" = \?$/);
});

test("portfolio counting is scoped to the account and counts distinct cards, not rows or copies", async () => {
  const s = stubDb({ rows: [{ cardId: "k1" }, { cardId: "k1" }], distinct: 50 });
  const h = portfolioHoldings(s.db as never, "u1");
  assert.deepEqual([...(await h.held(["k1", "k2"]))], ["k1"]);
  assert.deepEqual((s.calls[0].args as { where: unknown }).where, { userId: "u1", cardId: { in: ["k1", "k2"] } });
  assert.equal(await h.count(), 50);
  assert.match((s.calls[1].args as { sql: string }).sql, /COUNT\(DISTINCT "cardId"\)::int AS n FROM "CollectionCard" WHERE "userId" = \?/);

  const at = await portfolioAllowance(stubDb({ distinct: 50 }).db as never, free, ["new"], true);
  assert.deepEqual(at.blocked, ["new"], "the 51st card");
  const grand = await portfolioAllowance(stubDb({ rows: [{ cardId: "have" }], distinct: 80 }).db as never, free, ["have"], true);
  assert.deepEqual(grand.allowed, ["have"], "more copies of a card already held");
  const paid = stubDb({ distinct: 500 });
  assert.deepEqual((await portfolioAllowance(paid.db as never, plus, ["new"], true)).allowed, ["new"]);
  assert.equal(paid.calls.length, 0);
  assert.deepEqual((await portfolioAllowance(stubDb({ distinct: 1 }).db as never, admin, ["new"], true)).allowed, ["new"], "admins count as paid");
});

test("a lapsed subscriber over the limit is grandfathered like anyone else", async () => {
  const keep = await watchAllowance(stubDb({ rows: [{ cardId: "have" }], distinct: 40 }).db as never, { email: "a@x.com", account: lapsed, cardIds: ["have"], on: true });
  assert.deepEqual(keep.allowed, ["have"]);
  const add = await watchAllowance(stubDb({ distinct: 40 }).db as never, { email: "a@x.com", account: lapsed, cardIds: ["new"], on: true });
  assert.deepEqual(add.blocked, ["new"]);
  assert.equal(add.count, 40);
});

test("anonymous email-only watches are capped per address too — no way around the limit", async () => {
  const s = stubDb({ distinct: FREE_WATCHLIST_LIMIT, owner: null });
  const r = await watchAllowance(s.db as never, { email: "anon@x.com", account: null, cardIds: ["new"], on: true });
  assert.deepEqual(r.blocked, ["new"]);
  assert.ok(s.calls.some((c) => c.op === "user"), "at the limit, the address is checked for a paying account");
  // Under the limit the owner lookup never runs.
  const under = stubDb({ distinct: 3 });
  await watchAllowance(under.db as never, { email: "anon@x.com", account: null, cardIds: ["new"], on: true });
  assert.ok(!under.calls.some((c) => c.op === "user"));
  // An address that belongs to a paying account is unlimited through either door.
  const member = stubDb({ distinct: 30, owner: { isAdmin: false, premiumUntil: PAID_UNTIL, premiumTier: "plus", premiumTierFloor: null } });
  const m = await watchAllowance(member.db as never, { email: "paid@x.com", account: null, cardIds: ["new"], on: true });
  assert.deepEqual(m.allowed, ["new"]);
  // A signed-in free account is not re-checked by address.
  const acct = stubDb({ distinct: 10, owner: { isAdmin: true, premiumUntil: null } });
  const a = await watchAllowance(acct.db as never, { email: "a@x.com", account: free, cardIds: ["new"], on: true });
  assert.deepEqual(a.blocked, ["new"]);
  assert.ok(!acct.calls.some((c) => c.op === "user"));
});

test("a +tag or dotted-Gmail alias of an address that watches ten is at the limit too (one inbox, one allowance)", async () => {
  assert.equal(canonicalWatchEmail("Alice+1@Gmail.com"), "alice@gmail.com");
  assert.equal(canonicalWatchEmail("a.l.ice+deals@googlemail.com"), "alice@gmail.com");
  assert.equal(canonicalWatchEmail("bob+x@example.com"), "bob@example.com");
  assert.equal(canonicalWatchEmail("b.o.b@example.com"), "b.o.b@example.com", "dots only fold on Gmail");
  assert.equal(canonicalWatchEmail("+x@example.com"), "+x@example.com", "nothing left of the local part: untouched");

  // alice@gmail.com already watches 10 distinct cards; alice+1 tries an 11th.
  const s = stubDb({ distinct: FREE_WATCHLIST_LIMIT, owner: null });
  const r = await watchAllowance(s.db as never, { email: "alice+1@gmail.com", account: null, cardIds: ["new"], on: true });
  assert.deepEqual(r.blocked, ["new"]);
  assert.equal(r.count, FREE_WATCHLIST_LIMIT);
  const held = s.calls.find((c) => c.op === "findMany")!.args as { where: unknown };
  assert.deepEqual(held.where, { AND: [{ email: { in: ["alice+1@gmail.com", "alice@gmail.com"] } }, { cardId: { in: ["new"] } }] });
  const raw = s.calls.find((c) => c.op === "raw")!.args as { sql: string; values: unknown[] };
  assert.match(raw.sql, /WHERE "email" = ANY\(\?\)$/, "one equality lookup over both forms, no LIKE");
  assert.deepEqual(raw.values, [["alice+1@gmail.com", "alice@gmail.com"]]);
  // Both forms are checked for a paying owner, so a member's alias stays unlimited.
  const lookups = s.calls.filter((c) => c.op === "user").map((c) => (c.args as { where: { email: string } }).where.email);
  assert.deepEqual(lookups, ["alice+1@gmail.com", "alice@gmail.com"]);

  // A card the inbox already watches is grandfathered through the alias.
  const again = await watchAllowance(stubDb({ rows: [{ cardId: "have" }], distinct: 14 }).db as never, { email: "alice+1@gmail.com", account: null, cardIds: ["have"], on: true });
  assert.deepEqual(again.allowed, ["have"]);

  // A paying member whose account is the base address: the alias is unlimited.
  const paid = await watchAllowance(
    stubDb({ distinct: 30, owner: { isAdmin: false, premiumUntil: PAID_UNTIL, premiumTier: "plus", premiumTierFloor: null } }).db as never,
    { email: "alice+1@gmail.com", account: null, cardIds: ["new"], on: true },
  );
  assert.deepEqual(paid.allowed, ["new"]);

  // A signed-in account is still counted by its own address only.
  const acct = stubDb({ distinct: 3 });
  await watchAllowance(acct.db as never, { email: "alice+1@gmail.com", account: free, cardIds: ["new"], on: true });
  const acctRaw = acct.calls.find((c) => c.op === "raw")!.args as { values: unknown[] };
  assert.deepEqual(acctRaw.values, ["alice+1@gmail.com", "u1"]);
});

// ── The routes ─────────────────────────────────────────────────────────────

test("every route that creates a watch or a portfolio card enforces the limit, before writing", () => {
  const watch = code("src/app/api/alerts/watchlist/route.ts");
  const wAt = watch.indexOf("await watchAllowance(prisma, { email: user.email, account: user, cardIds: [card.id] })");
  assert.ok(wAt > 0);
  assert.ok(wAt < watch.indexOf("computeAlertPrices(") && wAt < watch.indexOf("prisma.priceAlert.upsert"), "checked before the price read and the write");
  assert.match(watch, /freeLimitBody\("watchlist", allowance\.count \?\? allowance\.limit\), \{ status: FREE_LIMIT_STATUS \}/);

  const sub = code("src/app/api/alerts/subscribe/route.ts");
  assert.match(sub, /await watchAllowance\(prisma, \{ email, account: userId && me \? me : null, cardIds: cards\.map\(\(c\) => c\.id\) \}\)/);
  assert.match(sub, /const fresh = cards\.filter\(\(c\) => !watched\.has\(c\.id\) && allowedIds\.has\(c\.id\)\);/, "only allowed cards are written");
  assert.ok(sub.indexOf("watchAllowance(") < sub.indexOf("prisma.priceAlert.createMany"));
  assert.match(sub, /status: FREE_LIMIT_STATUS/);

  const coll = code("src/app/api/collection/route.ts");
  assert.match(coll, /await portfolioAllowance\(prisma, user, \[card\.id\]\)/);
  assert.ok(coll.indexOf("portfolioAllowance(") < coll.indexOf("addCopies("));
  assert.match(coll, /freeLimitBody\("portfolio", allowance\.count \?\? allowance\.limit\), \{ status: FREE_LIMIT_STATUS \}/);

  const imp = code("src/app/api/collection/import/route.ts");
  assert.match(imp, /await portfolioAllowance\(prisma, user, \[\.\.\.qtyByCard\.keys\(\)\]\)/);
  assert.match(imp, /for \(const id of allowance\.blocked\) qtyByCard\.delete\(id\);/, "skipped cards are never written");
  assert.match(imp, /limitSkipped: allowance\.blocked\.length/, "and reported");
  assert.ok(imp.indexOf("portfolioAllowance(") < imp.indexOf("addCopies("));
});

test("there is no other path that creates a watch or a portfolio card", () => {
  const walk = (d: string): string[] =>
    readdirSync(join(ROOT, d)).flatMap((n) => {
      const p = `${d}/${n}`;
      return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  const creators = walk("src").filter((f) =>
    /\b(priceAlert|collectionCard)\.(create|createMany|upsert)\(|INSERT INTO "(PriceAlert|CollectionCard)"/.test(read(f)),
  );
  assert.deepEqual(creators.sort(), [
    "src/app/api/alerts/subscribe/route.ts",
    "src/app/api/alerts/watchlist/route.ts",
    "src/lib/collection-add.ts", // collectionRowStore: called only by the two collection routes above
  ]);
  const rowStoreUsers = walk("src").filter((f) => /collectionRowStore\(/.test(read(f)) && f !== "src/lib/collection-add.ts");
  assert.deepEqual(rowStoreUsers.sort(), ["src/app/api/collection/import/route.ts", "src/app/api/collection/route.ts"]);
});

// ── The upgrade prompt, where the limit is hit ─────────────────────────────

test("the at-the-limit panel sells Plus from the add that hit the limit, on every add surface", () => {
  for (const s of LIMIT_SURFACES) assert.ok(isPremiumSurface(s), s);
  const panel = code("src/components/FreeLimitPanel.tsx");
  assert.match(panel, /<PremiumButton tier="plus" surface=\{`limit:\$\{kind\}`\} \/>/);
  for (const [f, re] of [
    ["src/components/PriceWatchButton.tsx", /watch\(cardId, country, \{ onLimit: setLimit \}\)[\s\S]*<FreeLimitPopover/],
    ["src/components/PriceDropAlertCta.tsx", /onLimit: setLimit[\s\S]*<FreeLimitPanel kind="watchlist"/],
    ["src/components/PriceAlertModal.tsx", /res\.status === FREE_LIMIT_STATUS[\s\S]*<FreeLimitPanel kind="watchlist"/],
    ["src/components/QuickView.tsx", /res\.status === FREE_LIMIT_STATUS[\s\S]*<FreeLimitPanel kind="portfolio"/],
    ["src/components/MyCollection.tsx", /res\.status === FREE_LIMIT_STATUS[\s\S]*<FreeLimitPanel kind="portfolio"[\s\S]*result\.limitSkipped[\s\S]*<FreeLimitPanel kind="portfolio"/],
  ] as const) {
    assert.match(code(f), re, f);
  }
  // The shared watch() pre-checks from what the page already holds — but the
  // id Set can miss a card the account already watches (an email-only row,
  // anything past the newest 500), so a pre-check block is never final: the
  // request still goes to the route (without the optimistic flip) and the
  // route's 402 or success decides. Grandfathering is the server's call.
  const hook = code("src/lib/use-watchlist.ts");
  const pre = hook.indexOf('wouldHitFreeLimit("watchlist", { paid: me.premium, held: watched, cardId })');
  assert.ok(pre > 0);
  const preBlock = hook.slice(pre, hook.indexOf("const prev = watched", pre));
  assert.match(preBlock, /await postWatch\(cardId, market\)[\s\S]*if \(res\?\.ok\)[\s\S]*return true;[\s\S]*await reportLimit\(res, cardId, opts\?\.onLimit\)[\s\S]*return false;/);
  assert.doesNotMatch(preBlock, /freeLimitBody\(/, "no locally invented 402");
  assert.match(hook, /res\?\.status !== FREE_LIMIT_STATUS/);
  // The quiet counters.
  assert.match(code("src/components/Watchlist.tsx"), /showFreeLimitCounter\("watchlist", watchedCards, premium\)/);
  assert.match(code("src/components/MyCollection.tsx"), /showFreeLimitCounter\("portfolio", distinctCards, premium\)/);
});

test("the heart's popover is visible from every host: above every overlay, flipped above an anchor near the bottom", () => {
  const Z = { rail: 45, header: 40, bottombar: 40, dropdown: 50, overlay: 60, nudge: 70, toast: 80, sheet: 85, menu: 95, modal: 120 };
  const tokens = read("src/lib/motion-tokens.ts");
  for (const [k, v] of Object.entries(Z)) assert.match(tokens, new RegExp(`\\b${k}: ${v},`), `Z.${k} is ${v}`);
  assert.equal(FREE_LIMIT_POPOVER.zClass, `z-${FREE_LIMIT_POPOVER.zToken}`);
  const z = Z[FREE_LIMIT_POPOVER.zToken];
  for (const host of ["overlay", "sheet", "menu", "bottombar", "nudge"] as const) assert.ok(z > Z[host], `outranks Z.${host}`);
  const panel = code("src/components/FreeLimitPanel.tsx");
  assert.match(panel, /className=\{`\$\{FREE_LIMIT_POPOVER\.zClass\} shadow-2xl`\}/);
  assert.doesNotMatch(panel, /\bz-50\b/);
  assert.match(panel, /freeLimitPopoverTop\(r, h, window\.innerHeight\)/, "placement reads the viewport height");

  // Room below: 8px under the anchor.
  assert.equal(freeLimitPopoverTop({ top: 100, bottom: 140 }, 190, 844), 148);
  // The phone buy bar's heart (y 788–836 of 844): above it, fully on screen.
  const top = freeLimitPopoverTop({ top: 788, bottom: 836 }, 187, 844);
  assert.equal(top, 788 - 8 - 187);
  assert.ok(top + 187 <= 844 - 16);
  // No room either way: clamped inside the viewport, never off the top.
  assert.equal(freeLimitPopoverTop({ top: 40, bottom: 80 }, 190, 250), 16);

  // QuickView (a Dialog) renders the inline panel instead of the popover.
  assert.match(code("src/components/QuickView.tsx"), /<PriceWatchButton cardId=\{card\.id\} variant="responsive" limitInline \/>/);
  assert.match(code("src/components/PriceWatchButton.tsx"), /limitInline \? \(\s*<FreeLimitPanel kind="watchlist"/);
});

test("the email-only limit phase promises nothing a free member can't have", () => {
  const modal = code("src/components/PriceAlertModal.tsx");
  const limitPhase = modal.slice(modal.indexOf('phase === "limit"'), modal.indexOf('phase === "error"'));
  assert.doesNotMatch(limitPhase, /as many cards|unlimited/i, "signing in doesn't lift a free account's limit");
  assert.match(limitPhase, /Already a Plus or Premium member\?/);
});

test("the /tools FAQ says a free account's watchlist and portfolio are unlimited (2026-10-26)", () => {
  const tools = code("src/app/tools/page.tsx");
  assert.equal((tools.match(/adds an unlimited watchlist with weekly new-low alerts, an unlimited portfolio/g) ?? []).length, 2);
  assert.match(tools, /Plus adds an unlimited watchlist and portfolio/);
  assert.match(tools, /Premium adds an unlimited watchlist and portfolio/);
  assert.doesNotMatch(tools, /\b10 cards\b|\b50 cards\b/, "no hand-typed numbers");
});

// ── Best Basket leads with the list's own saving, in money ─────────────────

test("the basket saving line: real money at or above $1, no saving claim below it", () => {
  const fmt = (c: number) => `$${(c / 100).toFixed(2)}`;
  assert.equal(BASKET_SAVING_MIN_CENTS, 100);
  const line = basketSavingPitch(1420, fmt, { plusMember: false, priceLabel: PREMIUM_PRICE_LABEL })!;
  assert.equal(
    line,
    `The store-by-store plan saves you $14.20 on this list compared with buying each card's cheapest copy separately. Unlock it for ${PREMIUM_PRICE_LABEL}.`,
  );
  assert.match(basketSavingPitch(100, fmt, { plusMember: false, priceLabel: "x" })!, /\$1\.00/);
  const upgrade = basketSavingPitch(1420, fmt, { plusMember: true, priceLabel: PREMIUM_PRICE_LABEL })!;
  assert.match(upgrade, /saves you \$14\.20[\s\S]*Upgrade to Premium to unlock it\./, "Plus members see the same, as an upgrade");
  for (const small of [99, 40, 0, -250, NaN]) {
    assert.equal(basketSavingPitch(small, fmt, { plusMember: false, priceLabel: "x" }), null, `${small}: no saving claim`);
  }
  const ui = code("src/components/BestBasket.tsx");
  assert.match(
    ui,
    /basketSavingPitch\(r\.savedCents, fmt, \{\s*plusMember: premium && tier === "plus",\s*priceLabel: PREMIUM_PRICE_LABEL,\s*freePlansLeft: freePlans && onReveal \? left : 0,\s*\}\)/,
    "the user's own computed saving, nothing else"
  );
  // With a free plan left this month (2026-10-22) the line points at it instead of asking for money.
  assert.match(basketSavingPitch(1420, fmt, { plusMember: false, priceLabel: "x", freePlansLeft: 2 })!, /saves you \$14\.20[\s\S]*one of your free plans below\./);
  assert.match(ui, /<PremiumButton surface="limit:basket" \/>/);
});

// ── No popup or header upsells ─────────────────────────────────────────────

test("no corner Premium slider and no signed-out popup; the header callout and the at-limit prompts remain", () => {
  // Removed with the free limits on 2026-09-28 ("not in popups and headers");
  // restored 2026-09-29 at the owner's request ("make the sign up and premium
  // slider instant. I want to bring the instant feature back"). Only the
  // slide-in came back: the header, rail and account menu stay plain "Pricing"
  // links (next test), and the at-limit prompts stay where the limit is hit.
  // REMOVED AGAIN 2026-10-25 (owner: "get rid of the slider, premium slider, it's
  // not working"): the header's Pricing link carries a short callout instead.
  assert.ok(!existsSync(join(ROOT, "src/components/PremiumSlideIn.tsx")), "the slider is gone");
  const layout = code("src/app/layout.tsx");
  assert.doesNotMatch(layout, /<PremiumSlideIn/, "not mounted");
  // The callout went too, 2026-11-03 (owner: no Premium or sign-up sliders).
  assert.doesNotMatch(code("src/components/GetPremiumLink.tsx"), /PricingNudge/, "no header callout");
  // The signed-out sign-up popup stayed beside it until 2026-09-30, when the
  // owner removed it altogether: sign-up prompts are page content now
  // (InlineSignupPrompt; tests/signup-inline.test.ts).
  assert.doesNotMatch(layout, /SignupPromoPopup/, "no signed-out sign-up popup in the layout");
  assert.match(code("src/components/FreeLimitPanel.tsx"), /limit:/, "the at-limit upgrade prompt is still there");
});

test("the rail and account menu link to /premium plainly; the header sells it (2026-10-15)", () => {
  // The HEADER left this rule on 2026-10-15 (owner: "get premium … shiny …
  // constantly catching your attention"): it carries GetPremiumLink, the gold
  // .premium-cta, in both slots. The rail and the account menu stay plain.
  const nav = code("src/components/Navbar.tsx");
  assert.match(nav, /<PremiumMenu className="hidden shrink-0 min-\[350px\]:block lg:hidden" \/>/, "the phone and tablet slot: the same drop-down");
  assert.match(nav, /<PremiumMenu className="max-lg:hidden/, "from lg a drop-down of everything in Premium (owner, 2026-12-25)");
  assert.match(code("src/components/GetPremiumLink.tsx"), /premium-cta/);
  // The rail's own plain "Pricing" row went with the rail on 2026-11-13; the account menu's stays.
  for (const f of ["src/components/UserMenu.tsx"]) {
    const c = code(f);
    const links = [...c.matchAll(/<PremiumNavLink[\s\S]*?<\/PremiumNavLink>/g)].map((m) => m[0]);
    assert.ok(links.length > 0, `${f}: /premium stays reachable`);
    for (const l of links) {
      assert.doesNotMatch(l, /text-gold|border-gold|bg-gold|premium-shimmer|✦/, `${f}: ${l.slice(0, 80)}`);
      assert.match(l, />\s*(Pricing|<NavIcon[^>]*\/>\s*<span[^>]*>Pricing<\/span>)\s*</, `${f}: labelled Pricing`);
    }
  }
  // The tool walls stay: they are where people hit a limit.
  for (const f of ["src/app/tools/deal-finder/page.tsx", "src/app/tools/rising/page.tsx", "src/app/tools/demand/page.tsx"]) {
    assert.match(read(f), /<PremiumButton|PremiumGate|surface="gate:/, `${f} keeps its wall`);
  }
});

// ── Copy ───────────────────────────────────────────────────────────────────

test("no surface quotes a free limit while they are off, and price comparison stays free (2026-10-26)", () => {
  assert.equal(FREE_LIMITS_ON, false, "Premium: Collectr's model at $3.99 — the tracker is free");
  const row = (f: string) => TIER_COMPARISON.find((r) => r.feature === f)!;
  assert.deepEqual(
    { ...row("Watchlist & new-low alerts") },
    { feature: "Watchlist & new-low alerts", account: "Unlimited", plus: "Unlimited", premium: "Unlimited" },
  );
  const port = row("Portfolio — value, P&L, CSV & replacement cost");
  assert.equal(port.account, "Unlimited");
  assert.equal(port.plus, "Unlimited");
  assert.equal(port.premium, "Unlimited");
  const compare = row("Compare prices across every store + eBay");
  assert.deepEqual([compare.account, compare.plus, compare.premium], [true, true, true], "price comparison: free for everyone");

  // /premium carries no FAQ since 2026-10-25 ("one plan table and one
  // comparison"): its limits are the comparison's cells, read from TIER_COMPARISON.
  for (const f of [
    "src/lib/articles.ts",
    "src/app/llms.txt/route.ts",
    "src/lib/email.ts",
    "src/app/alerts/page.tsx",
  ]) {
    assert.doesNotMatch(code(f), /\$\{FREE_(WATCHLIST|PORTFOLIO)_LIMIT\}|\{FREE_(WATCHLIST|PORTFOLIO)_LIMIT\}/, `${f} quotes a free limit that is off`);
    // "Side deck … 10 cards" is a tournament rule (lib/articles.ts' side-deck
    // guide), not a tier limit.
    const text = code(f).replace(/side deck[^\n]*/gi, "");
    assert.doesNotMatch(text, /\b(10|ten) (watched )?cards\b|\b50 (portfolio )?cards\b/i, `${f} hand-types a limit`);
  }
  // Bumped 2026-09-29 for the plans-first /premium (DECISIONS.md, "/premium: plans
  // first, a fifth of the words"); the free limits are unchanged on every surface above.
  // "nudges-2026-09-29" since the value-first nudges, then "trial-2026-09-30" for the $1 first month (DECISIONS.md, "A $1 first month for both tiers"),
  // then "signup-inline-2026-09-30" when the sign-up slider was removed ("The sign-up slider is gone"); plans and prices unchanged;
  // then "search-caps-2026-10-09" when search was metered again and the plans gained history, graded and auction rows.
  // then "search-caps-2026-10-15" when the allowance was loosened to 25 / 100 / 500,
  // then "signup-card-2026-10-16" when the sign-up card moved to the 2nd page,
  // then "akali-slider-2026-10-17" when one Akali slider replaced both corner cards,
  // then "premium-simple-2026-10-17" when /premium became plan cards and a ticks-only table,
  // then "premium-limits-2026-10-22" when the table showed real limits, the cards
  // regained taglines and bullets, and Best Basket gave 3 free plans a month.
  // then "one-plan-2026-10-23" when Plus went off sale and Premium went back to $9.99
  // then "rebrand-2026-10-23": the "Never overpay" promise, live proof and outcome cards
  // then "one-table-2026-10-25": /premium is the plan table and the comparison, nothing else
  // then "pro-2026-10-26": Premium is Premium at $3.99, and the watchlist and portfolio are free and unlimited
  // then "pro-theme-2026-11-02": the same plan, the page restyled
  // then "pro-trial-2026-11-03": a free 3-day trial
  assert.equal(PREMIUM_COPY_VERSION, "pro-499-14day-2026-11-05"); // then "pro-499-14day-2026-11-05": August's $4.99 + 14 days free again
});
