import { inflateRawSync } from "node:zlib";
import type { DayAmount, TagDay } from "./core";

// AMAZON ASSOCIATES ON THE EARNINGS DASHBOARD (2026-11-03, owner: "is there a
// way to get Amazon on our earnings dashboard as well?"). DECISIONS.md, "Amazon
// earnings from uploaded reports".
//
// Amazon has no reporting API an account our size can use: its "Creators API
// Reports" (the old data feed) is opened only for publishers with tens of
// thousands of sales a month, and the Creators API itself is product data. So
// the earnings come from the report every account CAN download: Associates
// Central → Reports → Download reports → Earnings (the "Fee-Earnings" file),
// one row per item shipped, with its Tracking ID, ship date and ad fee. The
// owner (or Claude in Chrome) uploads it on /admin/earnings, a ZIP or the CSV
// inside, once a week per Amazon store; an upload REPLACES that store's days in
// the range it covers, so uploading the same month again never counts it twice.
//
// PURE except the ZIP reader (node:zlib): tests/earnings-amazon.test.ts holds it.

/** One Amazon store (each is its own Associates account and currency). */
export const AMAZON_STORES = [
  { key: "au", label: "Amazon.com.au", currency: "AUD" },
  { key: "us", label: "Amazon.com", currency: "USD" },
  { key: "uk", label: "Amazon.co.uk", currency: "GBP" },
  { key: "ca", label: "Amazon.ca", currency: "CAD" },
  { key: "de", label: "Amazon.de", currency: "EUR" },
] as const;
export type AmazonStoreKey = (typeof AMAZON_STORES)[number]["key"];
/** The stores still read. Amazon.de was dropped (owner, 26 Dec 2026: "forget about amazon germany"): its saved figures still count,
 *  but it is never called late, never asks for a sign-in and is left out of the read prompt. */
export const AMAZON_READ_STORES = AMAZON_STORES.filter((s) => s.key !== "de");
export const amazonStore = (key: string) => AMAZON_STORES.find((s) => s.key === key) ?? null;
export const amazonStoreForCurrency = (currency: string) => AMAZON_STORES.find((s) => s.currency === currency) ?? null;

/** Amazon's own figures come from reports read in the owner's browser: signed out of a country, that country just stops, and the
 *  week looks like a collapse (21 Dec 2026: A$30 and 186 clicks, of which only Australia was real). Says so when a country's reports
 *  end more than a day before the week did, with our own count of Amazon clicks beside it. Null when complete. Pure. */
export function amazonGapLine(throughBy: Record<string, string> | undefined, weekTo: string, ownClicks: number | null): string | null {
  const short = Object.entries(throughBy ?? {}).filter(([label, day]) => AMAZON_READ_STORES.some((s) => s.label === label) && Date.parse(weekTo) - Date.parse(day) > 864e5);
  if (!short.length) return null;
  return `Not the whole week: ${short.map(([label, day]) => `${label} is read only to ${day}`).join(", ")}.${ownClicks != null ? ` Our own count of Amazon clicks this week: ${ownClicks}.` : ""}`;
}

// WHICH SITE EACH TRACKING ID BELONGS TO. The AU account has one ID per site
// (2026-11-03) and the engine sites have their own US IDs; the other IDs are
// shared by several sites, so their money is "Amazon, shared ID" and never
// credited to one site it may not belong to. The ascsubtag every link carries
// would split them, but Amazon reports subtags only to accounts it grants
// subtag reporting. An ID missing here also lands in the shared group, by name.
export const AMAZON_SHARED = "amazon";
export const AMAZON_TRACKING_SITES: Record<string, string> = {
  "riftcompare-22": "rc",
  "opcompare-22": "oc",
  "mtgcompare-22": "mtg",
  "mtgcreators-22": "mtg",
  "dexcompare-22": "dex",
  "cecompare-22": "ce",
  "ceinstagram-22": "ce",
  "gundamcompare-22": "gundam",
  "gundamcompare-20": "gundam",
  "lorcanacompare-22": "lorcana",
  "lorcanacompare-20": "lorcana",
  "ygocompare-22": "ygo",
  "ygocompare-20": "ygo",
  "cyberpunkcompare-22": "cyberpunk",
  "bandaicompare-22": "bandai",
  "wargamecomp-22": "wgc",
  "figurecompare-22": "figure",
  "kaeyoung-22": "ky",
  "kypinterest-22": "ky",
  "scentcompare-22": "sc",
  "camcompare-22": "cc",
  // Shared by several sites (2026-11-03): riftcompare-20 (US), compareempire-22
  // (AU, the engine default), compareempi03-21 (UK), compareempire-20 (CA),
  // compareempire-21 (DE).
};

