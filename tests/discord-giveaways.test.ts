import { test } from "node:test";
import assert from "node:assert/strict";
import { CODE_TTL_MIN, signDiscordCode, verifyDiscordCode } from "../src/lib/discord/giveaway-code";
import { giveawayLink, giveawayReply, openGiveaways } from "../src/lib/discord/giveaway-bot";
import { BOARD_MARK, boardText, planRoom, type WinnerCard } from "../src/lib/discord/giveaway-room";
import { HUB_GUILD } from "../src/lib/discord/hub-layout";
import { BOT_COMMANDS } from "../src/lib/discord/bot";
import { DISCORD_POINTS, entryPoints, GIVEAWAYS } from "../src/lib/giveaway";

const secret = new TextEncoder().encode("test-secret-test-secret-test-secret");
const id = "123456789012345678";
const now = Date.parse("2026-12-08T00:00:00Z");

test("a Discord code proves its id, and nothing else gets through", () => {
  const c = signDiscordCode(secret, id, now);
  assert.equal(verifyDiscordCode(secret, c, now), id);
  assert.equal(verifyDiscordCode(secret, c, now + (CODE_TTL_MIN + 1) * 60_000), null, "expired");
  assert.equal(verifyDiscordCode(new TextEncoder().encode("another-secret-another-secret-xx"), c, now), null, "other key");
  const [, exp, mac] = c.split(".");
  assert.equal(verifyDiscordCode(secret, `987654321098765432.${exp}.${mac}`, now), null, "swapped id");
  assert.equal(verifyDiscordCode(secret, `${id}.zzzzzz.${mac}`, now), null, "stretched expiry");
  for (const bad of [null, 42, "", "x", `${c}x`, "1.2.3"]) assert.equal(verifyDiscordCode(secret, bad, now), null);
  assert.throws(() => signDiscordCode(secret, "me", now));
});

test("the Discord points are free and add once", () => {
  const none = { premium: false, watches: 0, bonusClaimed: false, checkins: 0 };
  assert.equal(entryPoints({ ...none, discord: true }).points, 10 + DISCORD_POINTS);
  assert.equal(entryPoints({ ...none, discord: true }).discord, DISCORD_POINTS);
  assert.equal(entryPoints(none).discord, 0);
});

test("/giveaway gives codes only inside the hub, privately", () => {
  const at = new Date(now);
  const out = giveawayReply({ guild_id: "999", member: { user: { id } } }, () => secret, at) as any;
  assert.equal(out.data.flags, 64);
  assert.ok(!JSON.stringify(out).includes("#discord="));
  assert.ok(out.data.content.includes("discord.gg/"));
  const dm = giveawayReply({ member: undefined }, () => secret, at) as any;
  assert.ok(!JSON.stringify(dm).includes("#discord="));
  const hub = giveawayReply({ guild_id: HUB_GUILD, member: { user: { id } } }, () => secret, at) as any;
  assert.equal(hub.data.flags, 64);
  assert.deepEqual(hub.data.allowed_mentions, { parse: [] });
  const urls: string[] = hub.data.components.flatMap((r: any) => r.components.map((b: any) => b.url));
  assert.equal(urls.length, openGiveaways(at).length);
  assert.ok(urls.length > 0);
  for (const u of urls) {
    assert.ok(u.length <= 512);
    const code = decodeURIComponent(u.split("#discord=")[1]);
    assert.equal(verifyDiscordCode(secret, code, now), id);
  }
});

test("the command is registered for servers only, within Discord's limits", () => {
  const c = BOT_COMMANDS.find((x) => x.name === "giveaway")!;
  assert.ok(c && c.description.length <= 100);
  assert.deepEqual((c as { contexts: number[] }).contexts, [0]);
});

test("the room plan posts each thing once and keeps one board", () => {
  const at = new Date(now);
  const first = planRoom([], "bot", [], at);
  assert.equal(first.board.edit, null);
  assert.ok(first.board.content.includes(BOARD_MARK));
  assert.equal(first.posts.length, openGiveaways(at).length);
  const room = [
    { id: "b1", authorId: "bot", content: first.board.content },
    ...first.posts.map((p, i) => ({ id: `p${i}`, authorId: "bot", content: p.content })),
  ];
  const again = planRoom(room, "bot", [], at);
  assert.equal(again.board.edit, "b1");
  assert.equal(again.posts.length, 0);
  // someone else's message with a marker does not stop a post
  assert.equal(planRoom([{ id: "x", authorId: "member", content: first.posts[0].content }], "bot", [], at).posts.length, first.posts.length);
  const g = GIVEAWAYS[0];
  const w: WinnerCard = { giveaway: g.key, site: g.site, title: g.title, prizeShort: g.prizeShort, name: "Sam K.", country: "AU", ticket: 12, totalTickets: 900, entrants: 40, drandRound: 1, attempt: 0, status: "pending" };
  const won = planRoom(room, "bot", [w], at).posts;
  assert.equal(won.length, 1);
  assert.ok(won[0].content.includes("Sam K.") && !won[0].content.includes("@"));
  assert.equal(planRoom([...room, { id: "w", authorId: "bot", content: won[0].content }], "bot", [w], at).posts.length, 0);
  assert.equal(planRoom(room, "bot", [{ ...w, status: "expired" }], at).posts.length, 0);
});

test("a last-day call goes out inside the last 30 hours", () => {
  const g = GIVEAWAYS.find((x) => x.closesAt === "2026-12-14T12:59:59Z")!;
  const at = new Date(Date.parse(g.closesAt) - 20 * 3600_000);
  const posts = planRoom([], "bot", [], at).posts;
  assert.ok(posts.some((p) => p.content.includes(`gw:last:${g.key}`)));
  assert.ok(giveawayLink(g, null).startsWith("https://"));
});

test("the board names each giveaway's game first and carries named links, never a raw tracked URL (quality bar, 2026-12-08)", () => {
  const b = boardText(new Date("2026-12-08T05:00:00Z"));
  for (const game of ["Riftbound", "Pokémon TCG", "Magic: The Gathering", "One Piece Card Game", "Yu-Gi-Oh! TCG"]) assert.ok(b.includes(`**${game}**`), game);
  assert.match(b, /\[Enter on DexCompare\]\(<https:\/\/dexcompare\.io\/giveaway\?[^>]*>\)/);
  for (const line of b.split("\n")) assert.doesNotMatch(line, /^<?https?:/, "no line is a bare link");
  assert.doesNotMatch(b.replace(/\]\(<[^>]*>\)/g, ""), /utm_/, "tracking only inside named links");
});
