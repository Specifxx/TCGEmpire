// The price import between the two main ones (.github/workflows/sealed-refresh.yml, 01:00 and 13:00 UTC; owner, 2027-01-01): every card shop,
// TCGplayer, Cardmarket and CardTrader, the lowest prices, then every sealed shop. Never eBay: its daily calls belong to refresh-prices.yml.
// A file of its own, so a change here never starts refresh-prices.yml's push re-import.
// Run: npx tsx scripts/import-between.ts
import { importPrices } from "../src/lib/price-import";
import { prisma } from "../src/lib/db";

process.env.EBAY_REFRESH = "false"; // read by importPrices when it runs, whatever the workflow passed

importPrices()
  .then((s) => console.log(`Done. ${s.totalMatched} matched, ${s.totalUnmatched} unmatched. ${s.cardsPriced} cards now have prices.`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