/** A tracking ID as a dashboard tag: `<site>-<store>-<id>`, so tagGroup finds the site. */
export function amazonTag(trackingId: string, store: string): string {
  const id = trackingId.trim().toLowerCase();
  return `${AMAZON_TRACKING_SITES[id] ?? AMAZON_SHARED}-${store}-${id || "none"}`;
}

/** The tracking ID back out of a dashboard tag. */
export const trackingIdOf = (tag: string) => tag.split("-").slice(2).join("-");

// ── The report file ──────────────────────────────────────────────────────────

/** The first file in a ZIP (Amazon zips each report). Null when it isn't a ZIP. */
export function unzipFirst(buf: Buffer): Buffer | null {
  if (buf.length < 30 || buf.readUInt32LE(0) !== 0x04034b50) return null;
  // Sizes come from the central directory: a local header written while
  // streaming (flag bit 3) leaves them zero.
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("That ZIP file is incomplete.");
  let p = buf.readUInt32LE(eocd + 16);
  const entries = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < entries && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const method = buf.readUInt16LE(p + 10);
    const compressed = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + compressed);
    if (method === 0) return Buffer.from(data);
    if (method === 8) return inflateRawSync(data);
    throw new Error("That ZIP uses a compression this page can't read; upload the CSV inside it instead.");
  }
  throw new Error("That ZIP file is empty.");
}

/** Split CSV or tab-separated text into rows (quotes, doubled quotes, CRLF). */
export function splitRows(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.indexOf("\n") >>> 0);
  const sample = src.slice(0, 4000);
  const tabs = (sample.match(/\t/g) ?? []).length;
  const commas = (sample.match(/,/g) ?? []).length;
  const sep = tabs > commas / 2 || (firstLine.includes("\t") && !firstLine.includes(",")) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A report date as YYYY-MM-DD: "2026-10-14 05:23:14", "2026-10-14T…",
 * "October 14, 2026", "14 Oct 2026", "10/14/2026" (US account) or "14/10/2026"
 * (the others; `dayFirst`). Null when unreadable.
 */
