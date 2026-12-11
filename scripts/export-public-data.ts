// Exports every PUBLIC table from the operational database into data/public/
// (the file store, src/lib/public-data/). Run by refresh-prices.yml after the
// morning import, by export-public-data.yml on demand, and safe to re-run.
// DECISIONS.md, "Public data moves out of Neon into the repository", 2026-10-09.
//
//   npx tsx scripts/export-public-data.ts      write data/public/ (PUBLIC_DATA_DIR overrides)
//
// A FULL SNAPSHOT. Every run rewrites the whole directory from the database:
// listings files for cards that no longer have a listing are deleted. That is
// what makes the files a faithful copy rather than an accumulation.
//
// VERIFIED. After writing, the files are read back through the same store and
// engine the site uses, and each table's row count, every card's listing count
// and a sample of cards' cheapest prices are compared with what was read from
// the database. Any mismatch fails the run, and a failed run publishes nothing.
//
// COST. One paged read of each public table, except the listings table (the
// bulk: ~245k rows, ~110 MB a full read), which since 2026-12-11 is read as a
// diff against the snapshot already on disk: a hash per row, the changed rows
// in full, one checksum (lib/public-data/listing-diff.ts; ~15 MB). Any doubt
// and it reads the table in full; EXPORT_FULL_LISTINGS=1 forces that.
import fs from "node:fs";
import path from "node:path";

// The exporter must read the DATABASE, never the files it is about to replace.
process.env.PUBLIC_DATA_MODE = "db";

import { prisma, OPERATIONAL_URL_SOURCE } from "../src/lib/db";
import { buildPublicFiles, type Tables } from "../src/lib/public-data/export";
import { FILES, PUBLIC_DATA_FORMAT, snapshotDir } from "../src/lib/public-data/format";
import { modelInfo, PUBLIC_MODELS, type ModelName } from "../src/lib/public-data/models";
import { publicDataSource, resetPublicDataSource } from "../src/lib/public-data/store";
import { runPublicQuery } from "../src/lib/public-data/engine";
import { CONTENT_SQL, contentDigest, planListingDiff, type HashedRow } from "../src/lib/public-data/listing-diff";
import { Prisma } from "@prisma/client";

const PAGE = 20_000;

type Delegate = { findMany: (args: Record<string, unknown>) => Promise<Record<string, unknown>[]> };

function delegateOf(model: ModelName): Delegate {
  const key = model[0].toLowerCase() + model.slice(1);
  return (prisma as unknown as Record<string, Delegate>)[key];
}

/** Every row of a table, in pages ordered by its primary key, all scalar columns. */
async function readAll(model: ModelName): Promise<Record<string, unknown>[]> {
  const info = modelInfo(model);
  const select = Object.fromEntries(info.scalarFields.map((f) => [f.name, true]));
  const keyFields = info.fields.has("id") ? ["id"] : model === "SealedGroupFirstSeen" ? ["groupKey", "country"] : null;
  if (!keyFields) throw new Error(`no ordering key for ${model}`);
  const out: Record<string, unknown>[] = [];
  for (let skip = 0; ; skip += PAGE) {
    const page = await delegateOf(model).findMany({
      select,
      orderBy: keyFields.map((f) => ({ [f]: "asc" })),
      skip,
      take: PAGE,
    });
    out.push(...page);
    if (page.length < PAGE) break;
  }
  return out;
}

/** The previous snapshot's listings, cardId restored from the file name. Null when there is none to trust. */
function previousListings(dir: string): Record<string, unknown>[] | null {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, FILES.meta), "utf8")) as { format?: number };
    if (meta.format !== PUBLIC_DATA_FORMAT) return null;
    const listingsDir = path.join(dir, FILES.listingsDir);
    const out: Record<string, unknown>[] = [];
    for (const f of fs.readdirSync(listingsDir)) {
      if (!f.endsWith(".json")) continue;
      const cardId = f.slice(0, -".json".length);
      for (const r of JSON.parse(fs.readFileSync(path.join(listingsDir, f), "utf8")) as Record<string, unknown>[]) out.push({ ...r, cardId });
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
}

/**
 * RetailerPrice without re-reading unchanged rows (lib/public-data/listing-diff.ts):
 * hashes + lastSeen minutes, then only the rows with a new hash in full, then one
 * checksum row. Null (and the caller reads the table in full) on any doubt.
 */
