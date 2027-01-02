import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withListUnsubscribe } from "../src/lib/email";
import {
  MIN_DROPS,
  MAX_ROWS,
  PER_SITE,
  WEEKLY_DROP_SITES,
  buildIssue,
  hubInvite,
  pickIssue,
  regionOf,
  sentKey,
  weeklyDropAudience,
  weeklyDropCampaign,
  weeklyDropEdition,
  type SisterDropIn,
} from "../src/lib/weekly-drop";
import { SISTER_ALERT_SITES } from "../src/lib/sister-alerts/sites";

const drop = (id: string, n: string, was: number, now: number): SisterDropIn => ({ id, n, u: `/{r}/p/${id}`, was, now });

test("one issue per ISO week, Monday to Sunday", () => {
  assert.equal(weeklyDropEdition(new Date("2026-12-03T07:00:00Z")), "2026-W49");
  assert.equal(weeklyDropEdition(new Date("2026-12-06T23:59:00Z")), "2026-W49");
  assert.equal(weeklyDropEdition(new Date("2026-12-07T00:00:00Z")), "2026-W50");
  assert.equal(weeklyDropEdition(new Date("2027-01-01T00:00:00Z")), "2026-W53");
  assert.equal(weeklyDropCampaign("2026-W49"), "weekly-drop-2026-W49");
});

test("the audience: accounts and subscribers once, minus opt-outs, the site digests' own subscribers, admins, seeds and the sent", () => {
  const users = [
    { email: "A@x.com", preferredCountry: "GB", isAdmin: false },
    { email: "admin@x.com", preferredCountry: "US", isAdmin: true },
    { email: "seed@tcgempire.au", preferredCountry: "AU", isAdmin: false },
    { email: "out@x.com", preferredCountry: "AU", isAdmin: false },
    { email: "wk@x.com", preferredCountry: "US", isAdmin: false },
    { email: "done@x.com", preferredCountry: "US", isAdmin: false },
  ];
  const subscribers = [
    { email: "a@x.com", market: "AU" }, // same address as the account: counted once, the account's market wins
    { email: "sub@x.com", market: "AU" },
    { email: "zz@x.com", market: "XX" },
  ];
  const r = weeklyDropAudience({
    users,
    subscribers,
    optedOut: new Set(["out@x.com"]),
    alreadyWeekly: new Set(["wk@x.com"]),
    sentKeys: new Set([sentKey("2026-W49", "done@x.com")]),
    edition: "2026-W49",
  });
  assert.deepEqual(r.pending.map((p) => p.email).sort(), ["a@x.com", "sub@x.com", "zz@x.com"]);
  assert.equal(r.pending.find((p) => p.email === "a@x.com")!.region, "UK");
  assert.equal(r.pending.find((p) => p.email === "zz@x.com")!.region, "US");
  assert.equal(r.optedOut, 1);
  assert.equal(r.alreadyWeekly, 1);
  assert.equal(r.alreadySent, 1);
  assert.equal(r.eligible, 4, "a, sub, zz and the one already sent: not the admin, the seed, the opted-out or the site-digest subscriber");
  // The same issue next week is a new key.
  assert.notEqual(sentKey("2026-W49", "a@x.com"), sentKey("2026-W50", "a@x.com"));
  assert.doesNotMatch(sentKey("2026-W49", "a@x.com"), /a@x/);
});

test("the audience order is fixed, so a pilot of the first N is stable and a later batch continues it", () => {
  const users = Array.from({ length: 30 }, (_, i) => ({ email: `u${i}@x.com`, preferredCountry: "US", isAdmin: false }));
  const input = { users, subscribers: [], optedOut: new Set<string>(), alreadyWeekly: new Set<string>(), sentKeys: new Set<string>(), edition: "2026-W49" };
  const first = weeklyDropAudience(input).pending.map((p) => p.email);
  const again = weeklyDropAudience({ ...input, users: [...users].reverse() }).pending.map((p) => p.email);
  assert.deepEqual(first, again);
  const pilot = first.slice(0, 5);
  const next = weeklyDropAudience({ ...input, sentKeys: new Set(pilot.map((e) => sentKey("2026-W49", e))) }).pending.map((p) => p.email);
  assert.deepEqual(next, first.slice(5));
});

test("regions: GB is the UK, an unknown market is the US", () => {
  assert.equal(regionOf("gb"), "UK");
  assert.equal(regionOf("AU"), "AU");
  assert.equal(regionOf(null), "US");
  assert.equal(regionOf("DE"), "US");
});

