import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { isTcgHref, isTg1Row } from "../src/lib/tcg-glow";
import { TG1_BOOT_SCRIPT, TG1_END, TG1_START } from "../src/lib/tcg-glow-boot";
import { EXPERIMENTS } from "../src/lib/earnings/experiments";

// tg1, the TCGplayer row glow A/B (owner, 2026-12-18).
test("tg1: only a TCGplayer link in a price list row glows", () => {
  assert.equal(isTcgHref("/out/tcgplayer?u=x"), true);
  assert.equal(isTcgHref("https://partner.tcgplayer.com/c/7385758/1780961/21018?u=x"), true);
  assert.equal(isTcgHref("https://www.tcgplayer.com/product/1"), true);
  assert.equal(isTcgHref("https://www.ebay.com/itm/1"), false);
  assert.equal(isTg1Row("/out/tcgplayer?u=x", "sealed_row"), true);
  assert.equal(isTg1Row("/out/tcgplayer?u=x", "takeover"), false, "pop-ups, rails and strips are not rows");
  assert.equal(isTg1Row("https://store.example/x", "table"), false);
  assert.equal(isTg1Row("/out/tcgplayer?u=x", undefined), false);
});

test("tg1: the boot script marks <html data-tg1> 50/50 inside the dates and keeps the arm", () => {
  const ls = new Map<string, string>();
  const attrs: Record<string, string> = {};
  const ctx = {
    localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v) },
    document: { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } },
    Date: { now: () => Date.parse(TG1_START) + 3600e3 },
    Math,
  };
  runInNewContext(TG1_BOOT_SCRIPT, ctx);
  const arm = ls.get("tg1-arm");
  assert.ok(arm === "off" || arm === "glow");
  assert.equal(attrs["data-tg1"], arm);
  runInNewContext(TG1_BOOT_SCRIPT, ctx);
  assert.equal(ls.get("tg1-arm"), arm, "kept");
  const after = { ...ctx, Date: { now: () => Date.parse(TG1_END) + 1 } };
  delete attrs["data-tg1"];
  runInNewContext(TG1_BOOT_SCRIPT, after);
  assert.equal(attrs["data-tg1"], undefined, "after the end: the control, no mark");
});

test("tg1: CSS only, wired into the layout, OutboundLink and the reader", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /html\[data-tg1="glow"\] a\[data-tg1\]/);
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /TG1_BOOT_SCRIPT/);
  const link = readFileSync("src/components/OutboundLink.tsx", "utf8");
  assert.match(link, /data-tg1=\{tg1 \? "" : undefined\}/);
  assert.match(link, /tg1Click\(isPaidLink\(href\), isTcgHref\(href\)\)/);
  const line = EXPERIMENTS.find((e) => e.id === "rc-tg1");
  assert.ok(line && line.event === "rift_tg1" && line.goals[0] === "tcg" && line.guard === "paid");
});
