// Read-only probe (2026-11-29, Rift site loop, Legacy launch pages): which US sealed stores list
// Legacy (Set 6) product that the sealed import never reads?
//
// The 28 Nov export had Legacy rows from 13 of 133 US sealed stores (the LGC booster box page: 11
// US rows against 21 in Canada). A store that files Legacy outside its Riftbound collections and
// outside the pre-order shapes `collectionKind` accepts is invisible to us, and so is one whose
// Legacy titles the classifier refuses. This finds out which, per store, before any rule changes:
//
//   1. US Shopify stores with sealed rows in data/public/sealed-listings.json but no LGC row.
//   2. Their product sitemaps (at most 6 files), for product handles naming Legacy and Riftbound.
//   3. Each such product's own /products/<handle>.json (title, price, availability) and what the
//      sealed title rules make of it (`isTrackableSealedTitle`, `classifySealed`).
//   4. The collections the importer would read (`discoverCollections`) and the sitemap's other
//      collections that could hold a pre-order (legacy / pre-order / upcoming / new release),
//      and which of them hold the found product (first page of each, at most four).
//
// Same polite client as the importer (lib/scrape-http.ts: robots.txt, honest User-Agent, a
// request delay per store, a 429 stops the store). Prints to the log; writes nothing.
export {};
import { readFileSync } from "node:fs";
import { SCRAPE_HEADERS as UA, sleep, REQUEST_DELAY_MS, isRateLimited, robotsAllows } from "../src/lib/scrape-http";
import { RETAILER_LIST } from "../src/lib/retailers";
import { SEALED_ONLY_SHOPIFY } from "../src/lib/sealed-stores";
import { discoverCollections, isTrackableSealedTitle, classifySealed } from "../src/lib/sealed-import";

type Row = { retailer: string; country: string; groupKey: string };
const MAX_PRODUCT_SITEMAPS = 6;
const MAX_CANDIDATE_COLLECTIONS = 4;
const CONCURRENCY = 4;
const CANDIDATE = /legacy|pre-?orders?|upcoming|coming-soon|new-releases?|new-arrivals?|future-releases?/i;
const LEGACY_HANDLE = /legacy/i;
const RIFT_HANDLE = /riftbound|league-of-legends|\blol\b|lgc/i;

async function get(url: string): Promise<{ status: number; text: string | null; limited: boolean }> {
  try {
    const r = await fetch(url, { headers: UA });
    if (isRateLimited(r)) return { status: r.status, text: null, limited: true };
    return { status: r.status, text: r.ok ? await r.text() : null, limited: false };
  } catch {
    return { status: 0, text: null, limited: false };
  }
}