test("an issue is only real drops, capped, and never padded: fewer than three means no email", () => {
  const sister = {
    tcgprices: [drop("a", "Box A", 10000, 8000), drop("b", "Box B", 5000, 4000), drop("c", "Box C", 3000, 2500), drop("d", "Box D", 2000, 1500)],
    dex: [drop("e", "Box E", 20000, 15000)],
    mtg: [drop("bad", "Not a drop", 1000, 1200)], // a rise is never a drop
  };
  const issue = pickIssue({ region: "US", edition: "2026-W49", sister, rift: [] })!;
  assert.equal(issue.rows.length, 4, `${PER_SITE} from TCG Prices, 1 from Dex, none from MTG`);
  assert.equal(issue.top.name, "Box E", "the biggest percentage leads the subject");
  assert.equal(issue.top.pct, 25);
  assert.deepEqual(issue.sites, ["TCG Prices", "DexCompare"]);
  assert.equal(pickIssue({ region: "US", edition: "2026-W49", sister: { tcgprices: [drop("a", "A", 100, 80)], dex: [drop("e", "E", 100, 70)] }, rift: [] }), null, `fewer than ${MIN_DROPS} drops`);
  assert.equal(pickIssue({ region: "US", edition: "2026-W49", sister: {}, rift: [] }), null);
});

test("RiftCompare's own drops join the issue and the issue is capped", () => {
  const rift = [
    { name: "Jinx", path: "/card/jinx-1", nowCents: 1250, pct: -12.4, currency: "USD" },
    { name: "Rising card", path: "/card/up", nowCents: 900, pct: 20, currency: "USD" },
    { name: "Too good to be true", path: "/card/wow", nowCents: 100, pct: -61, currency: "USD" },
    { name: "Bad path", path: "https://evil.example/x", nowCents: 900, pct: -30, currency: "USD" },
  ];
  const issue = pickIssue({ region: "US", edition: "2026-W49", sister: { tcgprices: [drop("a", "A", 100000, 80000), drop("b", "B", 5000, 4000)] }, rift })!;
  const jinx = issue.rows.find((r) => r.site === "rift")!;
  assert.equal(jinx.name, "Jinx");
  assert.equal(jinx.pct, 12);
  assert.equal(jinx.now, "US$12.50");
  assert.equal(jinx.was, null);
  assert.ok(!issue.rows.some((r) => r.name === "Rising card" || r.name === "Bad path" || r.name === "Too good to be true"));
  const many: Record<string, SisterDropIn[]> = {};
  for (const k of WEEKLY_DROP_SITES) many[k] = [1, 2, 3].map((i) => drop(`${k}${i}`, `${k} ${i}`, 10000, 8000));
  assert.equal(pickIssue({ region: "US", edition: "2026-W49", sister: many, rift })!.rows.length, MAX_ROWS);
});

test("only card-side sites can fill an issue: the two sides of the network never meet", () => {
  for (const k of WEEKLY_DROP_SITES) {
    const s = SISTER_ALERT_SITES.find((x) => x.key === k)!;
    assert.equal(s.group, "cards", `${k} is a card site`);
    assert.ok(!s.quiet, `${k} is not a site whose emails never name RiftCompare`);
  }
});

