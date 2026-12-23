// Draws the site's link pictures (the picture Reddit, Discord and X show for a link) to a folder, to look at them before a
// release: `PUBLIC_DATA_MODE=files npx tsx scripts/render-link-pictures.tsx <folder> [name…]`, where a name is one of the list below
// or any post's address ("blog/<slug>", "guides/<slug>"). It reads the committed data snapshot and the pictures the live routes
// read, so it needs the network for card art (run it in GitHub Actions from a sandbox).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";

// Next compiles a route's JSX by itself; tsx wants React in scope.
(globalThis as { React?: typeof React }).React = React;

type Route = { default: (p: { params: Record<string, string> }) => Promise<Response> | Response };
type Picture = [load: () => Promise<unknown>, params?: Record<string, string>];
const PICTURES: Record<string, Picture> = {
  "set-legacy": [() => import("../src/app/sets/[set]/opengraph-image"), { set: "legacy" }],
  "set-radiance": [() => import("../src/app/sets/[set]/opengraph-image"), { set: "radiance" }],
  "set-spiritforged": [() => import("../src/app/sets/[set]/opengraph-image"), { set: "spiritforged" }],
  "proving-grounds": [() => import("../src/app/sets/[set]/opengraph-image"), { set: "proving-grounds" }],
  "gallery-legacy": [() => import("../src/app/sets/[set]/gallery/opengraph-image"), { set: "legacy" }],
  "gallery-radiance": [() => import("../src/app/sets/[set]/gallery/opengraph-image"), { set: "radiance" }],
  movers: [() => import("../src/app/movers/opengraph-image")],
  "pack-sim": [() => import("../src/app/games/pack-sim/opengraph-image")],
  "box-ev": [() => import("../src/app/tools/box-ev/opengraph-image")],
  "release-dates": [() => import("../src/app/release-dates/opengraph-image")],
  giveaway: [() => import("../src/app/giveaway/opengraph-image")],
  creators: [() => import("../src/app/creators/opengraph-image")],
  "radiance-preorders": [() => import("../src/app/radiance-preorders/opengraph-image")],
};

// A photo that is tall, a drawn-out title, a product on white, a wide photo, a guide.
const POSTS = [
  "blog/riftbound-legacy-spoilers-set-6",
  "blog/riftbound-legacy-signature-cards",
  "blog/riftbound-kda-couture-collection",
  "blog/riftbound-kda-cards",
  "guides/buy-riftbound-cards-us",
];
function post(name: string): Picture | undefined {
  const [, kind, slug] = name.match(/^(blog|guides)\/([\w-]+)$/) ?? [];
  if (kind === "blog") return [() => import("../src/app/blog/[slug]/opengraph-image"), { slug }];
  if (kind === "guides") return [() => import("../src/app/guides/[slug]/opengraph-image"), { slug }];
}

async function main() {
  const [out, ...only] = process.argv.slice(2);
  if (!out) throw new Error("usage: render-link-pictures.tsx <folder> [name…]");
  mkdirSync(out, { recursive: true });
  for (const name of only.length ? only : [...Object.keys(PICTURES), ...POSTS]) {
    const picture = PICTURES[name] ?? post(name);
    if (!picture) throw new Error(`no picture called ${name}`);
    const [load, params] = picture;
    const started = Date.now();
    const res = await ((await load()) as Route).default({ params: params ?? {} });
    if (res.status !== 200) throw new Error(`${name}: not drawn (it answers ${res.status})`);
    const jpeg = Buffer.from(await res.arrayBuffer());
    writeFileSync(join(out, `${name.replace("/", "-")}.jpg`), jpeg);
    console.log(`${name}: ${Math.round(jpeg.length / 1000)} KB, ${Date.now() - started} ms, ${res.headers.get("cache-control")}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
