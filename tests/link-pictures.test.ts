import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createElement } from "react";
import { isPreorderSetCode } from "../src/lib/constants";
import { clip, photoBox } from "../src/lib/og/article-og";
import { OG_RETRY, ogArtUrl, ogImage, photoSize } from "../src/lib/og/kit-og";
import { moveText, ogMoney } from "../src/lib/og/moves-og";
import { revealsPicture } from "../src/lib/og/reveals-picture";
import { leadPrints, leadReveals } from "../src/lib/og/set-og-data";
import type { RevealItem } from "../src/lib/reveals/legacy-items";

// The picture Reddit, Discord and X show for a link (2026-12-22, DECISIONS.md "A link shows real cards").

const reveal = (name: string, collectorNumber: string, day: string, type = "Unit", rarity = "Common") =>
  ({ key: collectorNumber, collectorNumber, revealedAt: `${day}T00:00:00Z`, facts: { type, rarity }, entry: { name } }) as unknown as RevealItem;

test("a set being shown leads with its newest day, chase prints and Legends first, runes last, one picture a name", () => {
  const items = [
    reveal("Fury Rune", "R01A", "2026-12-20", "Rune"),
    reveal("Old Rare", "050/239", "2026-12-01", "Unit", "Rare"),
    reveal("New Common", "010/239", "2026-12-13"),
    reveal("New Epic", "120/239", "2026-12-13", "Unit", "Epic"),
    reveal("New Legend", "223/239", "2026-12-13", "Legend", "Rare"),
    reveal("New Legend", "223*/239", "2026-12-13", "Legend", "Rare"),
    reveal("Chase", "252/239", "2026-12-13", "Legend", "Showcase"),
    reveal("New Field", "236/239", "2026-12-13", "Battlefield", "Epic"),
  ];
  assert.deepEqual(
    leadReveals(items).map((i) => `${i.entry.name} ${i.collectorNumber}`),
    ["New Legend 223*/239", "Chase 252/239", "New Epic 120/239", "New Common 010/239", "Old Rare 050/239", "Fury Rune R01A"],
  );
});

test("a set that is out leads with its dearest cards: one print a name, no sideways card, no China-only print", () => {
  const card = (name: string, collectorNumber: string, type = "Unit", orientation: string | null = "portrait") => ({ name, collectorNumber, type, orientation });
  const rows = [card("Seraphine", "174a*/166"), card("Seraphine", "174*/166"), card("Seraphine", "174/166"), card("A Field", "160/166", "Battlefield"), card("Wide", "161/166", "Unit", "landscape"), card("Riven", "170*/166")];
  assert.deepEqual(leadPrints(rows).map((r) => r.collectorNumber), ["174*/166", "170*/166"]);
});

test("Riot's art is asked for at the size drawn, as a JPEG; every other address is left as it is", () => {
  const riot = "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/abc-744x1039.png?accountingTag=RB";
  assert.equal(ogArtUrl({ imageUrl: riot }, 300), "https://cmsassets.rgpub.io/sanity/images/dsfx7636/game_data_live/abc-744x1039.png?accountingTag=RB&fm=jpg&w=300");
  assert.equal(ogArtUrl({ imageUrl: "/legacy-spoilers/x.jpg" }), "https://riftcompare.com/legacy-spoilers/x.jpg");
  assert.equal(ogArtUrl({ imageUrl: null }), null);
});

test("a photo's size is read off its own header, PNG and JPEG", () => {
  const url = (path: string, type: string) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
  assert.deepEqual(photoSize(url("public/blog/riftbound-kda-cards.jpg", "image/jpeg")), { width: 1600, height: 838 });
  const png = photoSize(url("public/logo-r-green.png", "image/png"));
  assert.ok(png && png.width > 0 && png.height > 0);
  assert.equal(photoSize("data:image/png;base64,AAAA"), null);
});

test("a photo keeps its shape and stays inside its room", () => {
  for (const [w, h, product] of [[744, 1039, false], [1600, 838, false], [1000, 1000, true], [437, 1000, true]] as const) {
    const box = photoBox({ width: w, height: h }, product);
    assert.ok(box.width <= 560 && box.height <= 526, `${w}x${h}`);
    assert.ok(Math.abs(box.width / box.height - w / h) < 0.01, `${w}x${h} changed shape`);
  }
});

