import { readFileSync } from "node:fs";

// meta.seen holds each store's common import minute. A new export can still
// contain yesterday's prices. Keep the commit fallback for older snapshots.
const commit = Number(process.argv[2]);
if (!Number.isSafeInteger(commit) || commit <= 0) throw new Error("Expected Unix commit time");
let newest = 0;
try {
  const meta = JSON.parse(readFileSync("data/public/meta.json", "utf8"));
  for (const value of Object.values(meta.seen?.RetailerPrice ?? {})) {
    const at = Math.floor(Date.parse(value) / 1000);
    if (at > newest && at <= commit) newest = at;
  }
} catch (error) {
  console.error("Could not read store timestamps:", error.message);
}
if (!newest) console.error("::warning::No usable store timestamps. Falling back to snapshot commit.");
console.log(newest || commit);