async function probe(store: { key: string; base: string }): Promise<string[]> {
  const out: string[] = [];
  const say = (s: string) => out.push(`${store.key.padEnd(24)} ${s}`);
  const allowed = await robotsAllows(store.base);
  if (!allowed("/sitemap.xml")) return [`${store.key.padEnd(24)} robots disallows the sitemap: skipped`];

  await sleep(REQUEST_DELAY_MS);
  const index = await get(`${store.base}/sitemap.xml`);
  if (index.limited) return [`${store.key.padEnd(24)} 429 on sitemap: stopped`];
  const productMaps = index.text
    ? [...index.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&")).filter((u) => /sitemap_products/i.test(u))
    : [];
  if (!productMaps.length) return [`${store.key.padEnd(24)} no product sitemap (status ${index.status})`];

  const found = new Map<string, string>(); // handle -> image title
  const pathOf = (u: string) => {
    try {
      const x = new URL(u);
      return x.pathname + x.search;
    } catch {
      return u;
    }
  };
  for (const sm of productMaps.slice(0, MAX_PRODUCT_SITEMAPS)) {
    if (!allowed(pathOf(sm))) continue;
    await sleep(REQUEST_DELAY_MS);
    const xml = await get(sm);
    if (xml.limited) {
      say("429 on a product sitemap: stopped");
      break;
    }
    for (const block of (xml.text ?? "").split(/<url>/).slice(1)) {
      const handle = block.match(/\/products\/([^<?#"]+)<\/loc>/)?.[1];
      if (!handle) continue;
      const imgTitle = block.match(/<image:title>([^<]*)<\/image:title>/)?.[1] ?? "";
      if (LEGACY_HANDLE.test(handle) && (RIFT_HANDLE.test(handle) || /riftbound|league of legends/i.test(imgTitle))) found.set(handle, imgTitle);
    }
  }
  if (!found.size) {
    say(`no Legacy product in ${Math.min(productMaps.length, MAX_PRODUCT_SITEMAPS)} of ${productMaps.length} product sitemap(s)`);
    return out;
  }

  await sleep(REQUEST_DELAY_MS);
  const disc = await discoverCollections(store.base);
  say(`LEGACY x${found.size}; importer reads riftbound=[${disc.riftbound.join(",")}] preorder=[${disc.preorder.join(",")}]`);

  const trackable: string[] = [];
  for (const handle of [...found.keys()].slice(0, 8)) {
    if (!allowed(`/products/${handle}.json`)) {
      say(`  - ${handle} | robots disallows its product json`);
      continue;
    }
    await sleep(REQUEST_DELAY_MS);
    const p = await get(`${store.base}/products/${handle}.json`);
    if (p.limited) {
      say("429 on a product: stopped");
      return out;
    }
    let line = `  - ${handle}`;
    if (p.text) {
      try {
        const prod = JSON.parse(p.text).product as { title: string; variants: { price: string; available?: boolean }[] };
        if (isTrackableSealedTitle(prod.title)) trackable.push(handle);
        const v = prod.variants?.[0];
        line += ` | "${prod.title}" | ${v?.price ?? "?"} | trackable=${isTrackableSealedTitle(prod.title)} type=${classifySealed(prod.title)}`;
      } catch {
        line += " | unreadable json";
      }
    } else line += ` | product json status ${p.status}`;
    say(line);
  }

  // Which collections hold the first Legacy product the title rules accept (else the first found)?
  const first = trackable[0] ?? [...found.keys()][0];
  const collIndex = index.text
    ? [...index.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&")).filter((u) => /sitemap_collections/i.test(u))
    : [];
  const handles = new Set<string>();
  for (const sm of (collIndex.length ? collIndex : [`${store.base}/sitemap_collections_1.xml`]).slice(0, 4)) {
    if (!allowed(pathOf(sm))) continue;
    await sleep(REQUEST_DELAY_MS);
    const xml = await get(sm);
    if (xml.limited) {
      say("429 on a collection sitemap: stopped");
      return out;
    }
    for (const m of (xml.text ?? "").matchAll(/\/collections\/([^<\/?#"]+)/g)) handles.add(m[1]);
  }
  const read = new Set([...disc.riftbound, ...disc.preorder]);
  const candidates = [...handles].filter((h) => CANDIDATE.test(h) && !read.has(h));
  say(`  candidate collections not read: [${candidates.slice(0, 12).join(",")}]${candidates.length > 12 ? ` +${candidates.length - 12}` : ""}`);
  for (const h of [...read, ...candidates].slice(0, MAX_CANDIDATE_COLLECTIONS + read.size)) {
    if (!allowed(`/collections/${h}/products.json`)) continue;
    await sleep(REQUEST_DELAY_MS);
    const r = await get(`${store.base}/collections/${h}/products.json?limit=250&page=1`);
    if (r.limited) {
      say("429 on a collection: stopped");
      return out;
    }
    if (!r.text) continue;
    try {
      const prods = (JSON.parse(r.text).products ?? []) as { handle: string }[];
      if (prods.some((p) => p.handle === first)) say(`  ${first} is in collection "${h}"${read.has(h) ? " (READ by importer)" : " (NOT read)"}`);
    } catch {
      /* not JSON */
    }
  }
  return out;
}

async function main() {
  const rows = JSON.parse(readFileSync("data/public/sealed-listings.json", "utf8")) as Row[];
  const us = rows.filter((r) => r.country === "US");
  const withSealed = new Set(us.map((r) => r.retailer));
  const withLgc = new Set(us.filter((r) => r.groupKey.startsWith("LGC|")).map((r) => r.retailer));
  const stores = [...RETAILER_LIST, ...SEALED_ONLY_SHOPIFY]
    .filter((s) => s.country === "US" && (!s.platform || s.platform === "shopify"))
    .filter((s) => withSealed.has(s.key) && !withLgc.has(s.key));
  const unique = [...new Map(stores.map((s) => [s.key, s])).values()];
  console.log(`US sealed stores in the export: ${withSealed.size}; with a Legacy row: ${withLgc.size}; Shopify stores probed: ${unique.length}`);

  const results: string[][] = [];
  for (let i = 0; i < unique.length; i += CONCURRENCY) {
    results.push(...(await Promise.all(unique.slice(i, i + CONCURRENCY).map((s) => probe(s).catch((e) => [`${s.key} error ${String(e)}`])))));
  }
  const hits = results.filter((r) => r.some((l) => /LEGACY x/.test(l)));
  console.log(`\n=== Stores listing Legacy product we do not read: ${hits.length} ===`);
  for (const r of hits) console.log(r.join("\n"));
  console.log(`\n=== The rest ===`);
  for (const r of results.filter((r) => !hits.includes(r))) console.log(r.join("\n"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
