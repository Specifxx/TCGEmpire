import { addDays, dayIn, mapLimit, pick, reportDay, reportRecords, reportShape, tagGroup, toDisplay, windows, type SourceResult } from "./core";
import { basic, getJson, scrubSecrets } from "./sources";
import { readStored, writeStored } from "./stored";
import { AMAZON_STORES, type AmazonEntryStore } from "./amazon";
import { formatMoney } from "../format";

// CLICKS AS THE AFFILIATE NETWORKS COUNT THEM (2026-12-02, owner: "the number of
// clicks in our eBay Partner Network and … TCGplayer … Impact or Amazon … that
// should factor into the revenue growth and the conversion growth").
// DECISIONS.md, "Network-reported clicks".
//
// Our own buy-click counters (Vercel `buy_click`, Rift's /api/click) say how often a
// visitor pressed a button here. The NETWORK's click count says how many of those
// reached the network with a tag on them: the gap is where earnings leak (an
// untagged bot rule, a broken link, a blocked redirect). With the network's
// clicks and orders beside its earnings the dashboard reads
//   • reconciliation: network clicks / our tracked clicks (should sit near 1),
//   • earnings per network click (EPC),
//   • conversion: orders / network clicks,
// and their week-on-week growth, next to revenue growth.
//
// WHERE THE NUMBERS COME FROM
//   • eBay Partner Network: its partner Reports API (the same one the earnings
//     read uses): Performance by Day (clicks and transactions per day) and
//     Performance by Custom ID (the same per tag, one request a day).
//   • TCGplayer via Impact: the Reports API, `partner_performance_by_day` and
//     `partner_performance_by_subid`.
//   • Amazon Associates: no API at our size, so the daily Claude-in-Chrome read of
//     the Reports page types the Clicks and Ordered Items columns in with the
//     earnings (lib/earnings/amazon.ts `clicks` lines).
// The first read goes back 35 days, later reads re-read the last 7 (a network
// corrects a day for a while) and keep the older days. Counts only: no visitor, no
// amount. Stored (lib/earnings/stored.ts), refreshed by the earnings-refresh cron.
//
// Column names are matched without case or spaces and are guessed for the first
// run (the Reports API's click columns were not readable from the build
// environment). When a report answers rows but no click column can be read, the
// status says so and names the columns it got, like the earnings read does.

export type ClickNetwork = "ebay" | "tcgplayer" | "amazon";
export const CLICK_NETWORKS: readonly ClickNetwork[] = ["ebay", "tcgplayer", "amazon"];
export const NETWORK_LABEL: Record<ClickNetwork, string> = { ebay: "eBay", tcgplayer: "TCGplayer", amazon: "Amazon" };

export interface ClickDay {
  day: string;
  network: ClickNetwork;
  clicks: number;
  /** Orders/transactions the network counted that day (Amazon: ordered items). */
  orders: number;
}
export interface ClickTagDay extends ClickDay {
  /** The tracking tag the clicks carried (eBay customid, Impact sharedid/subid). */
  tag: string;
}
export interface NetworkRead {
  network: ClickNetwork;
  status: "ok" | "not-configured" | "error";
  detail?: string;
}
export interface ReportedClicks {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  days: ClickDay[];
  tags: ClickTagDay[];
  reads: NetworkRead[];
}

export const NETWORK_CLICKS_KEY = "network-clicks";
/** Where a typed-in Amazon read is kept (one row per store). */
export const amazonNetClicksKey = (store: string) => `amazon-net-clicks-${store}`;
export interface AmazonStoredClicks {
  store: string;
  from: string;
  to: string;
  days: { day: string; clicks: number; ordered: number }[];
  /** Range totals per tracking id (Amazon's report has no day split by id). */
  ids: { trackingId: string; clicks: number; ordered: number }[];
}
export const AMAZON_NET_CLICK_KEYS = AMAZON_STORES.map((s) => amazonNetClicksKey(s.key));

const FIRST_DAYS = 35;
const REREAD_DAYS = 7;

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
};

const DATE_COLS = ["Date", "date_display", "EventDate", "Day", "ReportDate", "TransactionDate"];
const CLICK_COLS = ["Clicks", "Click", "ClickCount", "TotalClicks", "RawClicks"];
const ORDER_COLS = ["Transactions", "Orders", "Actions", "Conversions", "Sales", "TransactionCount", "ActionCount"];
const TAG_COLS = ["CustomId", "CustomID", "Custom", "SharedId", "SubId1", "SubId", "Tag"];

