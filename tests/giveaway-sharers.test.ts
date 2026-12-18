import { test } from "node:test";
import assert from "node:assert/strict";
import { rankSharers, sydneyMonth, SHARER_FROM } from "../src/lib/giveaway";
import { boardText, sharerLines } from "../src/lib/discord/giveaway-room";
import { shareReply, SHARE_COMMAND } from "../src/lib/discord/giveaway-bot";
import { BOT_COMMANDS, handleInteraction } from "../src/lib/discord/bot";

const at = (s: string) => new Date(s);

test("top sharers: confirmed new members only, each once, self and team out, ties to who got there first", () => {
  const rows = [
    { referrerId: "a", referredId: "f1", createdAt: at("2027-01-02T00:00:00Z") },
    { referrerId: "a", referredId: "f1", createdAt: at("2027-01-02T00:00:01Z") }, // same friend, second giveaway: once
    { referrerId: "b", referredId: "f1", createdAt: at("2027-01-03T00:00:00Z") }, // friend already counted for a
    { referrerId: "b", referredId: "f2", createdAt: at("2027-01-01T00:00:00Z") },
    { referrerId: "a", referredId: "f3", createdAt: at("2027-01-05T00:00:00Z") }, // not confirmed
    { referrerId: "c", referredId: "c", createdAt: at("2027-01-05T00:00:00Z") }, // self
    { referrerId: "team", referredId: "f4", createdAt: at("2027-01-01T00:00:00Z") },
  ];
  const r = rankSharers(rows, new Set(["f1", "f2", "c", "f4"]), new Set(["team"]));
  assert.deepEqual(r.map((s) => [s.referrerId, s.friends]), [["b", 1], ["a", 1]]); // b reached 1 first
});

test("sydney month: AEDT bounds", () => {
  const m = sydneyMonth(at("2026-12-31T14:00:00Z")); // 1 Jan 2027, 01:00 Sydney
  assert.equal(m.key, "2027-01");
  assert.equal(m.start.toISOString(), "2026-12-31T13:00:00.000Z");
  assert.equal(m.end.toISOString(), "2027-01-31T13:00:00.000Z");
  assert.equal(SHARER_FROM, "2026-12-31T13:00:00Z");
});

test("board: share line before the monthly prize starts, the top five after, short names only", () => {
  const before = sharerLines(at("2026-12-20T00:00:00Z"), null).join("\n");
  assert.match(before, /\/share/);
  assert.match(before, /each month also wins/);
  const after = sharerLines(at("2027-01-10T00:00:00Z"), { started: true, top: [{ name: "Sam K.", friends: 3 }, { name: "Anonymous entrant", friends: 1 }], prize: "a pack" }).join("\n");
  assert.match(after, /1\. Sam K\. · 3 new members/);
  assert.match(after, /2\. Anonymous entrant · 1 new member$/m);
  assert.match(boardText(at("2027-01-10T00:00:00Z"), [], { started: true, top: [] }), /No one yet/);
});

test("/share: hub only, private, no pings, links open the Invite friends box, warns against spam", () => {
  assert.ok(BOT_COMMANDS.some((c) => c.name === SHARE_COMMAND.name));
  const outside = shareReply({ guild_id: "1", member: { user: { id: "9" } } }) as { data: { content: string; flags: number } };
  assert.equal(outside.data.flags, 64);
  assert.match(outside.data.content, /TCG Deals & Restocks/);
  const inside = shareReply({ guild_id: "1564578153534591006", member: { user: { id: "9" } } }, at("2027-01-10T00:00:00Z")) as {
    data: { content: string; flags: number; allowed_mentions: { parse: string[] }; components?: { components: { url: string }[] }[] };
  };
  assert.equal(inside.data.flags, 64);
  assert.deepEqual(inside.data.allowed_mentions.parse, []);
  if (inside.data.components?.length) {
    for (const b of inside.data.components.flatMap((r) => r.components)) assert.match(b.url, /\/giveaway\?utm_source=discord&utm_medium=social&utm_campaign=hub-share#invite$/);
    assert.match(inside.data.content, /Not in Reddit threads, other Discord servers or DMs to strangers/);
    assert.match(inside.data.content, /Clicks alone earn nothing/);
  }
});

test("/share routes through the bot", async () => {
  const r = (await handleInteraction({ type: 2, guild_id: "1", member: { user: { id: "9" } }, data: { name: "share" } }, { fetch: (() => {}) as never, riftbound: async () => null })) as {
    data: { content: string };
  };
  assert.match(r.data.content, /run `\/share` there/);
});
