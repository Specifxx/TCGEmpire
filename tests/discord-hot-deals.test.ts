import { test } from "node:test";
import assert from "node:assert/strict";
import { hotMessage, pickHot, safeName, spottedRoundup, DEAL_PLANET_FOLDED, HOT_MIN, type Thread } from "../src/lib/discord/hot-deals";

const now = Date.parse("2026-12-03T06:00:00Z");
const t = (id: string, votes: number, hoursAgo: number, by: string | null = "Sam"): Thread => ({ id, name: `Deal ${id}`, parent_id: "f", owner_id: "u", created: now - hoursAgo * 3600_000, votes, by });

test("votes decide #hot-deals: enough 👍, recent, once", () => {
  const out = pickHot([t("1", HOT_MIN, 1), t("2", HOT_MIN + 3, 2), t("3", HOT_MIN - 1, 1), t("4", 9, 60), t("5", 9, 1)], new Set(["5"]), now);
  assert.deepEqual(out.map((x) => x.id), ["2", "1"]);
});

test("credit is a plain name, never a ping or link", () => {
  assert.equal(safeName("@everyone <@123> [x](https://a.b)"), "everyone 123 x");
  const m = hotMessage("g", t("1", 3, 1, "<@99>"), "AU");
  assert.match(m, /Spotted by \*\*99\*\*/);
  assert.doesNotMatch(m, /<@/);
  assert.match(hotMessage("g", t("1", 3, 1, null), null), /Checked by the Deal Planet bot/);
});

test("the hub roundup credits members' sightings of the last day only", () => {
  assert.equal(spottedRoundup("g", [t("1", 0, 30), t("2", 0, 1, null)], now), null);
  const r = spottedRoundup("g", [t("1", 1, 2, "Ana")], now)!;
  assert.match(r, /spotted by \*\*Ana\*\*/);
  assert.doesNotMatch(r, /discord\.gg|Deal Planet/, "Deal Planet is folded into the hub (2026-12-08): the roundup sends nobody there");
  assert.equal(DEAL_PLANET_FOLDED, true);
});
