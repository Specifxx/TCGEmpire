// The listings export without re-reading every listing (2026-12-11).
//
// WHY. scripts/export-public-data.ts read every RetailerPrice row from Neon on
// every run: ~245,000 rows, ~110 MB of transfer, and since 2026-12-09 it runs
// after BOTH daily imports. With Rising Cards' demand read it was most of the
// operational project's ~0.5 GB a day (RM6, 11 Dec: 1.49 of 5 GB ten days into
// the month). Yet between two exports only ~15% of the rows change: the rest
// come back exactly as the files already hold them, apart from lastSeen.
//
// HOW. The database hashes each row's content (every published column except
// lastSeen, which the files keep at minute precision and usually not at all)
// and returns only the hash and the row's lastSeen minute: ~40 bytes a row
// instead of ~400. A row whose hash the previous snapshot already has is
// rebuilt from that snapshot; only the rows with a new hash are read in full.
// Then ONE aggregate row checks the result: the row count and an md5 over every
// row's full content hash must equal the same digest computed here over the
// rebuilt rows. Any mismatch (a row changed between the reads, a format quirk,
// a missing or foreign snapshot) and the exporter reads the table in full, as
// before. The files written are the same either way: the export's own verify
// still runs on top.
//
// PURE: no database, no file system. The SQL that must match rowContent() is
// CONTENT_SQL, kept beside it so the two cannot drift; tests/listing-diff.test.ts
// checks the pair against a real Postgres when one is at hand, and the JS side
// always.
import { createHash } from "node:crypto";

/** The published columns the hash covers, in this order. lastSeen is not one. */
export const HASHED_COLUMNS = [
  "cardId",
  "retailer",
  "retailerName",
  "title",
  "url",
  "condition",
  "isFoil",
  "priceCents",
  "shippingCents",
  "currency",
  "inStock",
  "derived",
  "country",
] as const;

const SEP = "\x1f";
const NULL = "\\N";

const bool = (v: unknown) => (v === null || v === undefined ? NULL : v ? "t" : "f");
const num = (v: unknown) => (v === null || v === undefined ? NULL : String(Math.trunc(Number(v))));
const str = (v: unknown) => (v === null || v === undefined ? NULL : String(v));

/** The canonical text of one listing's content (CONTENT_SQL's twin). */
export function rowContent(r: Record<string, unknown>): string {
  return [
    str(r.cardId),
    str(r.retailer),
    str(r.retailerName),
    str(r.title),
    str(r.url),
    str(r.condition),
    bool(r.isFoil),
    num(r.priceCents),
    num(r.shippingCents),
    str(r.currency),
    bool(r.inStock),
    bool(r.derived),
    str(r.country),
  ].join(SEP);
}

/** SQL for the same text, over "RetailerPrice". Must stay in step with rowContent(). */
export const CONTENT_SQL = `concat_ws(chr(31),
  COALESCE("cardId", '\\N'), COALESCE("retailer", '\\N'), COALESCE("retailerName", '\\N'),
  COALESCE("title", '\\N'), COALESCE("url", '\\N'), COALESCE("condition", '\\N'),
  CASE WHEN "isFoil" IS NULL THEN '\\N' WHEN "isFoil" THEN 't' ELSE 'f' END,
  COALESCE("priceCents"::text, '\\N'), COALESCE("shippingCents"::text, '\\N'),
  COALESCE("currency", '\\N'),
  CASE WHEN "inStock" IS NULL THEN '\\N' WHEN "inStock" THEN 't' ELSE 'f' END,
  CASE WHEN "derived" IS NULL THEN '\\N' WHEN "derived" THEN 't' ELSE 'f' END,
  COALESCE("country", '\\N'))`;

export const md5 = (s: string) => createHash("md5").update(s, "utf8").digest("hex");
/** The short hash the bulk read returns: 64 bits is plenty to pair ~250k rows. */
export const shortHash = (s: string) => md5(s).slice(0, 16);

/** md5 over every row's full content md5, sorted: CHECKSUM_SQL's twin. */
export function contentDigest(rows: readonly Record<string, unknown>[]): string {
  const all = rows.map((r) => md5(rowContent(r))).sort();
  return md5(all.join(""));
}

export interface HashedRow {
  h: string; // shortHash of the row's content
  m: number; // floor(lastSeen / 1 minute), in minutes since the epoch
}

export interface DiffPlan {
  /** Rows rebuilt from the previous snapshot, with the database's lastSeen minute. */
  reused: Record<string, unknown>[];
  /** Short hashes to read in full (every database row carrying one of them). */
  fetch: string[];
}

/**
 * Pairs the database's hashes with the previous snapshot's rows. A hash is
 * reused only when the snapshot holds at least as many rows with it as the
 * database does (identical rows can repeat); otherwise every row with that
 * hash is read in full.
 */
export function planListingDiff(db: readonly HashedRow[], previous: readonly Record<string, unknown>[]): DiffPlan {
  const prevBy = new Map<string, Record<string, unknown>[]>();
  for (const r of previous) {
    const h = shortHash(rowContent(r));
    const list = prevBy.get(h);
    if (list) list.push(r);
    else prevBy.set(h, [r]);
  }
  const dbBy = new Map<string, number[]>();
  for (const r of db) {
    const list = dbBy.get(r.h);
    if (list) list.push(r.m);
    else dbBy.set(r.h, [r.m]);
  }
  const reused: Record<string, unknown>[] = [];
  const fetch: string[] = [];
  for (const [h, minutes] of dbBy) {
    const prev = prevBy.get(h);
    if (!prev || prev.length < minutes.length) {
      fetch.push(h);
      continue;
    }
    minutes.forEach((m, i) => {
      const row: Record<string, unknown> = {};
      for (const c of HASHED_COLUMNS) row[c] = prev[i][c] ?? null;
      row.lastSeen = new Date(m * 60_000);
      reused.push(row);
    });
  }
  return { reused, fetch };
}
