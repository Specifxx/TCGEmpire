/**
 * Writes src/content/article-photos.ts: one to three REAL photos (card art or a
 * sealed product's TCGplayer photo) for every article (owner, 2026-12-18: every
 * guide and blog post has a thumbnail of an actual product or card).
 *
 *   npx tsx scripts/article-photos.ts
 *
 * Run it after adding an article; tests/article-photos.test.ts fails an article
 * without one. Hand-picked entries in HAND below win over the automatic pick.
 * Images are hotlinked (TCGplayer's CDN, Riot's card art CDN, riftscribe, a store's
 * own listing for a set on pre-order) or the site's own card images under public/,
 * never copied from anywhere new.
 */
import fs from "node:fs";
import path from "node:path";
import { RAW_ARTICLES } from "../src/lib/articles";
import { liveCardImage } from "../src/lib/card-image-url";
import { isPreorderSetCode } from "../src/lib/constants";

type Photo = { src: string; alt: string };
const ROOT = path.join(__dirname, "..");
const cards: any[] = JSON.parse(fs.readFileSync(path.join(ROOT, "data/public/cards.json"), "utf8"));
const listings: any[] = JSON.parse(fs.readFileSync(path.join(ROOT, "data/public/sealed-listings.json"), "utf8"));

const tcg = (id: string) => `https://tcgplayer-cdn.tcgplayer.com/product/${id}_in_1000x1000.jpg`;

// TCGplayer's own product photo per (set, product type), from the TCGplayer rows we already list. Never for a set on pre-order:
// TCGplayer lists its products months before it has photos of them, and the address answers 403 until then.
const sealed = new Map<string, { id: string; title: string }>();
for (const r of listings) {
  if (!/tcgplayer/i.test(`${r.retailer} ${r.url}`) || !r.imageUrl || isPreorderSetCode(r.setCode)) continue;
  const id = String(r.url).match(/product\/(\d+)/)?.[1];
  const k = `${r.setCode}|${r.productType}`;
  if (id && !sealed.has(k)) sealed.set(k, { id, title: r.title });
}
// A set on pre-order: the product shots on the stores' own listings.
const CDN = "https://cdn.shopify.com/s/files/1";
const W = "&width=1000"; // Shopify's CDN resizes on request
const STORE_PHOTOS: Record<string, Photo> = {
  "LGC|Booster Box": { src: `${CDN}/0263/9009/files/lol_riftbound-s6-render-boosterbox-front.jpg?v=1797214038${W}`, alt: "Legacy booster box: product photo" },
  "LGC|Bundle": { src: `${CDN}/0263/9009/files/lol_riftbound-s6-render-vault-front.jpg?v=1797214040${W}`, alt: "Legacy Vault bundle: product photo" },
  "LGC|Booster Pack": { src: `${CDN}/0905/8608/7768/files/riftbound-legacy-booster-pack-front.jpg?v=1796668284${W}`, alt: "Legacy booster pack: product photo" },
  "LGC|Pre-Rift Kit": { src: `${CDN}/0304/5520/1930/files/JASRB-06RK01-EN_1-Z.jpg?v=1793281769${W}`, alt: "The six Legacy Pre-Rift kits: product photo" },
};
const DECK = `${CDN}/0519/6595/2163/files/Riftbound_Legacy`;
const sealedPhoto = (set: string, type: string): Photo | null => {
  const s = sealed.get(`${set}|${type}`);
  return s ? { src: tcg(s.id), alt: `${s.title.replace(/\s+/g, " ")}: product photo` } : STORE_PHOTOS[`${set}|${type}`] ?? null;
};

