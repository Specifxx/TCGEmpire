// The card lists the three scanner apps carry: every card each site prices, from the sites' own committed public files.
//   node scanner-ios/scripts/build-packs.mjs --rift . --dex ../CompareEmpire/apps/dexcompare-sealed --mtg ../mtgcompare --out scanner-ios/App/Packs [--extras 1]
// One tab-separated file per site, and a small <site>-extras.json beside it: the week's price moves and the sealed products (Sources/ScanCore/Extras.swift).
// The tab-separated file is read by Sources/ScanCore/Pack.swift. Nothing private: names, numbers, prices, photo addresses.
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((a) => a.trim().split(/\s+/)));
const out = args.out ?? "scanner-ios/App/Packs";
const json = (...p) => JSON.parse(fs.readFileSync(path.join(...p), "utf8"));
const clean = (s) => String(s ?? "").replace(/[\t\r\n]+/g, " ").trim();
const row = (...cells) => cells.map(clean).join("\t");
const prices = (pairs) => pairs.filter(([, v]) => Number.isInteger(v) && v > 0).map(([k, v]) => `${k}:${v}`).join("|");

function write(site, day, kinds, sets, cards) {
  if (cards.length < 1000) throw new Error(`${site}: only ${cards.length} cards, refusing to write a pack`);
  const lines = [row("V", "1", site, day)];
  for (const [code, name, currency] of kinds) lines.push(row("K", code, name, currency));
  for (const s of sets) lines.push(row("S", s.slug, s.name, s.abbr ?? "", s.released ?? ""));
  for (const c of cards) lines.push(row("C", c.id, c.set, c.name, c.number, c.slug, c.image, c.rarity, c.prices));
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `${site}.tsv`);
  fs.writeFileSync(file, lines.join("\n") + "\n");
  console.log(`${site}: ${sets.length} sets, ${cards.length} cards, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, prices of ${day}`);
}

// ─── Extras ────────────────────────────────────────────────────────────────────
// The sites' own rules for a price move (CompareEmpire lib/card-movers.ts): both prices US$5 or more, never past threefold (one odd sale), sets of the last two years.
const MOVE_MIN = 500, MOVE_RATIO = 3, RECENT = 730 * 864e5, MOVES = 30;
const MARKETS = ["US", "UK", "CA", "AU", "NZ", "EU", "SG"];

/** The newest day on file and the oldest one within seven days of it. */
function week(dir) {
  const days = fs.readdirSync(dir).map((f) => f.slice(0, 10)).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
  const day = days.at(-1);
  const from = new Date(Date.parse(day) - 7 * 864e5).toISOString().slice(0, 10);
  const since = days.find((d) => d >= from && d < day);
  if (!since) throw new Error(`${dir}: nothing to compare ${day} with`);
  return { day, since, now: json(dir, `${day}.json`), then: json(dir, `${since}.json`) };
}
/** One row a card, its biggest move, finish by finish. pairs: [kind, then, now][] */
function movers(rows) {
  const moves = [];
  for (const { id, pairs } of rows) {
    let best = null;
    for (const [kind, from, to] of pairs) {
      if (!(from >= MOVE_MIN) || !(to >= MOVE_MIN) || Math.max(from / to, to / from) > MOVE_RATIO) continue;
      const pct = Math.round(((to - from) / from) * 100);
      if (pct && (!best || Math.abs(pct) > Math.abs(best.pct))) best = { id: String(id), kind, from, to, pct };
    }
    if (best) moves.push(best);
  }
  const order = (x, y) => Math.abs(y.pct) - Math.abs(x.pct) || y.to - x.to;
  return { up: moves.filter((m) => m.pct > 0).sort(order).slice(0, MOVES), down: moves.filter((m) => m.pct < 0).sort(order).slice(0, MOVES) };
}
const recent = (sets, day) => (i) => { const t = Date.parse(sets[i].released ?? ""); return t >= Date.parse(day) - RECENT; };

