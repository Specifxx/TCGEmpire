// One-off: rebuilds the store-only price history (src/lib/store-history.ts) from the git history of the public snapshot
// (data/public/, committed since 9 Oct 2026), one day per Sydney day: that day's LAST snapshot commit on main.
// Needs the history: git fetch --shallow-since=2026-10-01 origin main. Overwrites only days it rebuilds.
//   npx tsx scripts/backfill-store-history.ts [since=2026-10-01]
import { execFileSync, spawn } from "node:child_process";
import { sydneyDay } from "../src/lib/price-history";
import {
  storeCardPrices,
  storeSealedPrices,
  writeStoreDay,
  STORE_CARDS_SUBDIR,
  STORE_SEALED_SUBDIR,
  STORE_CARDS_BASIS,
  STORE_SEALED_BASIS,
  type CardListingLike,
  type SealedListingLike,
} from "../src/lib/store-history";

const since = process.argv[2] || "2026-10-01";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30 });

// Reads many blobs through one `git cat-file --batch`.
function catBlobs(shas: string[]): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    const p = spawn("git", ["cat-file", "--batch"]);
    const chunks: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => chunks.push(c));
    p.on("error", reject);
    p.on("close", () => {
      const buf = Buffer.concat(chunks);
      const out = new Map<string, string>();
      let i = 0;
      for (const sha of shas) {
        const nl = buf.indexOf(10, i);
        const size = Number(buf.toString("utf8", i, nl).split(" ")[2]);
        out.set(sha, buf.toString("utf8", nl + 1, nl + 1 + size));
        i = nl + 1 + size + 1;
      }
      resolve(out);
    });
    p.stdin.end(shas.join("\n") + "\n");
  });
}

async function main() {
  const log = git("log", "--format=%H %cI", `--since=${since}`, "origin/main", "--", "data/public/sealed-listings.json").trim().split("\n");
  const lastOfDay = new Map<string, string>();
  for (const line of log.reverse()) {
    const [sha, when] = line.split(" ");
    lastOfDay.set(sydneyDay(new Date(when)).toISOString().slice(0, 10), sha);
  }
  for (const [iso, sha] of [...lastOfDay].sort()) {
    const tree = git("ls-tree", `${sha}:data/public/listings`).trim().split("\n");
    const entries = tree.map((l) => {
      const [meta, name] = l.split("\t");
      return { sha: meta.split(" ")[2], id: name.replace(/\.json$/, "") };
    });
    const sealedSha = git("rev-parse", `${sha}:data/public/sealed-listings.json`).trim();
    const blobs = await catBlobs([...new Set([...entries.map((e) => e.sha), sealedSha])]);
    const cards = storeCardPrices(entries.map((e) => [e.id, JSON.parse(blobs.get(e.sha)!) as CardListingLike[]]));
    const sealed = storeSealedPrices(JSON.parse(blobs.get(sealedSha)!) as SealedListingLike[]);
    writeStoreDay(STORE_CARDS_SUBDIR, iso, STORE_CARDS_BASIS, cards);
    writeStoreDay(STORE_SEALED_SUBDIR, iso, STORE_SEALED_BASIS, sealed);
    console.log(`${iso} ${sha.slice(0, 9)}: ${Object.keys(cards).length} cards, ${Object.keys(sealed).length} sealed`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
