import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { decode } from "jpeg-js";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import sharp from "sharp";
import { isPreorderSetCode } from "../src/lib/constants";
import { clip, photoBox } from "../src/lib/og/article-og";
import { pngPixels } from "../src/lib/og/jpeg";
import { OG_RETRY, OG_SIZE, ogArtUrl, ogImage, orHomePicture, photoSize } from "../src/lib/og/kit-og";
import { moveText, ogMoney } from "../src/lib/og/moves-og";
import { revealsPicture } from "../src/lib/og/reveals-picture";
import { leadPrints, leadReveals } from "../src/lib/og/set-og-data";
import type { RevealItem } from "../src/lib/reveals/legacy-items";

// The picture Reddit, Discord and X show for a link (2026-12-22, DECISIONS.md "A link shows real cards").

/** Every file that draws a page's link picture. */
const pictureRoutes = () => (readdirSync("src/app", { recursive: true }) as string[]).filter((f) => /(^|\/)opengraph-image\.tsx$/.test(f)).map((f) => `src/app/${f}`);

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
    ...pictureRoutes(),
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
  for (const [res, want] of [[await ogImage(createElement("div")), 86_400], [await ogImage(createElement("div"), OG_RETRY), 300]] as const) {
    assert.equal(/s-maxage=(\d+)$/.exec(res.headers.get("cache-control") ?? "")?.[1], String(want));
    assert.equal(res.headers.get("content-type"), "image/jpeg");
    assert.equal(Buffer.from(await res.arrayBuffer()).readUInt16BE(0), 0xffd8, "a JPEG");
  }
});

test("real card art comes out as a JPEG far under WhatsApp's 600 KB, and looks as drawn", async () => {
  const src = `data:image/jpeg;base64,${readFileSync("public/blog/riftbound-kda-cards.jpg").toString("base64")}`;
  const wall = createElement("div", { style: { display: "flex", width: "100%", height: "100%" } }, createElement("img", { src, width: 1200, height: 630 }));
  const png = Buffer.from(await new ImageResponse(wall, OG_SIZE).arrayBuffer());
  const jpeg = Buffer.from(await (await ogImage(wall)).arrayBuffer());
  assert.ok(png.length > 700_000 && jpeg.length < 400_000, `${png.length} as a PNG, ${jpeg.length} as a JPEG`);
  const drawn = pngPixels(png);
  const sent = decode(jpeg, { useTArray: true });
  assert.deepEqual([sent.width, sent.height], [1200, 630]);
  let off = 0;
  for (let i = 0; i < drawn.data.length; i++) off += Math.abs(drawn.data[i] - sent.data[i]);
  assert.ok(off / drawn.data.length < 4, `each colour is ${(off / drawn.data.length).toFixed(2)} of 255 away on average`);
});

test("the pixels are the PNG's own whatever filter its rows use, and see-through lies on white", async () => {
  const rgba = Buffer.from(Array.from({ length: 24 * 16 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 37 + (i >> 5) * 11) % 256)));
  const raw = { width: 24, height: 16, channels: 4 as const };
  for (const adaptiveFiltering of [true, false]) {
    const got = pngPixels(await sharp(rgba, { raw }).png({ adaptiveFiltering }).toBuffer());
    assert.deepEqual([got.width, got.height], [24, 16]);
    assert.ok(got.data.equals(rgba));
  }
  const clear = pngPixels(await sharp(Buffer.from([10, 20, 30, 0, 200, 100, 0, 51]), { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer());
  assert.deepEqual([...clear.data], [255, 255, 255, 255, 244, 224, 204, 255]);
  assert.throws(() => pngPixels(readFileSync("public/blog/riftbound-kda-cards.jpg")), /not a PNG/);
});

test("a picture that cannot be drawn sends the link to the home page's own, for a minute", async (t) => {
  t.mock.method(console, "error", () => {});
  const res = await orHomePicture(() => ogImage(createElement("div", {}, createElement("div"), createElement("div")))); // two children and no display: satori refuses it
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "https://riftcompare.com/opengraph-image.jpg");
  assert.match(res.headers.get("cache-control") ?? "", /s-maxage=60$/);
  assert.ok(existsSync("src/app/opengraph-image.jpg"));
  for (const f of pictureRoutes()) {
    const src = readFileSync(f, "utf8");
    if (/\b(ogImage|articleOgImage)\(/.test(src)) assert.equal(src.includes("orHomePicture("), f.includes("[") && !/generateStaticParams/.test(src), `${f}: only a picture drawn when it is asked for`);
  }
});

test("each picture says what it is: a JPEG where card art is drawn, a PNG where it is words", () => {
  for (const f of pictureRoutes()) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /\b(asJpeg|ogImage|articleOgImage)\(/.test(src) ? /contentType = "image\/jpeg"/ : /contentType = "image\/png"/, f);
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
