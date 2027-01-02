// The card lists the three scanner apps carry: every card each site prices, from the sites' own committed public files.
//   node scanner-ios/scripts/build-packs.mjs --rift . --dex ../CompareEmpire/apps/dexcompare-sealed --mtg ../mtgcompare --out scanner-ios/App/Packs
// One tab-separated file per site (Sources/ScanCore/Pack.swift reads it). Nothing private: names, numbers, prices, photo addresses.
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

if (args.dex) {
  const dir = path.join(args.dex, "data/card-prices");
  const file = json(dir, "sets.json");
  const KIND = { Normal: "N", "Reverse Holofoil": "R", Holofoil: "H", "1st Edition": "1", Unlimited: "U", "Unlimited Holofoil": "UH", "1st Edition Holofoil": "1H" };
  const cards = file.sets.flatMap((s, i) => json(dir, "sets", `${s.slug}.json`).map((c) => ({
    id: c.id, set: i, name: c.n, number: c.no, slug: c.s, image: "", rarity: c.r, prices: prices(Object.entries(c.p ?? {}).map(([k, v]) => [KIND[k] ?? k, v])),
  })));
  write("dex", file.generatedAt.slice(0, 10), Object.entries(KIND).map(([n, c]) => [c, n, "USD"]), file.sets, cards);
}

if (args.mtg) {
  const dir = path.join(args.mtg, "data/cards");
  const file = json(dir, "sets.json");
  const cards = file.sets.flatMap((s, i) => json(dir, "sets", `${s.slug}.json`).cards.map((c) => ({
    id: c.id, set: i, name: c.n, number: c.no, slug: c.s, image: "", rarity: c.r, prices: prices([["N", c.p?.[0]], ["F", c.p?.[1]], ["E", c.p?.[2]]]),
  })));
  write("mtg", file.generatedAt.slice(0, 10), [["N", "Normal", "USD"], ["F", "Foil", "USD"], ["E", "Etched foil", "USD"]], file.sets, cards);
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
}