export function amazonReportDay(v: string, dayFirst = false): string | null {
  const s = v.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (m) return valid(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = /^(\d{1,2})\.?\s+([A-Za-z]{3,})\.?\s+(\d{4})/.exec(s);
  if (m) return valid(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    // An unambiguous date wins over the store's habit.
    if (a > 12) return valid(+m[3], b, a);
    if (b > 12) return valid(+m[3], a, b);
    return dayFirst ? valid(+m[3], b, a) : valid(+m[3], a, b);
  }
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  if (!(y >= 2000 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  const day = `${y}-${pad(mo)}-${pad(d)}`;
  return new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day ? day : null;
}

/** "12.34", "$12.34", "-1.20", "1,234.56", and amazon.de's "12,34". */
export function amazonCents(v: string): number {
  let s = v.trim().replace(/[^\d.,\-]/g, "");
  if (/,\d{1,2}$/.test(s) && !/\.\d/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export interface AmazonUpload {
  /** One row per day and tracking ID, in the store's currency. */
  rows: { day: string; trackingId: string; cents: number; items: number }[];
  /** The days the report covers (its title line, else its first and last row). */
  from: string;
  to: string;
  items: number;
  columns: string[];
}

const norm = (h: string) => h.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");

/**
 * Read an Associates Central earnings report. Throws, with what it found, when
 * the file is not one: never a silent zero for a report it could not read.
 */
export function parseAmazonEarnings(text: string, dayFirst = false): AmazonUpload {
  const all = splitRows(text);
  const hi = all.findIndex((r) => r.some((c) => norm(c) === "trackingid"));
  if (hi < 0) throw new Error("No “Tracking ID” column found. Download the Earnings report (Reports → Download reports → Earnings), not a summary.");
  const head = all[hi].map(norm);
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const tId = col("trackingid");
  const dCol = col("dateshipped", "shippeddate", "date", "datesold", "shipdate");
  const fCol = col("adfees", "adfee", "fees", "earnings", "commissionincome", "advertisingfees", "commission");
  const nCol = col("itemsshipped", "items", "quantity", "qty");
  const rCol = col("returns", "itemsreturned");
  if (dCol < 0 || fCol < 0) throw new Error(`This report has no ship date or ad fee column (columns: ${all[hi].join(", ").slice(0, 200)}). Download the Earnings report.`);

  // Which way round 10/11/2026 is: the file's own unambiguous dates decide
  // (a 14/10 or a 10/14 anywhere), the store's habit only when none is.
  for (const r of all.slice(hi + 1)) {
    const n = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}/.exec((r[dCol] ?? "").trim());
    if (n && +n[1] > 12) {
      dayFirst = true;
      break;
    }
    if (n && +n[2] > 12) {
      dayFirst = false;
      break;
    }
  }
  // "Fee-Earnings reports from 10-01-2026 to 10-31-2026" (or a dated title).
  let title: [string, string] | null = null;
  for (const r of all.slice(0, hi)) {
    const t = /from\s+(.+?)\s+to\s+(.+?)\s*$/i.exec(r.join(" "));
    if (t) title = [t[1], t[2]];
  }
  const m = new Map<string, { day: string; trackingId: string; cents: number; items: number }>();
  let items = 0;
  for (const r of all.slice(hi + 1)) {
    const day = amazonReportDay(r[dCol] ?? "", dayFirst);
    if (!day) continue; // a totals row or a blank line
    const trackingId = (r[tId] ?? "").trim().toLowerCase();
    const cents = amazonCents(r[fCol] ?? "");
    const n = (nCol >= 0 ? Number(r[nCol]) || 0 : 1) - (rCol >= 0 ? Number(r[rCol]) || 0 : 0);
    const k = `${day}|${trackingId}`;
    const row = m.get(k) ?? { day, trackingId, cents: 0, items: 0 };
    row.cents += cents;
    row.items += n;
    items += n;
    m.set(k, row);
  }
  const rows = [...m.values()].sort((a, b) => a.day.localeCompare(b.day) || a.trackingId.localeCompare(b.trackingId));
  // The title's range, read both ways round when it is ambiguous: the reading
  // that holds every row, and the shorter one if both do. An upload REPLACES
  // its range, so a range read wrong would delete months; with no reading that
  // fits, the rows' own first and last day stand in.
  const lo = rows[0]?.day ?? "";
  const hiDay = rows[rows.length - 1]?.day ?? "";
  const spans = title
    ? [dayFirst, !dayFirst]
        .map((df) => [amazonReportDay(title![0], df), amazonReportDay(title![1], df)] as const)
        .filter((x): x is readonly [string, string] => !!x[0] && !!x[1] && x[0] <= x[1] && (!rows.length || (x[0] <= lo && x[1] >= hiDay)))
        .sort((a, b) => Date.parse(a[1]) - Date.parse(a[0]) - (Date.parse(b[1]) - Date.parse(b[0])))
    : [];
  const [from, to] = spans[0] ?? [lo, hiDay];
  if (!from || !to) throw new Error("The report has no dated rows and no date range in its title.");
  if (Date.parse(to) - Date.parse(from) > 400 * 86_400_000) throw new Error("That report spans more than a year; download 30 or 90 days at a time.");
  return { rows: rows.filter((r) => r.day >= from && r.day <= to), from, to, items, columns: all[hi] };
}

// ── Stored rows back into the dashboard's shapes ────────────────────────────

/** A stored upload row (ManualEarning, source "amazon"). */
export interface AmazonStoredRow {
  day: string;
  currency: string;
  amountCents: number;
  tag: string | null;
  units: number | null;
}

export function amazonTagDays(rows: readonly AmazonStoredRow[]): TagDay[] {
  return rows
    .filter((r) => r.tag)
    .map((r) => ({ day: r.day, tag: r.tag!, currency: r.currency, cents: r.amountCents, pendingCents: 0, sales: Math.max(0, r.units ?? 0) }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.tag.localeCompare(b.tag));
}

export function amazonDays(rows: readonly AmazonStoredRow[]): DayAmount[] {
  return rows.map((r) => ({ day: r.day, currency: r.currency, cents: r.amountCents }));
}

// ── Figures typed in from the screen (2026-11-06) ───────────────────────────
// Owner: "I don't want to download and upload anything. I want the Claude Chrome
// extension prompt to just look at all the earnings and figure it out for me."
// So Claude in Chrome reads each store's Reports page on screen and types what it
// saw into the dashboard's "Amazon figures" box in this small format, one block
// per store:
//
//   store: au
//   range: 2026-10-21 to 2026-11-06
//   day 2026-10-21 3.40 2            ← date, earnings (fees) that day, items shipped
//   day 2026-10-22 0 0
//   id riftcompare-22 20.10 7        ← tracking ID, its earnings and items over the range
//   id compareempire-22 1.05 1
//
// Amazon's Reports page shows earnings per day (Daily trends) and per tracking
// ID over the range (Tracking ID summary), never per day AND ID at once. The
// dashboard stores day × tracking ID, so `allocateAmazonEntry` spreads each ID's
// range total over the days in proportion to the days' totals: every day's total
// and every ID's total land exactly (largest-remainder rounding), only the cross
// is an estimate, which is what a 7- or 30-day view needs. Whatever the day
// totals hold beyond the IDs goes on the shared row. A block with no day lines
// spreads evenly; a block with no id lines keeps the days on the shared row.
// An entry REPLACES the store's range, like an upload.

export interface AmazonEntryStore {
  key: AmazonStoreKey;
  from: string;
  to: string;
  days: { day: string; cents: number; items: number; clicks?: number; ordered?: number }[];
  ids: { trackingId: string; cents: number; items: number; clicks?: number; ordered?: number }[];
  /** What sold over the range, one line per product (the Reports page grouped by product): never counted in a total. */
  products?: AmazonProductLine[];
}

export interface AmazonProductLine {
  name: string;
  asin?: string;
  cents: number;
  items: number;
}

/** The stored products of one store's latest entry (lib/earnings/stored.ts key), read by lib/earnings/top-items.ts. */
export const amazonProductsKey = (store: string) => `amazon-products-${store}`;
export interface AmazonStoredProducts {
  store: string;
  currency: string;
  from: string;
  to: string;
  products: AmazonProductLine[];
}

const MAX_RANGE_DAYS = 400;
const whole = (v: string) => Math.max(0, Math.round(Number(v.replace(/,/g, "")) || 0));

/** The typed block(s). Throws, naming the line, on anything it can't read. */
export function parseAmazonEntry(text: string): AmazonEntryStore[] {
  const out: AmazonEntryStore[] = [];
  let cur: (Omit<AmazonEntryStore, "from" | "to"> & { from?: string; to?: string }) | null = null;
  const finish = () => {
    if (!cur) return;
    if (!cur.from || !cur.to) throw new Error(`Store ${cur.key}: add a "range: YYYY-MM-DD to YYYY-MM-DD" line.`);
    if (Date.parse(cur.to) - Date.parse(cur.from) > MAX_RANGE_DAYS * 86_400_000) throw new Error(`Store ${cur.key}: that range is over a year; enter 90 days at a time.`);
    for (const d of cur.days) if (d.day < cur.from || d.day > cur.to) throw new Error(`Store ${cur.key}: day ${d.day} is outside its range ${cur.from} to ${cur.to}.`);
    out.push({ key: cur.key, from: cur.from, to: cur.to, days: cur.days, ids: cur.ids, ...(cur.products?.length ? { products: cur.products } : {}) });
    cur = null;
  };
  const lines = text.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim().replace(/^[-*•]\s*/, "");
    if (!line || line.startsWith("#")) continue;
    const at = `line ${i + 1} ("${line.slice(0, 60)}")`;
    let m = /^store\s*[:=]?\s*([a-z.]+)$/i.exec(line);
    if (m) {
      finish();
      const k = m[1].toLowerCase().replace(/^amazon\./, "");
      const store = amazonStore(k) ?? AMAZON_STORES.find((s) => s.label.toLowerCase() === m![1].toLowerCase()) ?? AMAZON_STORES.find((s) => s.label.toLowerCase().endsWith(`.${k}`));
      if (!store) throw new Error(`${at}: unknown store; use ${AMAZON_STORES.map((s) => s.key).join(", ")}.`);
      cur = { key: store.key, days: [], ids: [] };
      continue;
    }
    if (!cur) throw new Error(`${at}: start with a "store: au" line.`);
    m = /^range\s*[:=]?\s*(\S+)\s+(?:to|-|–|—)\s+(\S+)$/i.exec(line);
    if (m) {
      const from = amazonReportDay(m[1], cur.key !== "us");
      const to = amazonReportDay(m[2], cur.key !== "us");
      if (!from || !to || from > to) throw new Error(`${at}: the range must be two dates, first to last.`);
      cur.from = from;
      cur.to = to;
      continue;
    }
    // 2026-12-02: optional 4th and 5th numbers, the Reports page's Clicks and Ordered Items (lib/earnings/network-clicks.ts).
    m = /^day\s*[:=]?\s*(\S+)\s+(\S+)(?:\s+(\S+))?(?:\s+(\S+)\s+(\S+))?$/i.exec(line);
    if (m) {
      const day = amazonReportDay(m[1], cur.key !== "us");
      if (!day) throw new Error(`${at}: can't read that date; write it as YYYY-MM-DD.`);
      cur.days = cur.days.filter((d) => d.day !== day);
      cur.days.push({ day, cents: amazonCents(m[2]), items: Math.round(Number((m[3] ?? "0").replace(/,/g, "")) || 0), ...(m[4] != null ? { clicks: whole(m[4]), ordered: whole(m[5]) } : {}) });
      continue;
    }
    m = /^id\s*[:=]?\s*(\S+)\s+(\S+)(?:\s+(\S+))?(?:\s+(\S+)\s+(\S+))?$/i.exec(line);
    if (m) {
      const trackingId = m[1].toLowerCase();
      cur.ids = cur.ids.filter((d) => d.trackingId !== trackingId);
      cur.ids.push({ trackingId, cents: amazonCents(m[2]), items: Math.round(Number((m[3] ?? "0").replace(/,/g, "")) || 0), ...(m[4] != null ? { clicks: whole(m[4]), ordered: whole(m[5]) } : {}) });
      continue;
    }
    // "item <earnings> <items> [asin:<ASIN>] <product name…>": what sold over the range (2026-11-25).
    m = /^item\s*[:=]?\s*(\S+)\s+(\S+)\s+(?:asin:([A-Z0-9]{10})\s+)?(.+)$/i.exec(line);
    if (m) {
      const name = m[4].trim().slice(0, 160);
      cur.products = [...(cur.products ?? []).filter((p) => p.name !== name), { name, ...(m[3] ? { asin: m[3].toUpperCase() } : {}), cents: amazonCents(m[1]), items: Math.round(Number(m[2].replace(/,/g, "")) || 0) }];
      continue;
    }
    throw new Error(`${at}: expected "range:", "day <date> <earnings> <items> [<clicks> <ordered>]", "id <tracking id> <earnings> <items> [<clicks> <ordered>]" or "item <earnings> <items> <product name>".`);
  }
  finish();
  if (!out.length) throw new Error('Nothing to save: start with a "store: au" line.');
  return out;
}

/** The ids' totals spread over the days in proportion to the days' totals; what the days hold beyond the ids goes on the shared row. */
export function allocateAmazonEntry(e: AmazonEntryStore): { day: string; trackingId: string; cents: number; items: number }[] {
  const days: string[] = [];
  for (let t = Date.parse(`${e.from}T00:00:00Z`); t <= Date.parse(`${e.to}T00:00:00Z`); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
  const dayCents = new Map(e.days.map((d) => [d.day, d.cents]));
  const dayItems = new Map(e.days.map((d) => [d.day, d.items]));
  const rows = new Map<string, { day: string; trackingId: string; cents: number; items: number }>();
  const add = (day: string, trackingId: string, cents: number, items: number) => {
    if (!cents && !items) return;
    const k = `${day}|${trackingId}`;
    const r = rows.get(k) ?? { day, trackingId, cents: 0, items: 0 };
    r.cents += cents;
    r.items += items;
    rows.set(k, r);
  };
  // Weights: the days' totals when they are given and positive, else even.
  const weightsFor = (of: Map<string, number>) => {
    const w = days.map((d) => Math.max(0, of.get(d) ?? 0));
    const sum = w.reduce((a, b) => a + b, 0);
    return sum > 0 ? w.map((x) => x / sum) : days.map(() => 1 / days.length);
  };
  const wCents = weightsFor(dayCents);
  const wItems = weightsFor(dayItems);
  const spread = (total: number, w: number[]) => {
    // Largest remainder: the parts sum to the total exactly.
    const raw = w.map((x) => total * x);
    const parts = raw.map((x) => (total >= 0 ? Math.floor(x) : Math.ceil(x)));
    let left = total - parts.reduce((a, b) => a + b, 0);
    const order = raw.map((x, i) => ({ i, f: Math.abs(x - parts[i]) })).sort((a, b) => b.f - a.f);
    for (const { i } of order) {
      if (!left) break;
      const step = left > 0 ? 1 : -1;
      parts[i] += step;
      left -= step;
    }
    return parts;
  };
  const idCents = days.map(() => 0);
  const idItems = days.map(() => 0);
  for (const id of e.ids) {
    const c = spread(id.cents, wCents);
    const n = spread(id.items, wItems);
    days.forEach((d, i) => {
      add(d, id.trackingId, c[i], n[i]);
      idCents[i] += c[i];
      idItems[i] += n[i];
    });
  }
  // The days' own totals beyond the ids: on the shared row, under "all".
  days.forEach((d, i) => {
    if (!dayCents.has(d)) return;
    add(d, "all", (dayCents.get(d) ?? 0) - idCents[i], (dayItems.get(d) ?? 0) - idItems[i]);
  });
  return [...rows.values()].sort((a, b) => a.day.localeCompare(b.day) || a.trackingId.localeCompare(b.trackingId));
}

// ── The Chrome prompt, handed out by the dashboard ──────────────────────────
// Owner (2026-11-03): on demand, not weekly, and the dashboard hands out the
// prompt every time. Each store's range starts the day after its last covered
// day (or 90 days back for a first run), so a run backfills exactly what is
// missing; re-entering overlap is harmless (it replaces). Owner (2026-11-06):
// no downloads and no uploads; Claude reads the figures on screen and types
// them into the dashboard.

export const AMAZON_PORTALS: Record<AmazonStoreKey, string> = {
  au: "https://affiliate-program.amazon.com.au",
  us: "https://affiliate-program.amazon.com",
  uk: "https://affiliate-program.amazon.co.uk",
  ca: "https://associates.amazon.ca",
  de: "https://partnernet.amazon.de",
};
const FIRST_UPLOAD_DAYS = 90;

export interface AmazonCoverage {
  key: AmazonStoreKey;
  label: string;
  /** The last day an entry covers, or null before the first one. */
  to: string | null;
}

/** How far each store still read reaches, from its newest and oldest saved day. */
export function amazonCoverageOf(rows: readonly { currency: string; _min: { day: string | null }; _max: { day: string | null } }[]) {
  return AMAZON_READ_STORES.map((st) => {
    const r = rows.find((x) => x.currency === st.currency);
    return { key: st.key as AmazonStoreKey, label: st.label as string, from: r?._min.day ?? null, to: r?._max.day ?? null };
  });
}

/** The day each store's next report should start. */
export function amazonNextFrom(cov: Pick<AmazonCoverage, "to">, today: string): string {
  if (!cov.to) {
    const t = Date.parse(`${today}T00:00:00Z`) - FIRST_UPLOAD_DAYS * 86_400_000;
    return new Date(t).toISOString().slice(0, 10);
  }
  const t = Date.parse(`${cov.to}T00:00:00Z`) + 86_400_000;
  const next = new Date(t).toISOString().slice(0, 10);
  return next > today ? today : next;
}

export function amazonChromePrompt(coverage: readonly AmazonCoverage[], today: string): string {
  const lines = coverage.map((c, i) => {
    const from = amazonNextFrom(c, today);
    const gap = c.to ? `dashboard covered through ${c.to}` : "nothing on the dashboard yet";
    return `${i + 1}. ${c.label} (store code "${c.key}"): ${AMAZON_PORTALS[c.key]} — read ${from} to ${today} (${gap})`;
  });
  return `Put my Amazon Associates earnings onto my earnings dashboard at https://riftcompare.com/admin/earnings. Amazon has no API for my account, so read the figures on each store's Reports page in Associates Central and type them into the dashboard. No downloading and no uploading of files. The date ranges below start where the dashboard's figures end, so this run fills in exactly what is missing.

RULES
- NEVER STOP PARTWAY. If a step needs me (a sign-in, a code, a captcha, anything you are unsure about) or fails twice, leave that tab open on the exact screen where I need to act, note it, and carry on with every other store. Tell me only at the end.
- SAFE TO RERUN. Entering the same days again replaces them on the dashboard, so nothing double counts. Skip a store I have no Associates account for and say so.
- Never change any setting in Associates Central, never apply for anything, never touch payment or tax pages, never download anything. Only read the reports.
- Copy numbers exactly as shown: earnings are the fees/commission column (called "Total earnings", "Ad fees", "Fees" or "Commission income"), never revenue or clicks. Items are "Items shipped". A day with no row is 0.
- Use a new tab for each store.

STORES AND DATE RANGES (generated ${today})
${lines.join("\n")}

For each store:
a. Open the site. If it asks me to sign in, leave the tab open and move to the next store.
b. Open Reports. Set the date range to the one given above for that store (custom range; if the picker won't go that far back, use the longest range it allows ending today, and use that range on the "range:" line below).
c. Open the "Daily trends" view (a tab or left-hand menu item on the Reports page; amazon.de calls it "Tägliche Trends"). Write down, for every day in the range, the day's earnings and items shipped. If there is no Daily trends view, use the "Earnings" view instead and add up its rows by ship date.
d. Open the "Tracking ID summary" view (amazon.de: "Tracking-ID-Übersicht"). Write down each tracking ID's earnings and items shipped for the whole range. If there is no such view, skip this step for that store.
e. Keep the tab open and move to the next store.

Then enter them:
f. Open https://riftcompare.com/admin/earnings (I am signed in as admin; if not, leave the tab open for me).
g. Scroll to "Amazon Associates" and find the box labelled "Amazon figures". Type one block per store, in exactly this format, dates as YYYY-MM-DD, amounts in the store's own currency without symbols, one line each:

store: au
range: 2026-10-21 to 2026-11-06
day 2026-10-21 3.40 2
day 2026-10-22 0 0
id riftcompare-22 20.10 7
id compareempire-22 1.05 1

   ("day" lines: date, that day's earnings, items shipped. "id" lines: tracking ID, its earnings and items for the whole range. Leave out the id lines if you could not read a Tracking ID summary. You can put every store in the one box, one after the other.)
h. Click "Save figures" and copy the green line the dashboard shows (or the red error; fix the line it names and save again).

AT THE END tell me:
1. For each store: the range you read, its total earnings, and what the dashboard said after saving (or why it was skipped).
2. A numbered list of tabs left open and exactly what each needs from me.
`;
}
