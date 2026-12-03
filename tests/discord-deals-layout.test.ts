import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ALL_CHANNELS, AUTOMOD, BOT_PERMISSIONS, DEALS_LAYOUT, FORUM_TAGS, ONBOARDING_DEFAULTS, P, REFERRAL_PATTERNS, REGIONS, WELCOME_ROOMS, bare, botInviteUrl, planSetup, T } from "../src/lib/discord/deals-layout";

test("every region has its own forum, and every forum has tags and a vote", () => {
  for (const r of REGIONS) assert.ok(ALL_CHANNELS.some((c) => c.key === `deals-${r.key}` && c.type === T.FORUM && c.forum));
  assert.ok(FORUM_TAGS.length <= 20 && FORUM_TAGS.every((t) => t.name.length <= 20));
  assert.ok(FORUM_TAGS.some((t) => t.name === "Expired" && t.moderated), "only mods mark a deal expired");
});

test("within Discord's limits, keys unique, every guide exists", () => {
  const keys = ALL_CHANNELS.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const c of ALL_CHANNELS) assert.ok(c.name.length <= 100 && (c.topic ?? "").length <= 1024, c.key);
  for (const k of [...ONBOARDING_DEFAULTS, ...WELCOME_ROOMS.map((w) => w.key)]) assert.ok(keys.includes(k), k);
  assert.ok(WELCOME_ROOMS.length <= 5);
  const writable = ONBOARDING_DEFAULTS.map((k) => ALL_CHANNELS.find((c) => c.key === k)!).filter((c) => !c.readOnly && !c.staff);
  assert.ok(ONBOARDING_DEFAULTS.length >= 7 && writable.length >= 5, "Discord's onboarding minimums");
  for (const k of ["welcome", "rules", "how-to-post"]) {
    const t = fs.readFileSync(`social/deals-posts/${k}.md`, "utf8");
    assert.ok(t.length <= 2000);
    assert.doesNotMatch(t, /@everyone|@here/);
  }
});

test("honest by construction: #hot-deals discloses, members can't post referral links, the bot is never Administrator", () => {
  assert.match(ALL_CHANNELS.find((c) => c.key === "hot-deals")!.topic!, /#ad: .*affiliate links/);
  const re = REFERRAL_PATTERNS.map((p) => new RegExp(p, "i"));
  const hit = (s: string) => re.some((r) => r.test(s));
  for (const bad of ["https://amzn.to/3xyz", "https://www.amazon.com/dp/B0?tag=foo-20", "https://bit.ly/abc", "use my referral code X", "https://discord.gg/abcd", "https://www.ebay.com/itm/1?campid=5339&customid=x"]) assert.ok(hit(bad), bad);
  for (const good of ["https://www.target.com/p/lego-orchid/-/A-1", "https://www.jbhifi.com.au/products/x", "Was $50 now $35, ends Sunday"]) assert.ok(!hit(good), good);
  assert.ok(REFERRAL_PATTERNS.length <= 10 && REFERRAL_PATTERNS.every((p) => p.length <= 260));
  assert.equal(BOT_PERMISSIONS & 8n, 0n);
  assert.ok(BOT_PERMISSIONS & P.MANAGE_ROLES && BOT_PERMISSIONS & P.MANAGE_GUILD);
  assert.match(botInviteUrl("123"), /client_id=123&scope=bot&permissions=\d+$/);
  assert.ok(AUTOMOD.filter((a) => a.trigger_type === 3).length <= 1);
});

test("setup creates only what is missing, matching names without their emoji", () => {
  assert.equal(bare("🇺🇸・deals-us"), "deals-us");
  const p = planSetup([{ id: "1", name: "START HERE", type: T.CATEGORY }, { id: "2", name: "rules", type: T.TEXT }]);
  assert.ok(!p.categories.includes("📌 START HERE"));
  assert.ok(!p.channels.some((c) => c.key === "rules"));
  assert.equal(p.channels.length, ALL_CHANNELS.length - 1);
  assert.equal(p.categories.length, DEALS_LAYOUT.length - 1);
});