/** Products three or more shops in one market have in stock, the most stocked first. Never names a shop: a price and how many shops. */
function sealedOf(products, limit = 250) {
  const shops = (p) => Object.values(p.prices).reduce((n, [, s]) => n + s, 0);
  return products.filter((p) => p.image && Object.values(p.prices).some(([, s]) => s >= 3)).sort((a, b) => shops(b) - shops(a) || (a.name < b.name ? -1 : 1)).slice(0, limit);
}
function sealedFromStats(root) {
  const stats = new Map();
  for (const s of json(root, "data/public/product-stats.json")) if (s.inStockStores > 0 && s.lowestPriceCents > 0 && MARKETS.includes(s.market)) {
    if (!stats.has(s.productId)) stats.set(s.productId, {});
    stats.get(s.productId)[s.market] = [s.lowestPriceCents, s.inStockStores];
  }
  return sealedOf(json(root, "data/public/products.json").map((p) => ({ name: clean(p.name), type: clean(p.productType), path: `p/${p.slug}`, image: (p.imageUrl ?? "").replace("_in_1000x1000", "_400w"), prices: stats.get(p.id) ?? {} })));
}
function writeExtras(site, x) {
  if (!x.sealed.length) throw new Error(`${site}: no sealed products`);
  const file = path.join(out, `${site}-extras.json`);
  fs.writeFileSync(file, JSON.stringify({ site, ...x }));
  console.log(`${site}: ${x.up.length} up, ${x.down.length} down since ${x.since}, ${x.sealed.length} sealed products, ${(fs.statSync(file).size / 1e3).toFixed(0)} kB`);
}

if (args.dex) {
  const dir = path.join(args.dex, "data/card-prices");
  const file = json(dir, "sets.json");
  const KIND = { Normal: "N", "Reverse Holofoil": "R", Holofoil: "H", "1st Edition": "1", Unlimited: "U", "Unlimited Holofoil": "UH", "1st Edition Holofoil": "1H" };
  const cards = file.sets.flatMap((s, i) => json(dir, "sets", `${s.slug}.json`).map((c) => ({
    id: c.id, set: i, name: c.n, number: c.no, slug: c.s, image: "", rarity: c.r, prices: prices(Object.entries(c.p ?? {}).map(([k, v]) => [KIND[k] ?? k, v])),
  })));
  write("dex", file.generatedAt.slice(0, 10), Object.entries(KIND).map(([n, c]) => [c, n, "USD"]), file.sets, cards);
  if (args.extras) {
    const w = week(path.join(args.dex, "data/card-history"));
    const young = recent(file.sets, w.day);
    const rows = cards.filter((c) => young(c.set) && w.then[c.id] && w.now[c.id]).map((c) => ({ id: c.id, pairs: Object.entries(w.now[c.id]).map(([k, v]) => [KIND[k] ?? k, w.then[c.id][k], v]) }));
    writeExtras("dex", { day: w.day, since: w.since, ...movers(rows), sealedDay: json(args.dex, "data/public/meta.json").generatedAt.slice(0, 10), sealed: sealedFromStats(args.dex) });
  }
}

if (args.mtg) {
  const dir = path.join(args.mtg, "data/cards");
  const file = json(dir, "sets.json");
  const cards = file.sets.flatMap((s, i) => json(dir, "sets", `${s.slug}.json`).cards.map((c) => ({
    id: c.id, set: i, name: c.n, number: c.no, slug: c.s, image: "", rarity: c.r, prices: prices([["N", c.p?.[0]], ["F", c.p?.[1]], ["E", c.p?.[2]]]),
  })));
  write("mtg", file.generatedAt.slice(0, 10), [["N", "Normal", "USD"], ["F", "Foil", "USD"], ["E", "Etched foil", "USD"]], file.sets, cards);
  if (args.extras) {
    const w = week(path.join(args.mtg, "data/card-history"));
    const young = recent(file.sets, w.day);
    const rows = cards.filter((c) => young(c.set) && w.then[c.id] && w.now[c.id]).map((c) => ({ id: c.id, pairs: ["N", "F", "E"].map((k, i) => [k, w.then[c.id][i], w.now[c.id][i]]) }));
    writeExtras("mtg", { day: w.day, since: w.since, ...movers(rows), sealedDay: json(args.mtg, "data/public/meta.json").generatedAt.slice(0, 10), sealed: sealedFromStats(args.mtg) });
  }
}

