// Real photos sellers took, for the accuracy test: one per card, from the eBay listings RiftCompare already shows (public data).
// The listing's own title must carry the card's number, so the photo is known to be that card. Never saved to the repository.
import fs from "node:fs";
const [root, out, cap = "150"] = process.argv.slice(2);
const cards = new Map(JSON.parse(fs.readFileSync(`${root}/data/public/cards.json`, "utf8")).map((c) => [c.id, c]));
const seen = new Set();
const rows = [];
for (const a of JSON.parse(fs.readFileSync(`${root}/data/public/ebay-ads.json`, "utf8"))) {
  const c = cards.get(a.cardId);
  if (!c || !a.imageUrl || seen.has(a.imageUrl) || seen.has(a.cardId)) continue;
  const num = c.collectorNumber.split("/")[0].toLowerCase().replace(/^0+/, "");
  const t = a.title.toLowerCase();
  if (/psa|bgs|cgc|slab|lot|playset|x\s?\d|\dx|japan|chinese|korean|french|german/.test(t)) continue;
  if (!new RegExp(`(^|[^0-9a-z])0*${num.replace(/\*/g, "\\*")}($|[^0-9a-z*])`).test(t)) continue;
  seen.add(a.cardId); seen.add(a.imageUrl);
  rows.push({ id: a.cardId, title: a.title, url: a.imageUrl.replace(/s-l\d+\.jpg/, "s-l1600.jpg") });
}
rows.sort((x, y) => x.url.localeCompare(y.url));
fs.writeFileSync(out, JSON.stringify(rows.slice(0, +cap)));
console.log(`${rows.length} usable seller photos, kept ${Math.min(rows.length, +cap)}`);
