import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pickSeason, seasonFiles } from "../scripts/discord-assets";

test("every emoji and sticker has a Christmas and a plain twin, within Discord's limits", () => {
  for (const server of ["hub", "deals"]) {
    for (const kind of ["emoji", "stickers"]) {
      const dir = `social/discord-assets/${server}/${kind}`;
      const x = seasonFiles(dir, "xmas");
      const p = seasonFiles(dir, "plain");
      assert.deepEqual([...x.keys()].sort(), [...p.keys()].sort(), `${dir} twins`);
      assert.ok(x.size <= (kind === "emoji" ? 50 : 5), `${dir} fits a server with no boosts`);
      for (const [name, f] of [...x, ...p]) {
        assert.ok(fs.statSync(f).size <= (kind === "emoji" ? 256 : 512) * 1024, f);
        if (kind === "emoji") assert.match(name, /^[a-z0-9_]{2,32}$/);
        else assert.ok(name.length >= 2 && name.length <= 30);
      }
    }
  }
});

test("Christmas until 27 Dec, plain after, unless asked", () => {
  assert.equal(pickSeason(new Date("2026-12-27T23:00:00Z")), "xmas");
  assert.equal(pickSeason(new Date("2026-12-28T01:00:00Z")), "plain");
  assert.equal(pickSeason(new Date("2026-12-03T00:00:00Z"), "plain"), "plain");
});