test("an excerpt is cut between words", () => {
  assert.equal(clip("Every card shown so far", 40), "Every card shown so far");
  assert.equal(clip("The deals, slot by slot, and more", 24), "The deals, slot by slot…");
});

test("a move is a sign and one decimal; a price that did not move is neither; thousands drop their cents", () => {
  assert.equal(moveText(8.24), "+8.2%");
  assert.equal(moveText(-31.1), "−31.1%");
  assert.equal(moveText(0.04), null);
  assert.equal(moveText(null), null);
  assert.equal(ogMoney(4259, "USD"), "US$42.59");
  assert.equal(ogMoney(136849, "USD"), "US$1,368");
});

test("the fonts are in the repo, and the build leaves out the pictures satori cannot draw", () => {
  for (const f of ["Geist-SemiBold.woff", "Geist-ExtraBold.woff", "Geist-OFL.txt"]) assert.ok(existsSync(`assets/fonts/${f}`), f);
  const config = createRequire(import.meta.url)("../next.config.js") as { experimental: { outputFileTracingExcludes: Record<string, string[]> } };
  for (const p of ["./public/**/*.webp", "./public/**/*.avif"]) assert.ok(config.experimental.outputFileTracingExcludes["/**"].includes(p), p);
});

test("every file a picture reads from disk is packed with it: the build does not find them by itself (2026-12-23)", () => {
  const config = createRequire(import.meta.url)("../next.config.js") as { experimental: { outputFileTracingIncludes: Record<string, string[]> } };
  const packed = config.experimental.outputFileTracingIncludes["/**/opengraph-image"] ?? [];
  assert.ok(packed.includes("./assets/**/*"), "the typeface and the giveaway's prize art");
  const drawing = [
    ...readdirSync("src/lib/og").map((f) => `src/lib/og/${f}`),
    ...(readdirSync("src/app", { recursive: true }) as string[]).filter((f) => /(^|\/)opengraph-image\.tsx$/.test(f)).map((f) => `src/app/${f}`),
  ];
  const read = new Set<string>();
  for (const f of drawing) {
    // A path written out in full, in join(process.cwd(), …) or in the giveaway's file(…); one with a variable in it is not read here.
    for (const m of readFileSync(f, "utf8").matchAll(/(?:process\.cwd\(\),|\bfile\()\s*("[^"]+"(?:,\s*"[^"]+")+)\)/g)) read.add((JSON.parse(`[${m[1]}]`) as string[]).join("/"));
  }
  assert.ok(read.has("assets/fonts/Geist-SemiBold.woff") && read.has("assets/fonts/Inter-ExtraBold.ttf") && read.has("public/logo-r-green.png"), [...read].join(", "));
  for (const p of read) {
    assert.ok(existsSync(p), p);
    assert.ok(p.startsWith("assets/") || packed.includes(`./${p}`), `${p} is read by a picture and not in next.config.js outputFileTracingIncludes`);
  }
});

test("a picture stays in the CDN for a day (owner, 2026-10-14); one drawn after a failed read is asked for again in minutes", async () => {
  for (const [res, want] of [[ogImage(createElement("div")), 86_400], [ogImage(createElement("div"), OG_RETRY), 300]] as const) {
    assert.equal(/s-maxage=(\d+)$/.exec(res.headers.get("cache-control") ?? "")?.[1], String(want));
    assert.equal(Buffer.from(await res.arrayBuffer()).readUInt32BE(0), 0x89504e47, "a PNG");
  }
});

test("a page that grows with the Legacy reveals gives its picture a new address with each card", async () => {
  const { images } = await revealsPicture("/sets/legacy");
  if (!isPreorderSetCode("LGC")) return assert.equal(images, undefined); // out: the file's own address
  assert.match(images?.[0].url ?? "", /^https:\/\/riftcompare\.com\/sets\/legacy\/opengraph-image\?cards=\d+$/);
});

test("no page or component imports the drawing: it would take the renderer, the fonts and public/ into its function", () => {
  for (const dir of ["src/app", "src/components"]) {
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(f) || /(^|\/)opengraph-image\.tsx$/.test(f)) continue;
      assert.doesNotMatch(readFileSync(join(dir, f), "utf8"), /from "@\/lib\/(og\/(kit|cards|moves|article)-og|og\/set-og-data|hot40-og)"/, `${dir}/${f}`);
    }
  }
});
