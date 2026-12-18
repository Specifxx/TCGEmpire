import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { BB1_BOOT_SCRIPT, BB1_END, BB1_KEY, BB1_START } from "../src/lib/browse-box-boot";
import { EXPERIMENTS } from "../src/lib/earnings/experiments";

// bb1, "open the set" on the card list (owner, 2026-12-18: TCGplayer revenue A/B tests).
function boot(now: number, path: string, stored: string | null = null) {
  const ls = new Map<string, string>(stored ? [[BB1_KEY, stored]] : []);
  const attrs: Record<string, string> = {};
  runInNewContext(BB1_BOOT_SCRIPT, {
    Date: { now: () => now },
    Math,
    location: { pathname: path },
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
  });
  return { arm: ls.get(BB1_KEY) ?? null, attr: attrs["data-bb"] ?? null };
}
const during = Date.parse(BB1_START) + 3600_000;

test("bb1 boot: tosses a coin only on /browse, inside the dates", () => {
  const b = boot(during, "/browse");
  assert.ok(b.arm === "off" || b.arm === "box");
  assert.equal(b.attr, b.arm);
  assert.deepEqual(boot(during, "/"), { arm: null, attr: null });
  assert.deepEqual(boot(during, "/card/x"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(BB1_START) - 1, "/browse"), { arm: null, attr: null });
  assert.deepEqual(boot(Date.parse(BB1_END), "/browse", "box"), { arm: "box", attr: null });
});

test("bb1: the block counts both arms, draws only in box, is a paid-first button marked Ad, and the reader has its line", () => {
  const c = readFileSync(new URL("../src/components/browse/BrowseSetBox.tsx", import.meta.url), "utf8");
  assert.match(c, /bb1Seen\(\)/);
  assert.match(c, /getAttribute\("data-bb"\) === "box"/);
  assert.match(c, /surface="browse_box"/);
  assert.match(c, /" · Ad"/);
  assert.match(readFileSync(new URL("../src/components/OutboundLink.tsx", import.meta.url), "utf8"), /bb1Click\(isPaidLink\(href\)\)/);
  const page = readFileSync(new URL("../src/app/browse/page.tsx", import.meta.url), "utf8");
  assert.match(page, /getSetBoxes\(/);
  const x = EXPERIMENTS.find((e) => e.id === "bb1");
  assert.ok(x && x.event === "browse_box" && x.sequential && x.guard === "buy");
  const t = EXPERIMENTS.find((e) => e.id === "tt1");
  assert.ok(t && t.kit && t.goals[0] === "paid");
});