if (args.rift) {
  const all = json(args.rift, "data/public/cards.json");
  const meta = json(args.rift, "data/public/meta.json");
  const day = String(meta.generatedAt ?? meta.exportedAt ?? new Date().toISOString()).slice(0, 10);
  const sets = [];
  const index = new Map();
  const cards = all.map((c) => {
    if (!index.has(c.setCode)) { index.set(c.setCode, sets.length); sets.push({ slug: c.setCode.toLowerCase(), name: c.setName, abbr: c.setCode, released: "" }); }
    return {
      id: c.id, set: index.get(c.setCode), name: c.name + (c.isPromo && !/promo/i.test(c.name) ? " (Promo)" : ""), number: c.collectorNumber, slug: c.slug, image: c.imageThumbUrl ?? c.imageUrl ?? "", rarity: c.rarity,
      prices: prices([["US", c.lowestPriceCentsUs], ["AU", c.lowestPriceCents], ["UK", c.lowestPriceCentsUk], ["EU", c.lowestPriceCentsEu], ["CA", c.lowestPriceCentsCa], ["SG", c.lowestPriceCentsSg]]),
    };
  });
  write("rift", day, [["US", "United States", "USD"], ["AU", "Australia", "AUD"], ["UK", "United Kingdom", "GBP"], ["EU", "Europe", "EUR"], ["CA", "Canada", "CAD"], ["SG", "Singapore", "SGD"]], sets, cards);
  if (args.extras) {
    // TCGplayer's market price, as on the sites' own charts; a shop price moves when one shop sells out.
    const w = week(path.join(args.rift, "data/price-history/tcg-market"));
    const rows = cards.filter((c) => w.now.prices[c.id]).map((c) => ({ id: c.id, pairs: [["", w.then.prices[c.id], w.now.prices[c.id]]] }));
    // The day's checked price of each product (data/price-history/sealed), with how many shops have it. Only products named by set and type.
    const sealedDays = fs.readdirSync(path.join(args.rift, "data/price-history/sealed")).filter((f) => f.endsWith(".json")).sort();
    const today = json(args.rift, "data/price-history/sealed", sealedDays.at(-1));
    const setName = new Map(sets.map((s) => [s.abbr, s.name]));
    const groups = new Map();
    for (const l of json(args.rift, "data/public/sealed-listings.json")) {
      const [code, type, more] = l.groupKey.split("|");
      if (!l.inStock || !type || more || !setName.has(code) || ["ebay", "tcgplayer", "amazon"].includes(l.retailer)) continue;
      const g = groups.get(l.groupKey) ?? { name: `${setName.get(code)} ${type}`, type, image: "", shops: {} };
      (g.shops[l.country] ??= new Set()).add(l.retailer);
      groups.set(l.groupKey, g);
    }
    // TCGplayer's own photo of the product, else a shop's.
    for (const l of json(args.rift, "data/public/sealed-listings.json")) { const g = groups.get(l.groupKey); if (g && l.imageUrl && (!g.image || l.retailer === "tcgplayer") && l.retailer !== "ebay") g.image = l.imageUrl; }
    const slug = (k) => k.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, ""); // src/lib/sealed-slug.ts
    const sealed = sealedOf([...groups].map(([k, g]) => ({ name: g.name, type: g.type, path: `sealed/${slug(k)}`, image: g.image, prices: Object.fromEntries(Object.entries(today.prices[k] ?? {}).filter(([m, v]) => v > 0 && g.shops[m]).map(([m, v]) => [m, [v, g.shops[m].size]])) })));
    writeExtras("rift", { day: w.day, since: w.since, ...movers(rows), sealedDay: today.day, sealed });
  }
}
