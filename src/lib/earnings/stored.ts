import { gunzipSync, gzipSync } from "node:zlib";
import { prisma } from "@/lib/db";

// THE EARNINGS DASHBOARD READS A STORED COPY (2026-11-06, owner: "admin/earnings now
// takes 10 minutes to load"). DECISIONS.md, "The earnings dashboard reads a stored
// copy". Each reporting API (Stripe, Impact, EPN, AdSense, Anthropic, Vercel) is
// walked from EARNINGS_SINCE in date windows, and the old 30-minute memo lived in
// one server instance's memory, so on Vercel nearly every visit was a cold walk of
// every API. Now each source's last good answer is kept in one OpsSnapshot row
// (`earnings:<key>`, private, never exported), refreshed every three hours by
// /api/cron/earnings-refresh and by the dashboard's Refresh link; the page reads
// the rows (one small query) and never waits on an API unless a row is missing.

export const STORED_PREFIX = "earnings:";
/** A stored copy older than this is reported by the ops monitor (the refresh cron runs every 3 hours). */
export const STORED_OVERDUE_MS = 12 * 3600_000;

// NEON TRANSFER (2026-12-13). These rows are big (13 Dec: product clicks 633 KB, network clicks 518 KB, eBay 439 KB)
// and they cross the wire whole on every read, about 350 reads a day, and again on every write, because Prisma's
// upsert returns the row it wrote. After the listings export and the demand read were cut (11 Dec) this was the
// largest reader left on RM6, roughly 0.1 GB a day, and no row count showed it: the values live in TOAST. Now a
// value over PACK_OVER_BYTES is stored gzipped (JSON shrinks about tenfold; base64 gives a third back) as
// { __gz: "<base64>" }, and a write asks for the key only. A row written before this is read as it is.
const PACK_OVER_BYTES = 2_000;
const PACK_KEY = "__gz";

/** What goes in the json column: the value itself when small, else its gzipped JSON under PACK_KEY. */
export function packStored(value: unknown): unknown {
  const text = JSON.stringify(value);
  if (text === undefined) return null;
  if (Buffer.byteLength(text) <= PACK_OVER_BYTES) return JSON.parse(text);
  return { [PACK_KEY]: gzipSync(Buffer.from(text, "utf8")).toString("base64") };
}

/** The value a json column holds, packed or not. Throws on a packed value that cannot be read. */
export function unpackStored<T>(json: unknown): T {
  if (json && typeof json === "object" && !Array.isArray(json)) {
    const keys = Object.keys(json);
    const packed = (json as Record<string, unknown>)[PACK_KEY];
    if (keys.length === 1 && typeof packed === "string") return JSON.parse(gunzipSync(Buffer.from(packed, "base64")).toString("utf8")) as T;
  }
  return json as T;
}

/** Every stored row under `keys` (without the prefix), in one query. A missing table or row is simply absent. */
export async function readStored<T>(keys: readonly string[]): Promise<Map<string, T>> {
  const rows = await prisma.opsSnapshot
    .findMany({ where: { key: { in: keys.map((k) => STORED_PREFIX + k) } }, select: { key: true, json: true } })
    .catch((e) => {
      console.error("[earnings] stored read failed:", e);
      return [] as { key: string; json: unknown }[];
    });
  const out = new Map<string, T>();
  for (const r of rows) {
    try {
      out.set(r.key.slice(STORED_PREFIX.length), unpackStored<T>(r.json));
    } catch (e) {
      // An unreadable row is a missing row: the next refresh writes it again.
      console.error(`[earnings] stored row ${r.key} could not be unpacked:`, e);
    }
  }
  return out;
}

/** Keep one source's answer. Best effort: a failed write only means the next visit fetches again. */
export async function writeStored(key: string, value: unknown): Promise<void> {
  const k = STORED_PREFIX + key;
  const json = packStored(value) as object;
  await prisma.opsSnapshot
    .upsert({ where: { key: k }, create: { key: k, json }, update: { json }, select: { key: true } })
    .catch((e) => console.error(`[earnings] stored write ${key} failed:`, e));
}
