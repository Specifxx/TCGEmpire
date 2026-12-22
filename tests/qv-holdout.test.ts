import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { QV0_BOOT_SCRIPT, QV0_END, QV0_START } from "../src/lib/qv-holdout-boot";
import { EXPERIMENTS } from "../src/lib/earnings/experiments";

// qv0, the Rift quick view holdout (owner, 2026-12-22).
test("qv0: the boot script marks <html data-qv0> 50/50 inside the dates and keeps the arm", () => {
  const ls = new Map<string, string>();
  const attrs: Record<string, string> = {};
  const ctx = {
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
    Date: { now: () => Date.parse(QV0_START) + 3600e3 },
    Math,
  };
  runInNewContext(QV0_BOOT_SCRIPT, ctx);
  const arm = ls.get("qv0-arm");
  assert.ok(arm === "on" || arm === "off");
  assert.equal(attrs["data-qv0"], arm);
  runInNewContext(QV0_BOOT_SCRIPT, ctx);
  assert.equal(ls.get("qv0-arm"), arm, "kept");
  const before = { ...ctx, Date: { now: () => Date.parse(QV0_START) - 1 } };
  ls.clear();
  delete attrs["data-qv0"];
  runInNewContext(QV0_BOOT_SCRIPT, before);
  assert.equal(ls.get("qv0-arm"), undefined, "before the start: no coin");
  const after = { ...ctx, Date: { now: () => Date.parse(QV0_END) + 1 } };
  runInNewContext(QV0_BOOT_SCRIPT, after);
  assert.equal(attrs["data-qv0"], undefined, "after the end: everyone keeps the quick view");
});

test("qv0: both quick views count the tap before the arms differ, and only the off arm skips the pop-up", () => {
  for (const f of ["src/components/QuickView.tsx", "src/components/SealedQuickView.tsx"]) {
    const src = readFileSync(f, "utf8");
    const seen = src.indexOf("qv0Seen();");
    const skip = src.indexOf("if (qv0Skips())");
    assert.ok(seen > 0 && skip > seen, `${f}: seen before the skip`);
  }
  assert.match(readFileSync("src/components/OutboundLink.tsx", "utf8"), /qv0Click\(isPaidLink\(href\), isTcgHref\(href\)\)/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /QV0_BOOT_SCRIPT/);
});

test("qv0: the reader line has the quick view (on) as control and the boot script's dates", () => {
  const x = EXPERIMENTS.find((e) => e.id === "rc-qv0");
  assert.ok(x);
  assert.deepEqual(x!.arms, ["on", "off"]);
  assert.equal(x!.event, "rift_qv0");
  assert.equal(x!.from, QV0_START.slice(0, 10));
  assert.equal(new Date(Date.parse(`${x!.to}T00:00:00Z`) + 864e5).toISOString(), new Date(QV0_END).toISOString());
});