async function readListingsByDiff(dir: string): Promise<Record<string, unknown>[] | null> {
  if (process.env.EXPORT_FULL_LISTINGS === "1") return null;
  const previous = previousListings(dir);
  if (!previous) {
    console.log("  RetailerPrice: no previous snapshot to diff against; reading in full.");
    return null;
  }
  const content = Prisma.raw(CONTENT_SQL);
  const hashed = await prisma.$queryRaw<HashedRow[]>`
    SELECT left(md5(${content}), 16) AS "h", floor(extract(epoch FROM "lastSeen") / 60)::int AS "m"
    FROM "RetailerPrice"`;
  const plan = planListingDiff(hashed, previous);
  // Mostly new hashes (a first run on a foreign or very old snapshot): each batch below scans the table once, and
  // the full read costs no more transfer than fetching nearly every row this way.
  if (plan.fetch.length > hashed.length / 2) {
    console.log(`  RetailerPrice: ${plan.fetch.length} of ${hashed.length} rows are new against the snapshot; reading in full.`);
    return null;
  }
  const fresh: Record<string, unknown>[] = [];
  const fields = modelInfo("RetailerPrice").scalarFields.map((f) => f.name).filter((n) => n !== "id");
  const cols = Prisma.raw(fields.map((n) => `"${n}"`).join(", "));
  for (let i = 0; i < plan.fetch.length; i += 5_000) {
    const batch = plan.fetch.slice(i, i + 5_000);
    fresh.push(
      ...(await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT ${cols} FROM "RetailerPrice" WHERE left(md5(${content}), 16) = ANY(${batch}::text[])`),
    );
  }
  const rows = [...plan.reused, ...fresh];
  const [check] = await prisma.$queryRaw<{ n: number; digest: string | null }[]>`
    SELECT count(*)::int AS "n", md5(string_agg(md5(${content}), '' ORDER BY md5(${content}))) AS "digest"
    FROM "RetailerPrice"`;
  const digest = contentDigest(rows);
  if (check.n !== rows.length || check.digest !== digest) {
    console.warn(`::warning::RetailerPrice diff did not check out (database ${check.n} rows, rebuilt ${rows.length}; digests ${check.n === rows.length ? "differ" : "not compared"}); reading in full.`);
    return null;
  }
  console.log(`  RetailerPrice: ${plan.reused.length} rows unchanged (hash only), ${fresh.length} read in full; checksum matches.`);
  return rows;
}

function writeTree(dir: string, files: Map<string, string>): { written: number; removed: number; bytes: number } {
  fs.mkdirSync(path.join(dir, FILES.listingsDir), { recursive: true });
  let written = 0;
  let bytes = 0;
  for (const [rel, body] of files) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    bytes += Buffer.byteLength(body);
    const prev = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    if (prev === body) continue;
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, file);
    written++;
  }
  let removed = 0;
  const listingsDir = path.join(dir, FILES.listingsDir);
  for (const f of fs.readdirSync(listingsDir)) {
    if (!files.has(`${FILES.listingsDir}/${f}`)) {
      fs.rmSync(path.join(listingsDir, f));
      removed++;
    }
  }
  return { written, removed, bytes };
}

function verify(dir: string, tables: Tables): string[] {
  resetPublicDataSource();
  const src = publicDataSource(dir);
  const problems: string[] = [];
  for (const model of PUBLIC_MODELS) {
    const want = tables[model]?.length ?? 0;
    const got = runPublicQuery(src, model, "count", {}) as number;
    if (got !== want) problems.push(`${model}: database ${want} rows, files ${got}`);
  }
  // Every card's listing count, and its cheapest in-stock price per market.
  const dbCounts = new Map<string, number>();
  const dbMin = new Map<string, number>();
  for (const r of tables.RetailerPrice ?? []) {
    const id = String(r.cardId);
    dbCounts.set(id, (dbCounts.get(id) ?? 0) + 1);
    if (r.inStock) {
      const k = `${id}|${r.country}`;
      const p = Number(r.priceCents);
      if (!dbMin.has(k) || p < (dbMin.get(k) as number)) dbMin.set(k, p);
    }
  }
  const fileGroups = runPublicQuery(src, "RetailerPrice", "groupBy", { by: ["cardId"], _count: { _all: true } }) as { cardId: string; _count: { _all: number } }[];
  for (const g of fileGroups) if (dbCounts.get(g.cardId) !== g._count._all) problems.push(`listings of ${g.cardId}: database ${dbCounts.get(g.cardId) ?? 0}, files ${g._count._all}`);
  const fileMin = runPublicQuery(src, "RetailerPrice", "groupBy", { by: ["cardId", "country"], where: { inStock: true }, _min: { priceCents: true } }) as { cardId: string; country: string; _min: { priceCents: number } }[];
  if (fileMin.length !== dbMin.size) problems.push(`cheapest-per-market groups: database ${dbMin.size}, files ${fileMin.length}`);
  for (const g of fileMin) if (dbMin.get(`${g.cardId}|${g.country}`) !== g._min.priceCents) problems.push(`cheapest ${g.cardId} ${g.country}: database ${dbMin.get(`${g.cardId}|${g.country}`)}, files ${g._min.priceCents}`);
  return problems.slice(0, 40);
}

async function main() {
  const dir = snapshotDir();
  console.log(`Exporting public data from ${OPERATIONAL_URL_SOURCE} into ${path.relative(process.cwd(), dir) || dir}`);
  if (OPERATIONAL_URL_SOURCE === "NONE") throw new Error("No operational database is set; refusing to export an empty snapshot.");

  const tables: Tables = {};
  for (const model of PUBLIC_MODELS) {
    const t = Date.now();
    tables[model] = (model === "RetailerPrice" ? await readListingsByDiff(dir) : null) ?? (await readAll(model));
    console.log(`  ${model.padEnd(22)} ${String(tables[model]!.length).padStart(7)} rows  (${Date.now() - t} ms)`);
  }
  if (!tables.Card?.length) throw new Error("The database returned no cards; refusing to publish an empty catalogue.");

  const files = buildPublicFiles(tables, { generatedAt: new Date(), source: OPERATIONAL_URL_SOURCE });
  const { written, removed, bytes } = writeTree(dir, files);
  console.log(`Wrote ${written} changed file(s), removed ${removed}; ${files.size} files, ${(bytes / 1e6).toFixed(1)} MB in all.`);

  const problems = verify(dir, tables);
  if (problems.length) {
    for (const p of problems) console.error(`::error::${p}`);
    throw new Error(`${problems.length} verification problem(s); the files are not a faithful copy.`);
  }
  console.log("Verified: every table's row count, every card's listing count and every cheapest price match the database.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