// ── Pure parsing ────────────────────────────────────────────────────────────

/** Per-day totals of a "performance by day" report (rows per checkout site or campaign are summed). */
export function clickDaysFromReport(records: readonly Record<string, unknown>[], network: ClickNetwork, fallbackDay?: string): ClickDay[] {
  const m = new Map<string, ClickDay>();
  for (const r of records) {
    const day = reportDay(pick(r, ...DATE_COLS)) ?? fallbackDay;
    if (!day) continue;
    const clicks = num(pick(r, ...CLICK_COLS));
    const orders = num(pick(r, ...ORDER_COLS));
    const d = m.get(day) ?? { day, network, clicks: 0, orders: 0 };
    d.clicks += clicks;
    d.orders += orders;
    m.set(day, d);
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** Per-day, per-tag counts of a "by custom id / sub id" report; a row with no date column belongs to `fallbackDay`. */
export function clickTagDaysFromReport(records: readonly Record<string, unknown>[], network: ClickNetwork, fallbackDay?: string): ClickTagDay[] {
  const m = new Map<string, ClickTagDay>();
  for (const r of records) {
    const day = reportDay(pick(r, ...DATE_COLS)) ?? fallbackDay;
    if (!day) continue;
    const shared = String(pick(r, "SharedId") ?? "").trim();
    const tag = (shared || String(pick(r, ...TAG_COLS) ?? "")).trim().toLowerCase();
    const clicks = num(pick(r, ...CLICK_COLS));
    const orders = num(pick(r, ...ORDER_COLS));
    if (!clicks && !orders) continue;
    const k = `${day}|${tag}`;
    const d = m.get(k) ?? { day, network, tag, clicks: 0, orders: 0 };
    d.clicks += clicks;
    d.orders += orders;
    m.set(k, d);
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day) || a.tag.localeCompare(b.tag));
}

/** Keep the old rows before `from`, replace everything from `from` on with the fresh read of that network. Pure. */
export function mergeFrom<T extends { day: string; network: ClickNetwork }>(old: readonly T[], fresh: readonly T[], network: ClickNetwork, from: string): T[] {
  return [...old.filter((r) => r.network !== network || r.day < from), ...fresh.filter((r) => r.day >= from)];
}

/** A typed Amazon entry merged into the store's kept clicks: days outside the entry's range stay, ids are the newest read's. Pure. */
export function mergeAmazonClicks(prior: AmazonStoredClicks | null, e: Pick<AmazonEntryStore, "key" | "from" | "to" | "days" | "ids">): AmazonStoredClicks {
  const fresh = e.days.filter((d) => d.clicks != null).map((d) => ({ day: d.day, clicks: d.clicks ?? 0, ordered: d.ordered ?? 0 }));
  const kept = (prior?.days ?? []).filter((d) => d.day < e.from || d.day > e.to);
  const days = [...kept, ...fresh].sort((a, b) => a.day.localeCompare(b.day)).slice(-400);
  const ids = e.ids.filter((i) => i.clicks != null).map((i) => ({ trackingId: i.trackingId, clicks: i.clicks ?? 0, ordered: i.ordered ?? 0 }));
  return { store: e.key, from: days[0]?.day ?? e.from, to: days[days.length - 1]?.day ?? e.to, days, ids: ids.length ? ids : prior?.ids ?? [] };
}

/** An Amazon store's typed read as network click rows. */
export function amazonClickRows(stored: readonly AmazonStoredClicks[]): ClickDay[] {
  const m = new Map<string, ClickDay>();
  for (const s of stored) {
    for (const d of s.days) {
      const k = d.day;
      const r = m.get(k) ?? { day: d.day, network: "amazon" as const, clicks: 0, orders: 0 };
      r.clicks += d.clicks;
      r.orders += d.ordered;
      m.set(k, r);
    }
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

// ── Fetching ────────────────────────────────────────────────────────────────

const EPN_CLICK_DAILY = /^[a-z0-9_]+$/.test(process.env.EPN_DAILY_REPORT ?? "") ? process.env.EPN_DAILY_REPORT! : "ebay_partner_perf_by_day_v2";
const EPN_CLICK_CUSTOMID = /^[a-z0-9_]+$/.test(process.env.EPN_CUSTOMID_REPORT ?? "") ? process.env.EPN_CUSTOMID_REPORT! : "ebay_partner_perf_by_customid_v2";
const IMPACT_CLICK_DAILY = /^[a-z0-9_]+$/.test(process.env.IMPACT_DAILY_REPORT ?? "") ? process.env.IMPACT_DAILY_REPORT! : "partner_performance_by_day";
const IMPACT_CLICK_SUBID = /^[a-z0-9_]+$/.test(process.env.IMPACT_SUBID_REPORT ?? "") ? process.env.IMPACT_SUBID_REPORT! : "partner_performance_by_subid";

async function pages(host: string, path: string, headers: Record<string, string>): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  let url: string | null = `${host}${path}`;
  for (let page = 0; url && page < 20; page++) {
    const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
    out.push(...reportRecords(json));
    const next: string | undefined = json?.["@nextpageuri"];
    url = next ? `${host}${next}` : null;
  }
  return out;
}

const eachDay = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

interface ReadResult {
  days: ClickDay[];
  tags: ClickTagDay[];
  from: string;
  note: string;
}

/** Throws when a report answered rows but none carried a click column (names the columns it got). */
function mustRead(label: string, records: readonly Record<string, unknown>[], got: number): void {
  if (records.length && !got) {
    // The first row's date and clicks cells (a date and a count, never a secret) say which of the two failed to parse.
    const r0 = records[0];
    const cell = (v: unknown) => JSON.stringify(v ?? null).slice(0, 40);
    throw new Error(`${label} answered ${records.length} rows but no click column could be read. Columns: ${Object.keys(r0).slice(0, 20).join(", ")}. First row: date ${cell(pick(r0, ...DATE_COLS))}, clicks ${cell(pick(r0, ...CLICK_COLS))}`);
  }
}

async function readEpn(sid: string, token: string, since: string, today: string): Promise<ReadResult> {
  const headers = { Authorization: basic(sid, token), Accept: "application/json" };
  const host = "https://api.partner.ebay.com";
  const root = `/Mediapartners/${encodeURIComponent(sid)}/Reports`;
  const from = since;
  const dailyRecords = (
    await mapLimit(windows(from, today, 31), 2, ([a, b]) => pages(host, `${root}/${EPN_CLICK_DAILY}.json?CAMPAIGN_ID=0&CHECKOUT_SITE=0&START_DATE=${a}&END_DATE=${b}`, headers))
  ).flat();
  const days = clickDaysFromReport(dailyRecords, "ebay");
  // A zero daily total is not fatal here: the per-tag report below may still carry clicks.
  let dailyProblem: unknown = null;
  try {
    mustRead("eBay Performance by Day", dailyRecords, days.reduce((n, d) => n + d.clicks, 0));
  } catch (e) {
    dailyProblem = e;
  }
  // Per tag: one request a day (the report has no day split of its own); a failure here never loses the totals.
  let tags: ClickTagDay[] = [];
  let tagNote = "";
  try {
    const perDay = await mapLimit(eachDay(from, today), 4, async (d) => {
      const rec = await pages(host, `${root}/${EPN_CLICK_CUSTOMID}.json?CAMPAIGN_ID=0&CHECKOUT_SITE=0&START_DATE=${d}&END_DATE=${d}`, headers);
      return { rec, rows: clickTagDaysFromReport(rec, "ebay", d) };
    });
    tags = perDay.flatMap((x) => x.rows);
    const all = perDay.flatMap((x) => x.rec);
    if (dailyProblem) mustRead("eBay Performance by Custom ID", all, tags.reduce((n, d) => n + d.clicks, 0));
  } catch (e) {
    if (dailyProblem) throw dailyProblem;
    tagNote = ` Per-tag clicks unavailable (${e instanceof Error ? scrubSecrets(e.message).slice(0, 120) : "failed"}).`;
  }
  return { days, tags, from, note: `eBay ${dailyRecords.length} daily rows from ${from}.${tagNote}` };
}

async function readImpact(sid: string, token: string, since: string, today: string): Promise<ReadResult> {
  const headers = { Authorization: basic(sid, token), Accept: "application/json" };
  const host = "https://api.impact.com";
  const root = `/Mediapartners/${encodeURIComponent(sid)}/Reports`;
  const q = (report: string, a: string, b: string) => `${root}/${report}.json?timeRange=CUSTOM&START_DATE=${a}&END_DATE=${b}&PageSize=1000`;
  const from = since;
  const dailyRecords = (await mapLimit(windows(from, today, 31), 2, ([a, b]) => pages(host, q(IMPACT_CLICK_DAILY, a, b), headers))).flat();
  const days = clickDaysFromReport(dailyRecords, "tcgplayer");
  mustRead("Impact Performance by Day", dailyRecords, days.reduce((n, d) => n + d.clicks, 0));
  let tags: ClickTagDay[] = [];
  let tagNote = "";
  try {
    const perDay = await mapLimit(eachDay(from, today), 4, async (d) => {
      const rec = await pages(host, q(IMPACT_CLICK_SUBID, d, d), headers);
      return { rec, rows: clickTagDaysFromReport(rec, "tcgplayer", d) };
    });
    tags = perDay.flatMap((x) => x.rows);
    mustRead("Impact Performance by Sub ID", perDay.flatMap((x) => x.rec), tags.reduce((n, d) => n + d.clicks, 0));
  } catch (e) {
    tagNote = ` Per-tag clicks unavailable (${e instanceof Error ? scrubSecrets(e.message).slice(0, 120) : "failed"}).`;
  }
  return { days, tags, from, note: `TCGplayer ${dailyRecords.length} daily rows from ${from}.${tagNote}` };
}

/**
 * Read both networks' reports, each guarded alone: one failing never hides the other. `prev` is the stored copy, whose
 * older days are kept (the first read goes back 35 days, later ones re-read the last 7).
 */
export async function refreshReportedClicks(prev: ReportedClicks | null, now = Date.now()): Promise<ReportedClicks> {
  const today = dayIn(now);
  const base = { fetchedAt: now };
  const had = (n: ClickNetwork) => !!prev?.days.some((d) => d.network === n);
  const sinceFor = (n: ClickNetwork) => addDays(today, -(had(n) ? REREAD_DAYS - 1 : FIRST_DAYS - 1));
  let days = (prev?.days ?? []).filter((d) => d.network !== "amazon");
  let tags = (prev?.tags ?? []).filter((d) => d.network !== "amazon");
  const reads: NetworkRead[] = [];
  const jobs: { network: ClickNetwork; run: () => Promise<ReadResult>; need: string }[] = [
    { network: "ebay", need: "EPN_ACCOUNT_SID and EPN_AUTH_TOKEN", run: () => readEpn(process.env.EPN_ACCOUNT_SID!, process.env.EPN_AUTH_TOKEN!, sinceFor("ebay"), today) },
    { network: "tcgplayer", need: "IMPACT_ACCOUNT_SID and IMPACT_AUTH_TOKEN", run: () => readImpact(process.env.IMPACT_ACCOUNT_SID!, process.env.IMPACT_AUTH_TOKEN!, sinceFor("tcgplayer"), today) },
  ];
  await Promise.all(
    jobs.map(async (j) => {
      const set = j.network === "ebay" ? process.env.EPN_ACCOUNT_SID && process.env.EPN_AUTH_TOKEN : process.env.IMPACT_ACCOUNT_SID && process.env.IMPACT_AUTH_TOKEN;
      if (!set) {
        reads.push({ network: j.network, status: "not-configured", detail: `Set ${j.need}.` });
        return;
      }
      try {
        const r = await j.run();
        days = mergeFrom(days, r.days, j.network, r.from);
        tags = mergeFrom(tags, r.tags, j.network, r.from);
        reads.push({ network: j.network, status: "ok", detail: r.note });
      } catch (e) {
        console.error(`[network-clicks] ${j.network} failed:`, e);
        reads.push({ network: j.network, status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 240) : "Request failed" });
      }
    }),
  );
  const ok = reads.filter((r) => r.status === "ok").length;
  const bad = reads.filter((r) => r.status === "error");
  const detail = reads.map((r) => `${NETWORK_LABEL[r.network]}: ${r.status === "ok" ? "read" : r.detail}`).join(" ");
  const status = bad.length ? "error" : ok ? "ok" : "not-configured";
  return { ...base, status, detail, days: days.sort((a, b) => a.day.localeCompare(b.day)), tags, reads };
}

/** Refresh and keep. A failed network keeps its last good rows; an all-unconfigured answer is not stored. */
export async function storeReportedClicks(): Promise<ReportedClicks> {
  const prev = (await readStored<ReportedClicks>([NETWORK_CLICKS_KEY])).get(NETWORK_CLICKS_KEY) ?? null;
  const fresh = await refreshReportedClicks(prev);
  if (fresh.status !== "not-configured") await writeStored(NETWORK_CLICKS_KEY, fresh);
  return fresh;
}

/** The stored API rows plus Amazon's typed reads, as one answer; null when nothing has been read yet. */
export async function loadReportedClicks(): Promise<ReportedClicks | null> {
  const stored = await readStored<ReportedClicks | AmazonStoredClicks>([NETWORK_CLICKS_KEY, ...AMAZON_NET_CLICK_KEYS]);
  const api = (stored.get(NETWORK_CLICKS_KEY) as ReportedClicks | undefined) ?? null;
  const amazon = AMAZON_NET_CLICK_KEYS.map((k) => stored.get(k) as AmazonStoredClicks | undefined).filter((x): x is AmazonStoredClicks => !!x);
  if (!api && !amazon.length) return null;
  const reads = [...(api?.reads ?? [])];
  if (amazon.length) reads.push({ network: "amazon", status: "ok", detail: `Typed in from the Reports page: ${amazon.map((a) => `${a.store} through ${a.to}`).join(", ")}.` });
  return {
    status: api?.status ?? "ok",
    detail: api?.detail,
    fetchedAt: api?.fetchedAt ?? Date.now(),
    days: [...(api?.days ?? []), ...amazonClickRows(amazon)],
    tags: api?.tags ?? [],
    reads,
  };
}

// ── Reconciliation, earnings per click, conversion ─────────────────────────

/** Our own tracked buy clicks per site and network, last 7 and 30 days (lib/earnings/amazon-clicks.ts). */
export interface TrackedSite {
  site: string;
  ebay30: number;
  tcgplayer30: number;
  amazon30: number;
  ebay7: number;
  tcgplayer7: number;
  amazon7: number;
}
/** Our tracked buy clicks as the reconciliation reads them, from the stored per-site counts (null when none yet). */
export function trackedSites(sites: readonly { site: string; d7: number; d30: number; ebay7?: number; ebay30?: number; tcgplayer7?: number; tcgplayer30?: number }[] | null | undefined): TrackedSite[] | null {
  if (!sites?.length) return null;
  // Old stored copies carry Amazon only: eBay and TCGplayer then read as unknown, never as zero.
  if (!sites.some((s) => s.ebay30 != null || s.tcgplayer30 != null)) return null;
  return sites.map((s) => ({ site: s.site, amazon7: s.d7, amazon30: s.d30, ebay7: s.ebay7 ?? 0, ebay30: s.ebay30 ?? 0, tcgplayer7: s.tcgplayer7 ?? 0, tcgplayer30: s.tcgplayer30 ?? 0 }));
}
export const trackedFor = (t: readonly TrackedSite[] | null, n: ClickNetwork, window: 7 | 30, site?: string): number | null => {
  if (!t) return null;
  let sum = 0;
  for (const s of t) if (!site || s.site === site) sum += s[`${n}${window}` as keyof TrackedSite] as number;
  return sum;
};

export interface Weeks {
  start: string;
  end: string;
}

export interface NetworkWeekLine {
  network: ClickNetwork;
  label: string;
  /** Per week, oldest first. */
  clicks: number[];
  orders: number[];
  /** Display-currency cents earned. */
  cents: number[];
  /** Clicks that carried one of our tags (the rest are untagged: bots, crawlers, links outside our sites). 0s when the network has no per-tag read. */
  tagged: number[];
}

/** Clicks, orders and earnings per whole week for each network that has clicks or earnings. Pure. */
export function networkWeekLines(clicks: ReportedClicks | null, sources: readonly Pick<SourceResult, "key" | "days" | "tags">[], weeks: readonly Weeks[], display = "AUD"): NetworkWeekLine[] {
  const wi = (day: string) => weeks.findIndex((w) => day >= w.start && day <= w.end);
  const out: NetworkWeekLine[] = [];
  for (const network of CLICK_NETWORKS) {
    const line: NetworkWeekLine = { network, label: NETWORK_LABEL[network], clicks: weeks.map(() => 0), orders: weeks.map(() => 0), cents: weeks.map(() => 0), tagged: weeks.map(() => 0) };
    for (const d of clicks?.days ?? []) {
      if (d.network !== network) continue;
      const i = wi(d.day);
      if (i < 0) continue;
      line.clicks[i] += d.clicks;
      line.orders[i] += d.orders;
    }
    for (const t of clicks?.tags ?? []) {
      if (t.network !== network || !t.tag) continue;
      const i = wi(t.day);
      if (i >= 0) line.tagged[i] += t.clicks;
    }
    const src = sources.find((s) => s.key === network);
    for (const d of src?.days ?? []) {
      const i = wi(d.day);
      if (i >= 0) line.cents[i] += toDisplay(d.cents, d.currency, display);
    }
    // No orders column from the network: count the sales its tagged earnings carry.
    if (!line.orders.some(Boolean) && src?.tags) {
      for (const t of src.tags) {
        const i = wi(t.day);
        if (i >= 0) line.orders[i] += t.sales;
      }
    }
    if (line.clicks.some(Boolean) || line.cents.some(Boolean)) out.push(line);
  }
  return out;
}

const pct = (cur: number, prev: number): string => (prev > 0 ? `${cur >= prev ? "+" : ""}${Math.round(((cur - prev) / prev) * 100)}%` : cur > 0 ? "new" : "");
const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export interface SiteClickRow {
  site: string;
  label: string;
  network: ClickNetwork;
  clicks30: number;
  orders30: number;
  tracked30: number | null;
}

/** Per site (tag prefix) and network over the last 30 days: network clicks, orders and our tracked clicks. Pure. */
export function siteClickRows(clicks: ReportedClicks | null, tracked: readonly TrackedSite[] | null, today: string): SiteClickRow[] {
  const from = addDays(today, -29);
  const m = new Map<string, SiteClickRow>();
  for (const t of clicks?.tags ?? []) {
    if (t.day < from || t.day > today) continue;
    const g = tagGroup(t.tag);
    const k = `${g.key}|${t.network}`;
    const r = m.get(k) ?? { site: g.key, label: g.label, network: t.network, clicks30: 0, orders30: 0, tracked30: trackedFor(tracked, t.network, 30, g.key) };
    r.clicks30 += t.clicks;
    r.orders30 += t.orders;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.clicks30 - a.clicks30);
}

/** The plain-text section for the growth report and the digests. Pure. */
export function networkClicksText(lines: readonly NetworkWeekLine[], tracked: readonly TrackedSite[] | null, siteRows: readonly SiteClickRow[], read: ReportedClicks | null, display = "AUD"): string {
  const title = "NETWORK-REPORTED CLICKS (the networks' own click counts: eBay Partner Network, TCGplayer on Impact, Amazon Associates)";
  if (!read) return `${title}\n  Not read yet. The earnings refresh reads eBay and Impact; Amazon arrives with the daily Chrome read.`;
  const money = (c: number) => formatMoney(c, display);
  const out: string[] = [title];
  const bad = read.reads.filter((r) => r.status !== "ok");
  for (const l of lines) {
    const n = l.clicks.length;
    const epc = l.clicks.map((c, i) => (c > 0 ? money(Math.round(l.cents[i] / c)) : "-"));
    const conv = l.clicks.map((c, i) => (c > 0 ? `${((l.orders[i] / c) * 100).toFixed(1)}%` : "-"));
    out.push(`  ${l.label}: clicks ${l.clicks.join(" | ")} ${pct(l.clicks[n - 1], l.clicks[n - 2])}`.trimEnd());
    out.push(`    orders ${l.orders.join(" | ")}; conversion (orders/clicks) ${conv.join(" | ")}; earnings per click ${epc.join(" | ")}`);
    // Untagged clicks (Impact counts every hit on a link, bots included) swamp the headline for TCGplayer: say the tagged-only view too.
    if (l.tagged.some(Boolean) && l.tagged[n - 1] < l.clicks[n - 1] * 0.8) {
      const tconv = l.tagged.map((c, i) => (c > 0 ? `${((l.orders[i] / c) * 100).toFixed(1)}%` : "-"));
      out.push(`    tagged clicks only (carry one of our tags) ${l.tagged.join(" | ")} ${pct(l.tagged[n - 1], l.tagged[n - 2])}; conversion on tagged clicks ${tconv.join(" | ")}; ${Math.round(100 - (l.tagged[n - 1] / Math.max(1, l.clicks[n - 1])) * 100)}% of last week's clicks were untagged`);
    }
    const t30 = trackedFor(tracked, l.network, 30);
    const net30 = l.clicks.slice(-4).reduce((a, b) => a + b, 0);
    if (t30 != null && t30 > 0) {
      // Network clicks over the last whole 4 weeks against our tracked 30 days: a floor on ours (consent), so a ratio above 1 is normal.
      out.push(`    reconciliation: network ${net30} clicks in 4 weeks vs ${t30} tracked buy clicks in 30 days (ratio ${(net30 / ((t30 * 28) / 30)).toFixed(2)}; near 1 is healthy, far under 1 means clicks lost before the network)`);
    }
  }
  const totalClicks = lines[0] ? lines[0].clicks.map((_, i) => lines.reduce((a, l) => a + l.clicks[i], 0)) : [];
  if (totalClicks.length) out.push(`  ALL NETWORKS: clicks ${totalClicks.join(" | ")} ${pct(totalClicks[totalClicks.length - 1], totalClicks[totalClicks.length - 2])}`.trimEnd());
  const sites = siteRows.filter((r) => r.clicks30 > 0).slice(0, 12);
  if (sites.length) {
    out.push("  BY SITE, 30 days (network clicks / tracked buy clicks / orders):");
    for (const r of sites) out.push(`    ${r.label} · ${NETWORK_LABEL[r.network]}: ${r.clicks30} / ${r.tracked30 ?? "?"} / ${r.orders30}${r.tracked30 ? ` (ratio ${ratio(r.clicks30, r.tracked30)!.toFixed(2)})` : ""}`);
  }
  for (const b of bad) out.push(`  ${NETWORK_LABEL[b.network]}: ${b.status === "error" ? "could not be read" : "not connected"} (${b.detail ?? ""})`.trimEnd());
  if (!read.reads.some((r) => r.network === "amazon")) out.push("  Amazon: no clicks typed in yet (the daily Chrome read adds them).");
  out.push("  Weeks as above (W1 oldest). Amazon orders are ordered items. Conversion and earnings per click use the network's own clicks.");
  return out.join("\n");
}

/** For the ops monitor (same shape as earningsHealth): the stored read's status, RED when over 12 hours old. */
export async function networkClicksHealth(now = Date.now()): Promise<{ key: string; status: "ok" | "not-configured" | "error"; detail?: string }[]> {
  const stored = (await readStored<ReportedClicks>([NETWORK_CLICKS_KEY])).get(NETWORK_CLICKS_KEY);
  if (!stored) return [{ key: "network-clicks", status: "not-configured", detail: "Not read yet." }];
  if (now - stored.fetchedAt > 12 * 3600_000) return [{ key: "network-clicks", status: "error", detail: "Not refreshed for over 12 hours: the earnings-refresh cron may have stopped." }];
  return [{ key: "network-clicks", status: stored.status, detail: stored.status === "error" ? stored.detail : undefined }];
}

/** The last `n` whole 7-day weeks ending the day before `today`, oldest first (the growth report's weeks). */
export function lastWeeks(today: string, n = 4): Weeks[] {
  const out: Weeks[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const end = addDays(today, -1 - 7 * i);
    out.push({ start: addDays(end, -6), end });
  }
  return out;
}

/** The whole section for the growth report and Monday email, from what the routes loaded. Pure. */
export function reportedClicksText(
  sources: readonly Pick<SourceResult, "key" | "days" | "tags">[],
  read: ReportedClicks | null,
  trackedRaw: Parameters<typeof trackedSites>[0],
  today: string,
): string {
  const tracked = trackedSites(trackedRaw);
  return networkClicksText(networkWeekLines(read, sources, lastWeeks(today)), tracked, siteClickRows(read, tracked, today), read);
}
