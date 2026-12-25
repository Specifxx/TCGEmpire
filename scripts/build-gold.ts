// Builds the Gold and Diamond tools' files (src/lib/gold-file.ts) from the store-only day files and today's public snapshot.
// refresh-prices.yml runs it right after build-insights.ts; never fatal.
//   npx tsx scripts/build-gold.ts
import fs from "node:fs";
import path from "node:path";
import { NOT_A_STORE, readPublicSnapshot, readStoreSeries, STORE_CARDS_SUBDIR, STORE_SEALED_SUBDIR } from "../src/lib/store-history";
import { toHistory } from "../src/lib/insights";
import { goldFile, goldRows, type GoldMeta, type GoldRow } from "../src/lib/gold-tools";
import { goldPath } from "../src/lib/gold-file";
import { sealedPageIndexable } from "../src/lib/sealed-fold";
import { sealedPath } from "../src/lib/sealed-slug";
import { cardHref } from "../src/lib/card-url";
import { joinOverlapping, typeLabel } from "../src/lib/price-report";
import { currencyOf, type Country } from "../src/lib/country";
import { SETS } from "../src/lib/constants";

const MARKETS: Country[] = ["US", "AU", "UK", "CA", "EU", "SG"];
const MIN = { single: 200, sealed: 500 };
const pub = path.join(process.cwd(), "data", "public");

type Listing = { retailer: string; retailerName?: string; priceCents: number; inStock: boolean; country: string; currency?: string | null; derived?: boolean | null };
type SealedRow = Listing & { groupKey: string; productType: string; setCode: string | null; imageUrl: string | null };
type Offers = Map<string, Map<string, Map<string, number>>>;

function addOffer(acc: Offers, id: string, r: Listing) {
  if (!r.inStock || r.derived || NOT_A_STORE.test(r.retailer) || !(r.priceCents > 0)) return;
  if (r.currency && r.currency !== currencyOf(r.country as Country)) return;
  const m = acc.get(r.country) ?? acc.set(r.country, new Map()).get(r.country)!;
  const by = m.get(id) ?? m.set(id, new Map()).get(id)!;
  const store = r.retailerName || r.retailer;
  const cur = by.get(store);
  if (cur == null || r.priceCents < cur) by.set(store, r.priceCents);
}

try {
  const snap = readPublicSnapshot(pub);
  const cards = JSON.parse(fs.readFileSync(path.join(pub, "cards.json"), "utf8")) as { id: string; name: string; slug: string | null; imageThumbUrl: string | null; setName: string | null; collectorNumber: string | null }[];
  const setName = new Map(SETS.map((s) => [s.code as string, s.name as string]));
  const meta = new Map<string, GoldMeta>();
  for (const c of cards)
    meta.set(c.id, { name: c.collectorNumber ? `${c.name} #${c.collectorNumber}` : c.name, href: cardHref({ id: c.id, slug: c.slug }), img: c.imageThumbUrl, set: c.setName, kind: "single" });
  const offers: Offers = new Map();
  for (const [id, rows] of snap.cards) for (const r of rows as Listing[]) addOffer(offers, id, r);
  for (const r of snap.sealed as unknown as SealedRow[]) {
    if (!r.setCode || !sealedPageIndexable(r.groupKey)) continue;
    addOffer(offers, r.groupKey, r);
    const cur = meta.get(r.groupKey);
    const img = r.imageUrl && /tcgplayer/i.test(`${r.retailer} ${r.imageUrl}`) ? r.imageUrl : (cur?.img ?? r.imageUrl);
    const set = setName.get(r.setCode) ?? null;
    meta.set(r.groupKey, { name: joinOverlapping(set ?? r.setCode, typeLabel(r.setCode, r.productType)), href: sealedPath(r.groupKey), img, set, kind: "sealed" });
  }
  const histories = [toHistory(readStoreSeries(STORE_CARDS_SUBDIR)), toHistory(readStoreSeries(STORE_SEALED_SUBDIR))];
  for (const m of MARKETS) {
    const today = offers.get(m) ?? new Map();
    const rows: GoldRow[] = histories.flatMap((h) => (h ? goldRows(h, m, (id) => meta.get(id) ?? null, today, MIN) : []));
    const h = histories[0] ?? histories[1];
    if (!h || !rows.length) {
      console.log(`Gold ${m}: nothing to write.`);
      continue;
    }
    const f = goldFile(m, currencyOf(m), new Date(h.through * 86_400_000).toISOString().slice(0, 10), h.through - h.since + 1, rows, today);
    const file = goldPath(m);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(f)}\n`);
    fs.renameSync(`${file}.tmp`, file);
    console.log(`Gold ${m}: ${f.rows.length} of ${rows.length} products, ${f.stores.length} stores, ${(fs.statSync(file).size / 1e3).toFixed(0)} KB.`);
  }
} catch (e) {
  console.warn("Gold tools: not built:", e);
}
