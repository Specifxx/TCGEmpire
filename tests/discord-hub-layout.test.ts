import { test } from "node:test";
import assert from "node:assert/strict";
import { HUB_LAYOUT, NAME_MAX, TOPIC_MAX, planLayout, type HubChannel } from "../src/lib/discord/hub-layout";
import { ROOMS } from "../scripts/discord-say";
import { SIGHTINGS_FORUM } from "../src/lib/discord/sightings";

test("the layout names every room the bots post to, by id, within Discord's limits", () => {
  const ids = HUB_LAYOUT.flatMap((k) => k.rooms.map((r) => r.id));
  assert.equal(new Set(ids).size, ids.length, "each room once");
  for (const r of Object.values(ROOMS)) assert.ok(ids.includes(r.id), `room ${r.id} is in the layout`);
  assert.ok(ids.includes(SIGHTINGS_FORUM));
  for (const k of HUB_LAYOUT) for (const r of k.rooms) {
    assert.ok(r.name.length <= NAME_MAX && (r.topic ?? "").length <= TOPIC_MAX);
    assert.match(r.name, /^\S+・[a-z0-9-]+$/, "emoji, a dot, then the old lower-case name");
    assert.doesNotMatch(r.topic ?? "", /@everyone|@here/);
  }
});

test("the sniper room's topic discloses the affiliate links", () => {
  const sniper = HUB_LAYOUT.flatMap((k) => k.rooms).find((r) => r.id === "1573082997203275887")!;
  assert.match(sniper.topic!, /#ad: .*affiliate links/);
});

test("the plan renames, moves and orders, and never touches an unlisted room", () => {
  const ch: HubChannel[] = [
    { id: "c1", name: "Games", type: 4, position: 0 },
    { id: "c9", name: "Chat", type: 4, position: 1 },
    { id: "c5", name: "Voice Channels", type: 4, position: 2 },
    { id: "1573095127163998399", name: "pokemon", type: 5, position: 0, parent_id: "c1" },
    { id: "1564578305166803054", name: "announcements", type: 5, position: 0, parent_id: null },
    { id: "g1", name: "general", type: 0, position: 0, parent_id: "c9", topic: "chat" },
  ];
  const p = planLayout(ch, HUB_LAYOUT);
  assert.equal(p.categoryIds["🃏 GAMES"], "c1", "an old category is matched without its emoji");
  assert.deepEqual(p.create, ["📌 START HERE", "🎯 DEALS & RESTOCKS"]);
  assert.deepEqual(p.renames, { c1: "🃏 GAMES", c9: "💬 COMMUNITY" }, "old categories renamed in place");
  assert.equal(p.edits.find((e) => e.id === "1573095127163998399")!.patch.topic, undefined, "a room's own topic is kept");
  assert.ok(!p.edits.some((e) => e.id === "g1"));
  assert.ok(!p.edits.some((e) => e.id === "c5"));
  assert.equal(p.edits.find((e) => e.id === "1573095127163998399")!.patch.name, "⚡・pokemon");
  assert.ok(p.missing.includes("1573082997203275887"));
  const order = p.order({ ...p.categoryIds, "📌 START HERE": "n1", "🎯 DEALS & RESTOCKS": "n2" });
  assert.deepEqual(order.filter((o) => ["n1", "n2", "c1", "c9", "c5"].includes(o.id)).map((o) => o.id), ["n1", "n2", "c1", "c9", "c5"], "voice stays last");
  assert.ok(!order.some((o) => o.id === "g1" && o.parent_id !== undefined));
});

test("a layout that already holds makes no edits", () => {
  const ch: HubChannel[] = [];
  let i = 0;
  for (const k of HUB_LAYOUT) {
    const cid = `cat${i}`;
    ch.push({ id: cid, name: k.name, type: 4, position: i++ });
    k.rooms.forEach((r, j) => ch.push({ id: r.id, name: r.name, type: 0, position: j, parent_id: cid, topic: r.topic }));
  }
  const p = planLayout(ch, HUB_LAYOUT);
  assert.deepEqual([p.edits.length, p.create.length, p.missing.length], [0, 0, 0]);
});

test("hub v2: a game role per game room, five welcome rooms, all in the layout", async () => {
  const { HUB_GAME_ROLES, HUB_WELCOME } = await import("../src/lib/discord/hub-layout");
  const ids = HUB_LAYOUT.flatMap((k) => k.rooms.map((r) => r.id));
  for (const g of HUB_GAME_ROLES) assert.ok(ids.includes(g.channel), g.key);
  assert.equal(HUB_WELCOME.rooms.length, 5);
  for (const r of HUB_WELCOME.rooms) assert.ok(ids.includes(r.id), r.id);
});