function cardSrc(raw: string): string | null {
  const url = liveCardImage(raw); // riftscribe's dead originals/ path -> its live thumbnails
  if (!url) return null;
  const m = url.match(/^https:\/\/riftcompare\.com(\/.+)$/);
  if (m) return fs.existsSync(path.join(ROOT, "public", m[1])) ? m[1] : null;
  if (/^https:\/\/(cdn\.riftscribe\.gg|cmsassets\.rgpub\.io|tcgplayer-cdn\.tcgplayer\.com)\//.test(url)) return url;
  return null;
}
const usable = cards.filter((c) => cardSrc(c.imageUrl));
const cardPhoto = (c: any): Photo => ({ src: cardSrc(c.imageUrl)!, alt: `${c.name} (${c.setName}) card` });
// One print per name: the dearest (a chase print photographs best), then the newest set.
const byName = new Map<string, any>();
for (const c of usable) {
  const prev = byName.get(c.name);
  if (!prev || (c.marketPriceCents ?? 0) > (prev.marketPriceCents ?? 0)) byName.set(c.name, c);
}
const names = [...byName.keys()].filter((n) => n.length >= 6).sort((a, b) => b.length - a.length);
const bySlug = new Map(usable.map((c) => [c.slug, c]));

const SETS: [string, RegExp][] = [
  ["LGC", /\blegacy\b/i],
  ["RAD", /\bradiance\b/i],
  ["VEN", /\bvendetta\b/i],
  ["UNL", /\bunleashed\b/i],
  ["SFD", /\bspirit ?forged\b/i],
  ["OGS", /\bproving grounds\b/i],
  ["OGN", /\borigins\b/i],
];
const SPECIAL: [RegExp, string, string][] = [
  [/gift of the rift/i, "null", "Bundle"],
  [/secret garden/i, "null", "Sealed"],
  [/k\/?da/i, "null", "K/DA Couture Collection"],
  [/\bt1\b|faker|worlds champion/i, "null", "T1 Signature Edition"],
  [/arcane/i, "null", "Box Set"],
];

function setOf(title: string, text: string): string {
  for (const [code, re] of SETS) if (re.test(title)) return code;
  let best = "RAD", n = 0;
  for (const [code, re] of SETS) {
    const c = (text.match(new RegExp(re.source, "gi")) ?? []).length;
    if (c > n) { best = code; n = c; }
  }
  return best;
}

function productType(title: string): string {
  if (/vault bundle|\bbundle\b/i.test(title)) return "Bundle";
  if (/showdown/i.test(title)) return "Showdown Decks";
  if (/pre-?rift/i.test(title)) return "Pre-Rift Kit";
  if (/\bpacks?\b/i.test(title) && !/box/i.test(title)) return "Booster Pack";
  return "Booster Box";
}

const HAND: Record<string, Photo[]> = {
  "is-riftbound-origins-still-being-printed": [
    { src: "https://tcgplayer-cdn.tcgplayer.com/product/635368_in_1000x1000.jpg", alt: "Origins booster box: product photo" },
  ],
  "riftbound-box-prices-2026-did-waiting-pay": [
    { src: tcg("711365"), alt: "Radiance booster box: product photo" },
    { src: tcg("661934"), alt: "Spirit Forged booster box: product photo" },
    { src: tcg("635368"), alt: "Origins booster box: product photo" },
  ],
  "riftbound-legacy-champion-decks": [
    { src: `${DECK}_02_ChampionDeck-Tryndamere.jpg?v=1795723072${W}`, alt: "Legacy Champion Deck, Tryndamere: product photo" },
    { src: `${DECK}_03_ChampionDeck-Ashe.jpg?v=1795723156${W}`, alt: "Legacy Champion Deck, Ashe: product photo" },
    { src: `${DECK}_04_ChampionDeck-Garen.jpg?v=1795723183${W}`, alt: "Legacy Champion Deck, Garen: product photo" },
  ],
  // The set's cards have no catalogue photo until it is out: our own captures of the newest reveals.
  "riftbound-legacy-spoilers-set-6": [
    { src: "/legacy-spoilers/lgc-223-lux-light-of-demacia.jpg", alt: "Lux, Light of Demacia (Legacy) card" },
    { src: "/legacy-spoilers/lgc-252-singed-mad-chemist.jpg", alt: "Singed, Mad Chemist (Legacy, Showcase 252/239) card" },
    { src: "/legacy-spoilers/lgc-029-tryndamere-wrathful.jpg", alt: "Tryndamere, Wrathful (Legacy) card" },
  ],
  // Photos of store display cards, labelled as leaks on the page, until Riot shows the cards.
  "riftbound-legacy-legends": [
    { src: "/legacy-legends/vladimir-crimson-reaper-leaked.jpg", alt: "Vladimir, Crimson Reaper (Legacy): leaked photo of a store display card" },
    { src: "/legacy-legends/karma-enlightened-one-leaked.jpg", alt: "Karma, Enlightened One (Legacy): leaked photo of a store display card" },
    { src: "/legacy-legends/illaoi-kraken-priestess-leaked.jpg", alt: "Illaoi, Kraken Priestess (Legacy): leaked photo of a store display card" },
  ],
  // Legacy's first chase card and two signed Radiance Legends, until Legacy shows a Signature of its own.
  "riftbound-legacy-signature-cards": [
    { src: "/legacy-spoilers/lgc-252-singed-mad-chemist.jpg", alt: "Singed, Mad Chemist (Legacy, Showcase 252/239) card" },
    { src: "/radiance-spoilers/seraphine-starry-eyed-songstress-signature.jpg", alt: "Seraphine, Starry-Eyed Songstress (Radiance Signature, 174*/167) card" },
    { src: "/radiance-spoilers/riven-the-exile-signature.jpg", alt: "Riven, The Exile (Radiance Signature, 173*/167) card" },
  ],
};

const out: Record<string, Photo[]> = {};
for (const a of RAW_ARTICLES) {
  if (HAND[a.slug]) { out[a.slug] = HAND[a.slug]; continue; }
  const text = [a.title, a.excerpt, a.tags.join(" "), a.body, JSON.stringify(a.faq ?? [])].join("\n");
  const picks: Photo[] = [];
  const seen = new Set<string>();
  const add = (p: Photo | null) => { if (p && !seen.has(p.src)) { seen.add(p.src); picks.push(p); } };

  const set = setOf(a.title, text);
  let product: Photo | null = null;
  for (const [re, s, t] of SPECIAL) if (re.test(a.title)) { product = sealedPhoto(s, t); break; }
  if (!product) product = sealedPhoto(set, productType(a.title)) ?? sealedPhoto(set, "Booster Box") ?? sealedPhoto(set, "Proving Grounds") ?? sealedPhoto("RAD", "Booster Box");
  const productTitle = /box|bundle|pack|pre-?order|buy|price|deck|gift|sealed|worth|cheap|collection|kit/i.test(a.title);

  // Cards: gallery slugs first, then names the article mentions (title first, then most mentioned).
  for (const e of [a.embed, ...(a.embeds ?? [])]) for (const s of e?.slugs ?? []) { const c = bySlug.get(s); if (c) add(cardPhoto(c)); }
  const hits: { n: string; inTitle: boolean; count: number; price: number }[] = [];
  let rest = text;
  for (const n of names) {
    if (!rest.includes(n)) continue;
    const count = rest.split(n).length - 1;
    rest = rest.split(n).join(" ");
    hits.push({ n, inTitle: a.title.includes(n) || a.title.includes(n.split(",")[0]), count, price: byName.get(n).marketPriceCents ?? 0 });
  }
  hits.sort((x, y) => Number(y.inTitle) - Number(x.inTitle) || y.count - x.count || y.price - x.price);
  // A buying title, or an article that names no card (fees, marketplaces, how-tos): the product leads.
  const productFirst = productTitle || (picks.length === 0 && hits.length === 0);
  if (productFirst) picks.unshift(...(product && !seen.has(product.src) ? (seen.add(product.src), [product]) : []));
  for (const h of hits) { if (picks.length >= 3) break; add(cardPhoto(byName.get(h.n))); }
  // Still short: the set's dearest cards.
  if (picks.length < 2) {
    const top = usable.filter((c) => c.setCode === set).sort((x, y) => (y.marketPriceCents ?? 0) - (x.marketPriceCents ?? 0));
    for (const c of top) { if (picks.length >= 2) break; add(cardPhoto(c)); }
  }
  if (!productFirst) add(product);
  // Every entry carries at least one JPG/PNG (the share image cannot draw WebP).
  if (!picks.some((p) => /\.(jpe?g|png)(\?|$)/i.test(p.src))) add(product ?? sealedPhoto("RAD", "Booster Box"));
  out[a.slug] = picks.slice(0, 3);
  if (!out[a.slug].some((p) => /\.(jpe?g|png)(\?|$)/i.test(p.src))) out[a.slug][2] = product!;
}

const body = `// GENERATED by scripts/article-photos.ts (owner, 2026-12-18: every guide and blog post has a real
// product or card photo). Re-run the script after adding an article; edit HAND there to override.
export type ArticlePhoto = { src: string; alt: string };

export const ARTICLE_PHOTOS: Record<string, ArticlePhoto[]> = ${JSON.stringify(out, null, 2)};
`;
fs.writeFileSync(path.join(ROOT, "src/content/article-photos.ts"), body);
console.log(`${Object.keys(out).length} articles`);
