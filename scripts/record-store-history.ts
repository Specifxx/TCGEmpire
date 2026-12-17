// Writes today's store-only price history (src/lib/store-history.ts) from the public snapshot the import just exported.
// refresh-prices.yml runs it after scripts/export-public-data.ts; scripts/publish-price-history.sh commits it. Never fatal.
//   npx tsx scripts/record-store-history.ts [data/public]
import path from "node:path";
import { sydneyDay } from "../src/lib/price-history";
import {
  readPublicSnapshot,
  storeCardPrices,
  storeSealedPrices,
  writeStoreDay,
  STORE_CARDS_SUBDIR,
  STORE_SEALED_SUBDIR,
  STORE_CARDS_BASIS,
  STORE_SEALED_BASIS,
} from "../src/lib/store-history";

const dir = process.argv[2] || path.join(process.cwd(), "data", "public");
try {
  const iso = sydneyDay().toISOString().slice(0, 10);
  const snap = readPublicSnapshot(dir);
  const cards = storeCardPrices(snap.cards);
  const sealed = storeSealedPrices(snap.sealed);
  const a = writeStoreDay(STORE_CARDS_SUBDIR, iso, STORE_CARDS_BASIS, cards);
  const b = writeStoreDay(STORE_SEALED_SUBDIR, iso, STORE_SEALED_BASIS, sealed);
  console.log(`Store history ${iso}: ${Object.keys(cards).length} cards (${a ?? "not written"}), ${Object.keys(sealed).length} sealed groups (${b ?? "not written"}).`);
} catch (e) {
  console.warn("Store history: not written:", e);
}