test("the email: real links on our own pages with the issue's campaign, a one-click opt-out, the postal address, the Discord hub and no eBay or Amazon", () => {
  const sister = { tcgprices: [drop("a", "Box <A> & Co", 10000, 8000), drop("b", "Box B", 5000, 4000)], dex: [drop("e", "Box E", 20000, 15000)] };
  const issue = pickIssue({ region: "AU", edition: "2026-W49", sister, rift: [] })!;
  const mail = buildIssue(issue, { region: "AU", edition: "2026-W49", unsubUrl: "https://riftcompare.com/announcements/unsubscribe?token=t", oneClickUrl: "https://riftcompare.com/api/announcements/unsubscribe?token=t" });
  assert.match(mail.subject, /Price drops this week: Box E, down 25%/);
  assert.match(mail.html, /A\$150\.00/);
  assert.match(mail.html, /Box &lt;A&gt; &amp; Co/, "names are escaped");
  assert.match(mail.html, /utm_source=weekly-drop/);
  assert.match(mail.html, /utm_campaign=weekly-drop-2026-W49/);
  assert.match(mail.html, /utm_content=tcgprices/);
  assert.match(mail.html, /https:\/\/tcgprices\.app\/au\/p\/a\?/, "{r} is the recipient's region");
  assert.match(mail.html, /Unsubscribe in one click/);
  assert.match(mail.html, /12 York Rd, Kellyville NSW 2155, Australia/);
  assert.match(mail.html, /https:\/\/discord\.gg\/cdJEpmuTW2/);
  assert.doesNotMatch(mail.html + mail.text, /Deal Planet|MXZBQudnxc/, "Deal Planet is folded into the hub (2026-12-08)");
  assert.match(mail.text, /Unsubscribe: https:\/\/riftcompare\.com\/announcements\/unsubscribe\?token=t/);
  assert.doesNotMatch(mail.html + mail.text, /ebay\.|amazon\.|amzn\.|tcgplayer\.com|impact/i, "no tracked store link sits in the email: EPN allows none in email");
  assert.equal(mail.headers["List-Unsubscribe"], "<https://riftcompare.com/api/announcements/unsubscribe?token=t>");
  assert.equal(mail.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  // A marketing send needs the header: the sender's gate accepts this one.
  assert.ok(withListUnsubscribe({ marketing: true, headers: mail.headers }));
  // Every link in the email is https and one of ours or the hub's.
  const hosts = new Set([...mail.html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => new URL(m[1]!.replace(/&amp;/g, "&")).hostname));
  for (const h of hosts) assert.match(h, /^(tcgprices\.app|dexcompare\.io|riftcompare\.com|discord\.gg)$/);
});

test("the hub invite can be changed without a deploy, but only to a discord.gg link", () => {
  assert.equal(hubInvite({}), "https://discord.gg/cdJEpmuTW2");
  assert.equal(hubInvite({ HUB_INVITE: "https://discord.gg/abc-123" }), "https://discord.gg/abc-123");
  assert.equal(hubInvite({ HUB_INVITE: "https://evil.example/x" }), "https://discord.gg/cdJEpmuTW2");
});

test("the route and the job are wired safely: secret-only, owner-chosen test address, dry unless live, one send source", () => {
  const route = readFileSync("src/app/api/cron/weekly-drop/route.ts", "utf8");
  assert.match(route, /CRON_SECRET/);
  assert.match(route, /liveRoute\(handle\)/);
  const server = readFileSync("src/lib/weekly-drop-server.ts", "utf8");
  assert.match(server, /const to = CONTACT_EMAIL/, "the test copy goes to the company inbox, chosen on the server");
  assert.doesNotMatch(server, /ownerEmail/, "never to the owner (2026-12-27)");
  const load = server.slice(server.indexOf("async function loadAudience"), server.indexOf("function fromAddress"));
  assert.doesNotMatch(load, /\.catch\(/, "an opt-out list that cannot be read stops the run");
  assert.match(server, /marketingStop\(now\)/);
  assert.match(server, /claimPace\(prisma, r\.email, now\)/);
  assert.match(server, /campaign: "weekly-drop"/);
  assert.doesNotMatch(server, /searchParams|req\./, "no address ever comes from a request");
  const wf = readFileSync(".github/workflows/weekly-drop.yml", "utf8");
  assert.match(wf, /WEEKLY_DROP_LIVE/);
  assert.match(wf, /if \[ "\$LIVE" = "on" \] && .*; then MODE=send; LIMIT=240; else MODE=dry/);
  assert.match(wf, /\[ "\$D" -ge 20270106 \]/, "the first issue is the week of 4 January 2027");
  // Owner 2026-12-12: live unless the variable says otherwise; "off" still stops it.
  assert.match(wf, /LIVE: \$\{\{ vars\.WEEKLY_DROP_LIVE \|\| 'on' \}\}/);
  assert.doesNotMatch(wf, /schedule:[\s\S]*\*\/\d/, "a schedule, never a tight loop");
  // Back on 2027-01-02 (Bill: email to retain users): one batch a day, Wednesday to Sunday.
  assert.match(wf, /cron: "17 13 \* \* 3-7"/);
});

// ── Test lf1: "your game first" (weekly usage thread, 16 Dec 2026) ──
import { leadArm as lf1Arm, leadFirst as lf1First, leadSiteOf as lf1Site } from "../src/lib/weekly-drop";

test("lf1: the lead site comes from where the account was made", () => {
  assert.equal(lf1Site("sister:dex:giveaway"), "dex");
  assert.equal(lf1Site("sister:mtg"), "mtg");
  assert.equal(lf1Site("sister:scent"), null); // not a card site: the mix
  assert.equal(lf1Site("giveaway"), "rift");
  assert.equal(lf1Site(null), null);
});

test("lf1: leadFirst only reorders, and the subject row is the lead site's biggest drop", () => {
  const row = (site: string, pct: number) => ({ site, siteName: site, name: `${site}-${pct}`, now: "$1", was: "$2", pct, href: "https://x" });
  const issue = { rows: [row("tcgprices", 40), row("dex", 10), row("dex", 20), row("mtg", 30)], top: row("tcgprices", 40), sites: ["tcgprices", "dex", "mtg"] };
  const out = lf1First(issue, "dex");
  assert.deepEqual(out.rows.map((r) => r.name), ["dex-10", "dex-20", "tcgprices-40", "mtg-30"]);
  assert.equal(out.top.name, "dex-20");
  assert.equal(out.rows.length, issue.rows.length);
  assert.equal(lf1First(issue, "lorcana"), issue); // no rows of its own: unchanged
  assert.equal(lf1First(issue, null), issue);
});

test("lf1: arms are fixed per address and roughly half and half", () => {
  assert.equal(lf1Arm("A@b.com "), lf1Arm("a@b.com"));
  let lead = 0;
  for (let i = 0; i < 2000; i++) if (lf1Arm(`p${i}@example.com`) === "lead") lead++;
  assert.ok(lead > 900 && lead < 1100, `lead ${lead}`);
});

// ── Only people who still come, once a week, one goodbye (2 Jan 2027) ──
import { lastIssueKey, premiumLine } from "../src/lib/weekly-drop";

test("active members get it, quiet ones one last issue, gone and brand-new ones none; a subscriber always counts as active", () => {
  const now = Date.parse("2027-01-06T13:00:00Z");
  const ago = (d: number) => new Date(now - d * 86_400_000);
  const u = (email: string, created: number, active: number | null, premium = false) => ({ email, preferredCountry: "US", isAdmin: false, createdAt: ago(created), lastActiveAt: active === null ? null : ago(active), lastLoginAt: null, premium });
  const input = {
    users: [u("active@x.com", 200, 5), u("quiet@x.com", 200, 45), u("told@x.com", 200, 45), u("gone@x.com", 200, 120), u("new@x.com", 4, 1), u("soon@x.com", 200, 2), u("paid@x.com", 200, 2, true), u("sub@x.com", 300, 250)],
    subscribers: [{ email: "sub@x.com", market: "US" }],
    optedOut: new Set<string>(),
    alreadyWeekly: new Set<string>(),
    sentKeys: new Set<string>(),
    edition: "2027-W01",
    tooSoon: (e: string) => e === "soon@x.com",
    lastKeys: new Set([lastIssueKey("told@x.com")]),
    now,
  };
  const r = weeklyDropAudience(input);
  assert.deepEqual(r.pending.map((p) => p.email).sort(), ["active@x.com", "paid@x.com", "quiet@x.com", "sub@x.com"]);
  assert.deepEqual(r.pending.filter((p) => p.last).map((p) => p.email), ["quiet@x.com"]);
  assert.equal(r.pending.at(-1)!.email, "quiet@x.com", "active readers go first");
  assert.ok(r.pending.find((p) => p.email === "paid@x.com")!.premium);
  assert.deepEqual([r.gone, r.tooSoon, r.lastIssues], [2, 2, 1]);
});

test("the issue: the goodbye, the monthly choice and one Premium line are drawn only when they apply", () => {
  const issue = pickIssue({ region: "US", edition: "2027-W01", sister: { dex: [drop("a", "A", 10000, 8000), drop("b", "B", 5000, 4000), drop("c", "C", 9000, 6000)] }, rift: [] })!;
  const base = { region: "US" as const, edition: "2027-W01", unsubUrl: "https://riftcompare.com/u", oneClickUrl: "https://riftcompare.com/o" };
  const plain = buildIssue(issue, base);
  assert.doesNotMatch(plain.html + plain.text, /last of these emails|See Premium|once a month/i);
  const during = Date.parse("2027-01-08T00:00:00Z");
  const full = buildIssue(issue, { ...base, last: true, howOftenUrl: "https://riftcompare.com/announcements/how-often?token=t", premium: premiumLine("2027-W01", "dex", during) });
  for (const body of [full.html, full.text]) {
    assert.match(body, /last of these emails/);
    assert.match(body, /how-often\?token=t/);
    assert.match(body, /https:\/\/dexcompare\.io\/premium\?utm_source=weekly-drop/);
    assert.match(body, /20% off your first 12 months/);
  }
  assert.doesNotMatch(premiumLine("2027-W02", null, Date.parse("2027-01-12T00:00:00Z")).line, /New Year/, "the offer line ends with the offer");
  assert.match(premiumLine("2027-W02", "rift", during).href, /^https:\/\/riftcompare\.com\/premium/);
});
