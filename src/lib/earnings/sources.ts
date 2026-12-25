import { prisma } from "@/lib/db";
import { stripe, stripeEnabled } from "@/lib/stripe";
import {
  adsenseDays,
  dayIn,
  epnDailyParts,
  impactActionDays,
  impactTagDays,
  impactActions,
  impactBonuses,
  impactBonusDays,
  manualBonusDays,
  invoiceFailureNote,
  type ImpactBonus,
  latestReportDay,
  mapLimit,
  reportRecords,
  uniqueActions,
  uniqueRecords,
  type ImpactAction,
  epnTransactions,
  latestPerSale,
  reportShape,
  tagDays,
  txnDays,
  type EpnTxn,
  addDays,
  epnItemSales,
  impactItemSales,
  impactSkuLines,
  ITEM_DAYS,
  type ItemSale,
  type SkuLine,
  mergeDays,
  invoiceBonusDays,
  keepBonusMonths,
  KNOWN_IMPACT_BONUSES,
  otherEarningsBonuses,
  stripeDays,
  windows,
  type DayAmount,
  type EarningsSourceKey,
  type SourceResult,
  type StripeTxn,
  goaffproDays,
  goaffproState,
  uniqueGoaffpro,
  type GoaffproSale,
} from "./core";
import { AMAZON_STORES, amazonDays, amazonTagDays } from "./amazon";
import { STORED_OVERDUE_MS, readStored, writeStored } from "./stored";
import { PORTAL_TAG, portalView } from "./fetchtcg-portal";
import { formatMoney } from "@/lib/format";

// The earnings dashboard's fetchers (/admin/earnings; DECISIONS.md "One
// earnings dashboard"). Each source is read from its own reporting API with
// credentials that live only in Vercel, independently guarded: one failing or
// unconfigured source shows as such and never hides the others. The API sources'
// answers are STORED (lib/earnings/stored.ts, 2026-11-06): the page reads the
// stored copy, /api/cron/earnings-refresh and "Refresh" fetch the APIs. The
// typed-in sources (Mediavine, Amazon) read Neon, kept 30 minutes per server
// instance (a globalThis memo, lib/db.ts rule 2). Date windows are fetched a few
// at a time (mapLimit), not one after another.
//
// NONE OF THIS READS NEON except Mediavine's manual entries (one small table).
// The external APIs are each bounded: Stripe pages of 100 balance transactions
// since EARNINGS_SINCE (capped), Impact in 30-day windows, EPN in 31-day windows (paged),
// AdSense in one request.

const TTL_MS = 30 * 60_000;
const TIMEOUT_MS = 25_000;
/** How far back "all time" reaches. RiftCompare's earning history starts in 2026. */
export const EARNINGS_SINCE = /^\d{4}-\d{2}-\d{2}$/.test(process.env.EARNINGS_SINCE ?? "") ? process.env.EARNINGS_SINCE! : "2026-01-01";

type Fetcher = (previous?: SourceResult) => Promise<Omit<SourceResult, "key" | "fetchedAt">>;
const memo: Map<string, SourceResult> = ((globalThis as { __rcEarnings?: Map<string, SourceResult> }).__rcEarnings ??= new Map());

const notConfigured = (detail: string) => ({ status: "not-configured" as const, detail, days: [] as DayAmount[] });

/** An answer worth asking for once more: the API's own passing trouble. A refusal (4xx, 429 included) is final for this run. */
const isPassing = (status: number) => status >= 500;
const RETRY_WAIT_MS = 1_500;

/**
 * One reporting API answer as JSON. A read that times out, loses its connection or meets a 5xx is asked for once more
 * (2026-12-25): each source is walked in a dozen windows, and one lost page failed the whole source until the next
 * refresh three hours later. Reads only: a POST is never sent twice.
 */
export async function getJson(url: string, init: RequestInit = {}, waitMs = RETRY_WAIT_MS): Promise<unknown> {
  const tries = (init.method ?? "GET").toUpperCase() === "GET" ? 2 : 1;
  for (let attempt = 1; ; attempt++) {
    const last = attempt === tries;
    let r: Response;
    let text: string;
    try {
      r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      text = await r.text();
    } catch (e) {
      if (last) throw e;
      await new Promise((done) => setTimeout(done, waitMs));
      continue;
    }
    if (r.ok) return text ? JSON.parse(text) : null;
    if (last || !isPassing(r.status)) throw new Error(`${r.status} ${text.slice(0, 160).replace(/\s+/g, " ")}`);
    await new Promise((done) => setTimeout(done, waitMs));
  }
}

export const basic = (user: string, pass: string) => `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;

// ── Stripe ───────────────────────────────────────────────────────────────────
const STRIPE_MAX_TXNS = 20_000;
const fetchStripe: Fetcher = async () => {
  if (!stripeEnabled()) return notConfigured("STRIPE_SECRET_KEY is not set.");
  const since = Math.floor(Date.parse(`${EARNINGS_SINCE}T00:00:00Z`) / 1000);
  const txns: StripeTxn[] = [];
  for await (const t of stripe().balanceTransactions.list({ created: { gte: since }, limit: 100 })) {
    txns.push({ type: t.type, net: t.net, currency: t.currency, created: t.created });
    if (txns.length >= STRIPE_MAX_TXNS) break;
  }
  return { status: "ok", days: stripeDays(txns), detail: txns.length >= STRIPE_MAX_TXNS ? `Capped at ${STRIPE_MAX_TXNS} transactions.` : undefined };
};

// ── TCGplayer via Impact ─────────────────────────────────────────────────────
// WHICH DATE THE WINDOWS FILTER (2026-10-25). Impact's partner Actions docs: with
// no StartDate/EndDate (the action's LAST-UPDATED date) the list returns only
// the past 7 days, and that pair may span at most 45 days. Filtering on the
// event date alone risked exactly that silent 7-day cut. So the windows walk the
// last-updated date from EARNINGS_SINCE to now: every action has one
// last-updated date, so each lands in some window, and the windows overlap by a
// second at each seam, with actions folded by Id (uniqueActions). Days still
// come from EventDate. If Impact ever refuses those parameters, the old
// event-date query runs instead.
const isoSec = (ms: number) => new Date(ms).toISOString().slice(0, 19) + "Z";

/** How many date windows of one API are in flight at once. */
const WINDOW_CONCURRENCY = 4;

async function impactPages(sid: string, headers: Record<string, string>, query: (from: string, to: string) => string): Promise<ImpactAction[]> {
  const perWindow = await mapLimit(windows(EARNINGS_SINCE, dayIn(Date.now()), 44), WINDOW_CONCURRENCY, async ([from, to]) => {
    const out: ImpactAction[] = [];
    let url: string | null = `https://api.impact.com/Mediapartners/${encodeURIComponent(sid)}/Actions?${query(from, to)}&PageSize=1000`;
    for (let page = 0; url && page < 50; page++) {
      const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
      out.push(...impactActions(json));
      const next: string | undefined = json?.["@nextpageuri"];
      url = next ? `https://api.impact.com${next}` : null;
    }
    return out;
  });
  return uniqueActions(perWindow.flat());
}

// What sold, line by line (core.ts impactSkuLines): Impact's "Action Listing (SKU)"
// report through the same partner Reports API eBay's reports use, for the last
// ITEM_DAYS days. IMPACT_SKU_REPORT overrides the handle if Impact renames it.
const IMPACT_SKU_REPORTS = [
  ...(/^[a-z0-9_]+$/.test(process.env.IMPACT_SKU_REPORT ?? "") ? [process.env.IMPACT_SKU_REPORT!] : []),
  "mp_action_listing_sku_fast",
  "mp_action_listing_sku",
];
async function impactSkuReport(sid: string, headers: Record<string, string>): Promise<{ lines: SkuLine[]; report: string; rows: number; columns: string[] }> {
  const today = dayIn(Date.now());
  let lastError: unknown = new Error("no SKU report answered");
  let lastEmpty: { lines: SkuLine[]; report: string; rows: number; columns: string[] } | null = null;
  for (const report of IMPACT_SKU_REPORTS) {
    try {
      let rows = 0;
      let columns: string[] = [];
      const perWindow = await mapLimit(windows(addDays(today, -(ITEM_DAYS - 1)), today, 31), WINDOW_CONCURRENCY, async ([from, to]) => {
        const out: SkuLine[] = [];
        let url: string | null = `https://api.impact.com/Mediapartners/${encodeURIComponent(sid)}/Reports/${report}.json?timeRange=CUSTOM&START_DATE=${from}&END_DATE=${to}&PageSize=1000`;
        for (let page = 0; url && page < 20; page++) {
          const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
          const shape = reportShape(json);
          rows += shape.rows;
          if (!columns.length) columns = shape.columns;
          out.push(...impactSkuLines(json));
          const next: string | undefined = json?.["@nextpageuri"];
          url = next ? `https://api.impact.com${next}` : null;
        }
        return out;
      });
      const lines = perWindow.flat();
      // A report that answers without any item column (17 Dec: mp_action_listing_sku_fast had 467 rows and no SKU or
      // product name) gives no items: try the next handle, and keep this answer only if none does better.
      if (!lines.length && rows && report !== IMPACT_SKU_REPORTS[IMPACT_SKU_REPORTS.length - 1]) {
        lastEmpty ??= { lines, report, rows, columns };
        continue;
      }
      return lines.length || !lastEmpty ? { lines, report, rows, columns } : lastEmpty;
    } catch (e) {
      lastError = e;
    }
  }
  if (lastEmpty) return lastEmpty;
  throw lastError;
}

// Performance bonuses (core.ts otherEarningsBonuses): Impact's "Other Earnings" report, Finance category.
// IMPACT_BONUS_REPORT overrides the handle if Impact renames it.
const IMPACT_BONUS_REPORTS = [
  ...(/^[a-z0-9_]+$/.test(process.env.IMPACT_BONUS_REPORT ?? "") ? [process.env.IMPACT_BONUS_REPORT!] : []),
  "other_earnings",
];
async function impactOtherEarnings(sid: string, headers: Record<string, string>, today: string): Promise<{ bonuses: ImpactBonus[]; report: string; rows: number; columns: string[] }> {
  let lastError: unknown = new Error("no bonus report answered");
  for (const report of IMPACT_BONUS_REPORTS) {
    try {
      let rows = 0;
      let columns: string[] = [];
      const perWindow = await mapLimit(windows(EARNINGS_SINCE, today, 90), WINDOW_CONCURRENCY, async ([from, to]) => {
        const out: ImpactBonus[] = [];
        let url: string | null = `https://api.impact.com/Mediapartners/${encodeURIComponent(sid)}/Reports/${report}.json?timeRange=CUSTOM&START_DATE=${from}&END_DATE=${to}&PageSize=1000`;
        for (let page = 0; url && page < 20; page++) {
          const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
          const shape = reportShape(json);
          rows += shape.rows;
          if (!columns.length) columns = shape.columns;
          out.push(...otherEarningsBonuses(json, today));
          const next: string | undefined = json?.["@nextpageuri"];
          url = next ? `https://api.impact.com${next}` : null;
        }
        return out;
      });
      // A bonus on a window's edge could come back twice: one per key.
      const seen = new Set<string>();
      const bonuses = perWindow.flat().filter((b) => (seen.has(b.key) ? false : (seen.add(b.key), true)));
      return { bonuses, report, rows, columns };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Every Impact bonus month ever seen (core.ts keepBonusMonths). */
const IMPACT_BONUS_LEDGER = "impact-bonus-ledger";

const fetchImpact: Fetcher = async (previous) => {
  const sid = process.env.IMPACT_ACCOUNT_SID;
  const token = process.env.IMPACT_AUTH_TOKEN;
  if (!sid || !token) return notConfigured("Set IMPACT_ACCOUNT_SID and IMPACT_AUTH_TOKEN (Impact → Settings → API).");
  const headers = { Authorization: basic(sid, token), Accept: "application/json" };
  let actions: ImpactAction[];
  let how = "by last-updated date";
  try {
    actions = await impactPages(sid, headers, (from, to) => {
      const end = Math.min(Date.parse(`${to}T00:00:00Z`) + 86_400_000, Date.now());
      return `StartDate=${isoSec(Date.parse(`${from}T00:00:00Z`) - 1000)}&EndDate=${isoSec(end)}`;
    });
  } catch (e) {
    console.error("[earnings] impact update-date query failed, using event dates:", e);
    how = "by event date (the update-date query was refused)";
    actions = await impactPages(sid, headers, (from, to) => `ActionDateStart=${from}T00:00:00Z&ActionDateEnd=${to}T23:59:59Z`);
  }
  actions = actions.filter((a) => a.day >= EARNINGS_SINCE);
  const count = (st: string) => actions.filter((a) => a.state === st).length;
  // Performance bonuses are not Actions. Impact's "Other Earnings" report (handle other_earnings, Finance) lists
  // each one and is read through the same Reports API as the SKU report (core.ts, otherEarningsBonuses). The
  // invoices are the fallback: this API key is refused there (403). A failed read never sinks the commissions.
  let bonuses: ImpactBonus[] = [];
  let bonusNote = "";
  let bonusFrom = "";
  const today = dayIn(Date.now());
  try {
    const oe = await impactOtherEarnings(sid, headers, today);
    bonuses = oe.bonuses.filter((b) => b.day >= EARNINGS_SINCE);
    bonusFrom = `the ${oe.report} report (${oe.rows} rows; columns ${oe.columns.join(", ").slice(0, 200) || "none"})`;
  } catch (e) {
    console.error("[earnings] impact other earnings report failed, trying invoices:", e);
    try {
      const perWindow = await mapLimit(windows(EARNINGS_SINCE, today, 44), WINDOW_CONCURRENCY, async ([from, to]) => {
        const end = Math.min(Date.parse(`${to}T00:00:00Z`) + 86_400_000, Date.now());
        const url = `https://api.impact.com/Mediapartners/${encodeURIComponent(sid)}/Invoices?StartDate=${isoSec(Date.parse(`${from}T00:00:00Z`) - 1000)}&EndDate=${isoSec(end)}`;
        return impactBonuses(await getJson(url, { headers }), today);
      });
      bonuses = perWindow.flat().filter((b) => b.day >= EARNINGS_SINCE);
      bonusFrom = "Impact invoices";
    } catch (e2) {
      console.error("[earnings] impact invoices (bonuses) failed:", e2);
      bonusNote = invoiceFailureNote(e2 instanceof Error ? scrubSecrets(e2.message) : "failed");
    }
  }
  // Every bonus month ever seen stays (core.ts keepBonusMonths): the ledger row, the last result's bonus check and
  // the two bonuses read off the portal on 17 Dec. A read that misses a month never takes it off the dashboard.
  const ledger = (await readStored<DayAmount[]>([IMPACT_BONUS_LEDGER])).get(IMPACT_BONUS_LEDGER) ?? [];
  const known = keepBonusMonths(keepBonusMonths(ledger, invoiceBonusDays(null, previous)), KNOWN_IMPACT_BONUSES);
  const freshDays = bonusNote ? [] : impactBonusDays(bonuses);
  const bonusDays = keepBonusMonths(freshDays, known);
  const keptMonths = bonusDays.length - freshDays.filter((d) => d.cents).length;
  if (keptMonths > 0) bonusNote += ` ${keptMonths} earlier bonus month${keptMonths === 1 ? "" : "s"} kept from previous reads (the latest read did not show ${keptMonths === 1 ? "it" : "them"}).`;
  await writeStored(IMPACT_BONUS_LEDGER, bonusDays);
  // Bonuses typed in from Impact's Finance pages (core.ts, manualBonusDays): only months the invoices don't show.
  const typed = await prisma.manualEarning
    .findMany({ where: { source: "impactbonus" }, select: { day: true, currency: true, amountCents: true }, orderBy: { day: "asc" }, take: 500 })
    .catch(() => []);
  const handDays = manualBonusDays(typed.map((r) => ({ day: r.day, currency: r.currency, cents: r.amountCents })), bonusDays);
  // The items of each order. A failed read never sinks the commissions either.
  let items: ItemSale[] | undefined;
  let itemNote = "";
  try {
    const sku = await impactSkuReport(sid, headers);
    items = impactItemSales(sku.lines, actions, dayIn(Date.now()));
    itemNote = ` Items: ${items.length} order lines from the ${sku.report} report (${sku.rows} rows; columns ${sku.columns.join(", ").slice(0, 200) || "none"}).`;
  } catch (e) {
    console.error("[earnings] impact SKU report failed:", e);
    itemNote = ` Items could not be read (${e instanceof Error ? scrubSecrets(e.message).slice(0, 100) : "failed"}).`;
  }
  return {
    status: "ok",
    days: mergeDays([...impactActionDays(actions), ...bonusDays, ...handDays]),
    tags: impactTagDays(actions),
    items,
    checks: [
      { label: `Approved (${count("APPROVED")} actions)`, counted: true, days: impactActionDays(actions, ["APPROVED"]) },
      { label: `Pending (${actions.length - count("APPROVED") - count("REVERSED")} actions)`, counted: true, days: impactActionDays(actions, ["PENDING"]) },
      { label: `Reversed (${count("REVERSED")} actions, not counted)`, counted: false, days: impactActionDays(actions, ["REVERSED"]) },
      { label: bonusNote && !freshDays.length ? (bonusDays.length ? "Performance bonus (last known)" : "Performance bonus (unavailable)") : `Performance bonus (${new Set(bonuses.map((b) => b.key)).size} from ${bonusFrom.startsWith("the ") ? "Other Earnings" : "invoices"})`, counted: true, days: bonusDays },
      { label: `Impact bonuses entered by hand (${typed.length} entries)`, counted: true, days: handDays },
    ],
    detail: `${actions.length} actions, fetched ${how}, plus performance bonuses${bonusFrom ? ` from ${bonusFrom}` : ""} (dated to the month they reward) and any typed in below. Payouts in each action's own currency.${bonusNote}${itemNote}`,
  };
};

// ── eBay Partner Network ─────────────────────────────────────────────────────
// The daily report's id. eBay retired "ebay_partner_perf_by_day" for "_v2"
// (2026-10-25, the dashboard showed the API's error); EPN_DAILY_REPORT overrides
// it without a code change if eBay renames it again.
export const EPN_DAILY_REPORT = /^[a-z0-9_]+$/.test(process.env.EPN_DAILY_REPORT ?? "") ? process.env.EPN_DAILY_REPORT! : "ebay_partner_perf_by_day_v2";
// The request follows eBay's own guide ("Partner Reporting via the New API
// Endpoints"): CAMPAIGN_ID=0 and CHECKOUT_SITE=0 ask for every campaign and site.
// Two reports are read side by side (2026-10-25):
//   • Performance by Day — eBay's own daily sums, the headline figure;
//   • Transaction Detail — one row per sale RECORD, folded to the latest record
//     per sale (lib/earnings/core.ts latestPerSale), which carries the customid
//     the tag breakdown needs. If the daily report is empty its sums stand in.
// Every amount is in the EPN account's currency (EPN_CURRENCY, AUD unless set):
// eBay reports all earnings in the currency chosen at sign-up.
export const EPN_CURRENCY = /^[A-Z]{3}$/.test((process.env.EPN_CURRENCY ?? "").trim().toUpperCase())
  ? (process.env.EPN_CURRENCY ?? "").trim().toUpperCase()
  : "AUD";
const EPN_TDR_REPORTS = ["ebay_partner_transaction_detail", "ebay_partner_transaction_detail_v2"];

async function epnPages(sid: string, headers: Record<string, string>, report: string, params: string, onPage: (json: unknown) => void): Promise<{ rows: number; columns: string[] }> {
  let rows = 0;
  let columns: string[] = [];
  // Windows run a few at a time; their pages are then handed over in date order,
  // exactly as the one-at-a-time walk did.
  const perWindow = await mapLimit(windows(EARNINGS_SINCE, dayIn(Date.now()), 31), WINDOW_CONCURRENCY, async ([from, to]) => {
    const pages: unknown[] = [];
    let url: string | null = `https://api.partner.ebay.com/Mediapartners/${encodeURIComponent(sid)}/Reports/${report}.json?${params}&START_DATE=${from}&END_DATE=${to}`;
    for (let page = 0; url && page < 20; page++) {
      const json = (await getJson(url, { headers })) as { "@nextpageuri"?: string } | null;
      pages.push(json);
      const next: string | undefined = json?.["@nextpageuri"];
      url = next ? `https://api.partner.ebay.com${next}` : null;
    }
    return pages;
  });
  for (const json of perWindow.flat()) {
    const shape = reportShape(json);
    rows += shape.rows;
    if (!columns.length) columns = shape.columns;
    onPage(json);
  }
  return { rows, columns };
}

const money2 = (cents: number) => (cents / 100).toFixed(2);
const sumCents = (days: readonly DayAmount[]) => days.reduce((n, d) => n + d.cents, 0);

const fetchEpn: Fetcher = async () => {
  const sid = process.env.EPN_ACCOUNT_SID;
  const token = process.env.EPN_AUTH_TOKEN;
  if (!sid || !token) return notConfigured("Set EPN_ACCOUNT_SID and EPN_AUTH_TOKEN (eBay Partner Network → cloud icon → API).");
  const headers = { Authorization: basic(sid, token), Accept: "application/json" };

  const dailyRun = (async () => {
    const records: Record<string, unknown>[] = [];
    const shape = await epnPages(sid, headers, EPN_DAILY_REPORT, "CAMPAIGN_ID=0&CHECKOUT_SITE=0", (j) => records.push(...reportRecords(j)));
    const unique = uniqueRecords(records);
    const parts = epnDailyParts(unique, EPN_CURRENCY);
    const latest = latestReportDay(unique, "Date", "EventDate", "Day", "ReportDate", "TransactionDate");
    return { days: mergeDays([...parts.earnings, ...parts.other]), parts, latest, duplicates: records.length - unique.length, ...shape };
  })();
  const tdrRun = (async () => {
    let lastError: unknown = null;
    for (const report of EPN_TDR_REPORTS) {
      try {
        const records: EpnTxn[] = [];
        const shape = await epnPages(sid, headers, report, "STATUS=APPROVED&STATUS=PENDING&CHECKOUT_SITE=0&CAMPAIGN_ID=0", (j) => records.push(...epnTransactions(j, EPN_CURRENCY)));
        return { sales: latestPerSale(records), records: records.length, ...shape };
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  })();
  const [daily, tdr] = await Promise.allSettled([dailyRun, tdrRun]);
  if (daily.status === "rejected" && tdr.status === "rejected") throw daily.reason;
  const d = daily.status === "fulfilled" ? daily.value : null;
  const t = tdr.status === "fulfilled" ? tdr.value : null;
  const tdrDays = t ? txnDays(t.sales) : [];
  const days = d?.days.length ? d.days : tdrDays;
  const tags = t?.sales.length ? tagDays(t.sales) : undefined;
  // The newest day eBay has reported, for the dashboard's Today (core.ts latestDayFigure).
  const today = dayIn(Date.now());
  const reportedThrough = [d?.latest ?? "", ...(t?.sales.map((x) => x.day) ?? [])].filter((x) => x && x <= today).sort().pop() ?? "";

  if (!days.length) {
    const unread = [d, t].find((r) => r && r.rows > 0);
    if (unread) return { status: "error", days: [], detail: `eBay sent ${unread.rows} rows but no date/earnings column was readable. Columns: ${unread.columns.join(", ").slice(0, 200)}` };
    return { status: "ok", days: [], detail: `Connected, but eBay reports no earnings since ${EARNINGS_SINCE}. New sales take up to 48 hours to appear.` };
  }
  // Both totals side by side, so a mismatch with eBay's own dashboard is visible.
  const parts = [`Amounts in ${EPN_CURRENCY}, your EPN account currency (set EPN_CURRENCY if yours differs).`];
  if (d?.days.length) parts.push(`Daily report all-time ${EPN_CURRENCY} ${money2(sumCents(d.days))}.`);
  if (t) parts.push(`Transaction report ${EPN_CURRENCY} ${money2(sumCents(tdrDays))} from ${t.sales.length} sales (${t.records} records). Its columns: ${t.columns.join(", ").slice(0, 300)}.`);
  else if (tdr.status === "rejected") parts.push(`Transaction report unavailable (${tdr.reason instanceof Error ? scrubSecrets(tdr.reason.message).slice(0, 80) : "failed"}), so no tag breakdown.`);
  parts.push("New sales take up to 48 hours to appear.");
  if (d?.duplicates) parts.push(`${d.duplicates} repeated daily rows ignored.`);
  const checks: NonNullable<SourceResult["checks"]> = [];
  if (d?.days.length) {
    checks.push({ label: "Daily report · Earnings column", counted: true, days: d.parts.earnings });
    checks.push({ label: "Daily report · Other earnings column", counted: true, days: d.parts.other });
  }
  if (t) {
    checks.push({ label: `Transaction report · ${t.sales.length} sales (latest record of each)`, counted: !d?.days.length, days: tdrDays });
    checks.push({ label: "Transaction report · of which pending", counted: false, days: tdrDays.map((x) => ({ ...x, cents: x.pendingCents ?? 0 })) });
  }
  const items = t ? epnItemSales(t.sales, today) : undefined;
  if (t) parts.push(`${items?.length ?? 0} sales of the last ${ITEM_DAYS} days name their item.`);
  return { status: "ok", days, tags, items, checks, reportedThrough, detail: parts.join(" ") };
};

// ── Google AdSense ───────────────────────────────────────────────────────────
function adsenseAccount(): string | null {
  const explicit = (process.env.ADSENSE_ACCOUNT_ID ?? "").trim();
  if (/^pub-\d{16}$/.test(explicit)) return explicit;
  const m = /^ca-(pub-\d{16})$/.exec((process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID ?? "").trim());
  return m ? m[1] : null;
}

const fetchAdsense: Fetcher = async () => {
  const id = process.env.ADSENSE_API_CLIENT_ID;
  const secret = process.env.ADSENSE_API_CLIENT_SECRET;
  const refresh = process.env.ADSENSE_API_REFRESH_TOKEN;
  const account = adsenseAccount();
  if (!id || !secret || !refresh) return notConfigured("Set ADSENSE_API_CLIENT_ID, ADSENSE_API_CLIENT_SECRET and ADSENSE_API_REFRESH_TOKEN (a Google OAuth client with the AdSense read-only scope).");
  if (!account) return notConfigured("Set ADSENSE_ACCOUNT_ID (pub-…) or NEXT_PUBLIC_ADSENSE_CLIENT_ID.");
  const tok = (await getJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: "refresh_token" }),
  })) as { access_token?: string };
  if (!tok?.access_token) throw new Error("Google did not return an access token");
  const [y0, m0, d0] = EARNINGS_SINCE.split("-").map(Number);
  const [y1, m1, d1] = dayIn(Date.now()).split("-").map(Number);
  const q = new URLSearchParams({
    dateRange: "CUSTOM",
    "startDate.year": String(y0),
    "startDate.month": String(m0),
    "startDate.day": String(d0),
    "endDate.year": String(y1),
    "endDate.month": String(m1),
    "endDate.day": String(d1),
    metrics: "ESTIMATED_EARNINGS",
    dimensions: "DATE",
    currencyCode: "USD",
  });
  const json = await getJson(`https://adsense.googleapis.com/v2/accounts/${account}/reports:generate?${q}`, {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  return { status: "ok", days: adsenseDays(json), detail: "Estimated earnings, as AdSense reports them." };
};

// ── Mediavine (no API): entries typed in on the dashboard ───────────────────
const fetchMediavine: Fetcher = async () => {
  const rows = await prisma.manualEarning.findMany({
    where: { source: "mediavine" },
    select: { day: true, currency: true, amountCents: true },
    orderBy: { day: "asc" },
    take: 5000,
  });
  if (!rows.length) return notConfigured("Mediavine has no API: add its earnings below from the Mediavine dashboard.");
  return { status: "ok", days: mergeDays(rows.map((r) => ({ day: r.day, currency: r.currency, cents: r.amountCents }))), detail: "Entered by hand." };
};

// ── Fetch TCG referrals (no API; owner, 2026-12-14): entries typed in on the dashboard ──
// Code BCOMPARE: 50% of Fetch's fees on each new customer for 6 months. Fetch's affiliate portal
// (fetchtcg.com/affiliates/portal) shows the sign-ups and earnings; Fetch pays each month by the 15th, by Wise, on
// request. Copy the month's figure here when it is paid (or from the portal) and it joins the totals.
const fetchFetchtcg: Fetcher = async () => {
  const rows = await prisma.manualEarning.findMany({
    where: { source: "fetchtcg" },
    select: { day: true, currency: true, amountCents: true, tag: true, units: true, note: true },
    orderBy: { day: "asc" },
    take: 5000,
  });
  // Portal-read markers (lib/earnings/fetchtcg-portal.ts) carry the read, never earnings.
  const earned = rows.filter((r) => r.tag !== PORTAL_TAG);
  const portal = portalView(rows.filter((r) => r.tag === PORTAL_TAG));
  if (!earned.length && !portal) return notConfigured("Fetch TCG has no reporting API: the daily portal read (or an entry below) fills it from fetchtcg.com/affiliates/portal (code BCOMPARE).");
  const read = portal
    ? `Portal read ${portal.readDay}: ${portal.referrals} referrals, ${formatMoney(portal.earnedCents ?? 0, portal.currency)} earned, ${formatMoney(portal.unpaidCents, portal.currency)} not paid yet. `
    : "";
  return {
    status: "ok",
    days: mergeDays(earned.map((r) => ({ day: r.day, currency: r.currency, cents: r.amountCents }))),
    detail: `${read}Read daily from Fetch's affiliate portal (totals only: each day's growth is booked on the read's day), plus any entry below.`,
  };
};

// ── Amazon Associates (no API for an account our size): uploaded reports ────
// lib/earnings/amazon.ts says why; the upload route is /api/admin/earnings/amazon.
// Uploads are on demand, whenever the owner feels like it (owner, 2026-11-03:
// "shouldn't be a weekly task"): each backfills from the store's last covered
// day, so nothing here nags about age.
const fetchAmazon: Fetcher = async () => {
  const rows = await prisma.manualEarning.findMany({
    where: { source: "amazon" },
    select: { day: true, currency: true, amountCents: true, tag: true, units: true },
    orderBy: { day: "asc" },
    take: 20_000,
  });
  if (!rows.length) return notConfigured("Amazon has no reporting API for an account our size: upload each store's Earnings report below (Associates Central → Reports → Download reports).");
  // How far each store's uploads reach (every upload leaves a marker on its last day).
  const through = new Map<string, string>();
  for (const r of rows) if ((through.get(r.currency) ?? "") < r.day) through.set(r.currency, r.day);
  const today = dayIn(Date.now());
  const stores = AMAZON_STORES.filter((s) => through.has(s.currency)).map((s) => `${s.label} through ${through.get(s.currency)}`);
  const newest = [...through.values()].sort().pop() ?? "";
  return {
    status: "ok",
    days: mergeDays(amazonDays(rows)),
    tags: amazonTagDays(rows),
    reportedThrough: newest && newest < today ? newest : undefined,
    throughBy: Object.fromEntries(AMAZON_STORES.filter((s) => through.has(s.currency)).map((s) => [s.label, through.get(s.currency)!])),
    detail: `From uploaded Earnings reports: ${stores.join(", ")}. Ad fees on items shipped, in each store's currency. Upload a newer report any time to bring it up to date.`,
  };
};

// ── Cardboard Hero via GoAffPro (owner, 2026-11-23) ─────────────────────────
// The partner portal's own API (cardboardhero.goaffpro.com reads it): the
// affiliate's access token as a Bearer, which does not expire. The token lives
// only in Vercel (GOAFFPRO_ACCESS_TOKEN), set by the owner's script. Paged 100 at
// a time, folded by order id, at most 20 pages.
/** The daily portal read in the owner's Chrome (POST /api/admin/earnings/goaffpro; core.ts goaffproPortalSales). */
export const GOAFFPRO_PORTAL_KEY = "goaffpro-portal";
export interface GoaffproPortalStored {
  readAt: number;
  orders: number | null;
  earnings: number | null;
  sales: GoaffproSale[];
}
const PORTAL_STALE_MS = 9 * 86_400_000; // weekly read (owner, 18 Dec: "make it a weekly task")

const fetchGoaffpro: Fetcher = async () => {
  // Since 18 Dec 2026 (owner) the weekly portal read is the source: the API token expires and cannot be renewed unattended.
  const portal = (await readStored<GoaffproPortalStored>([GOAFFPRO_PORTAL_KEY])).get(GOAFFPRO_PORTAL_KEY);
  if (portal?.sales?.length) {
    const sales = portal.sales.filter((s) => String(s.order_date ?? "").slice(0, 10) >= EARNINGS_SINCE);
    const age = Date.now() - portal.readAt;
    const when = new Date(portal.readAt).toISOString().slice(0, 16).replace("T", " ");
    const days = goaffproDays(sales);
    const summary = `${sales.length} referral orders from the Cardboard Hero portal, read in Chrome at ${when} UTC${portal.earnings != null ? ` (portal total CA$${portal.earnings.toFixed(2)} from ${portal.orders ?? "?"} orders)` : ""}. 2% commission in CA$, counted when the order is placed (the portal shows no shipping status). One referral code serves every site, so there is no per-site split.`;
    if (age > PORTAL_STALE_MS)
      return { status: "error", days, detail: `The weekly Cardboard Hero portal read is ${Math.floor(age / 86_400_000)} days old: Chrome may be signed out of cardboardhero.goaffpro.com. ${summary}` };
    return { status: "ok", days, checks: [{ label: `Orders read from the portal (${sales.length})`, counted: true, days }], detail: summary };
  }
  const token = (process.env.GOAFFPRO_ACCESS_TOKEN ?? "").trim();
  if (!token) return notConfigured("Set GOAFFPRO_ACCESS_TOKEN (the Cardboard Hero partner portal's access token) with the owner's set-goaffpro.ps1.");
  // GoAffPro finds the store by the portal's host: the portal sends it as `x-shop`,
  // and without it the API answers 422 PORTAL_NOT_FOUND (seen 2026-11-23).
  const shop = "cardboardhero.goaffpro.com";
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json", "x-shop": shop, Origin: `https://${shop}`, Referer: `https://${shop}/` };
  const all: GoaffproSale[] = [];
  let total = 0;
  for (let page = 0; page < 20; page++) {
    // The portal token is a sign-in session after all (17 Dec 2026: 403 "Session has expired"), so say what renews it.
    const json = (await getJson(`https://api.goaffpro.com/partner/sales?limit=100&offset=${page * 100}`, { headers }).catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (/^40[13]\b/.test(msg) && /expired|sign in|unauthori[sz]ed/i.test(msg))
        throw new Error(`${msg.slice(0, 3)}: the Cardboard Hero portal sign-in has expired. Sign in at cardboardhero.goaffpro.com, then run set-goaffpro-token.ps1 again.`);
      throw e;
    })) as { data?: GoaffproSale[]; total?: number } | null;
    const rows = Array.isArray(json?.data) ? json!.data : [];
    total = Number(json?.total) || total;
    const before = uniqueGoaffpro(all).length;
    all.push(...rows);
    if (rows.length < 100 || uniqueGoaffpro(all).length === before || uniqueGoaffpro(all).length >= total) break;
  }
  const sales = uniqueGoaffpro(all).filter((s) => String(s.order_date ?? "").slice(0, 10) >= EARNINGS_SINCE);
  const n = (st: string) => sales.filter((s) => goaffproState(s) === st).length;
  return {
    status: "ok",
    days: goaffproDays(sales),
    checks: [
      { label: `Shipped (${n("paid")} orders)`, counted: true, days: goaffproDays(sales, "paid") },
      { label: `Pending: not shipped yet, pre-orders included (${n("pending")} orders)`, counted: true, days: goaffproDays(sales, "pending") },
      { label: `Rejected or cancelled (${n("rejected")} orders, not counted)`, counted: false, days: goaffproDays(sales, "rejected") },
    ],
    detail: `${sales.length} referral orders, 2% commission in CA$. One referral code serves every site, so there is no per-site split. Pending until the store ships the order.`,
  };
};

const FETCHERS: Record<EarningsSourceKey, Fetcher> = {
  stripe: fetchStripe,
  tcgplayer: fetchImpact,
  ebay: fetchEpn,
  amazon: fetchAmazon,
  adsense: fetchAdsense,
  mediavine: fetchMediavine,
  goaffpro: fetchGoaffpro,
  fetchtcg: fetchFetchtcg,
};

export const SOURCE_KEYS = Object.keys(FETCHERS) as EarningsSourceKey[];

/** The sources read from a reporting API, whose answers are stored (lib/earnings/stored.ts). */
export const STORED_SOURCES: readonly EarningsSourceKey[] = ["stripe", "tcgplayer", "ebay", "adsense", "goaffpro"];
const isStored = (key: EarningsSourceKey) => STORED_SOURCES.includes(key);

/** Ask the source itself. On failure the last good figures stay, marked as an error. */
async function fetchLive(key: EarningsSourceKey, prev: SourceResult | undefined): Promise<SourceResult> {
  let res: SourceResult;
  try {
    res = { key, fetchedAt: Date.now(), ...(await FETCHERS[key](prev)) };
  } catch (e) {
    console.error(`[earnings] ${key} failed:`, e);
    // An error message from the API, never the credentials (they are only ever in headers).
    const detail = e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed";
    res = prev?.days.length ? { ...prev, key, status: "error", detail } : { key, fetchedAt: Date.now(), status: "error", detail, days: [] };
  }
  memo.set(key, res);
  // An unconfigured source costs nothing to ask again, so only real answers are kept.
  if (isStored(key) && res.status !== "not-configured") await writeStored(key, res);
  return res;
}

async function loadOne(key: EarningsSourceKey, fresh: boolean, stored: Map<string, SourceResult>): Promise<SourceResult> {
  if (isStored(key)) {
    const kept = stored.get(key);
    if (!fresh && kept && Array.isArray(kept.days)) return { ...kept, key };
    return fetchLive(key, kept ?? memo.get(key));
  }
  const hit = memo.get(key);
  if (!fresh && hit && Date.now() - hit.fetchedAt < TTL_MS) return hit;
  return fetchLive(key, hit);
}

/**
 * An API's error text, with anything key-shaped removed: Stripe echoes the key it
 * rejected ("Invalid API Key provided: sk_live_…"), and this text is shown on the
 * dashboard and sent in the ops email.
 */
export function scrubSecrets(msg: string): string {
  return msg
    .replace(/\b(sk|rk|pk|whsec)_[A-Za-z0-9_*]+/g, "[key]")
    .replace(/\b(ya29\.|1\/\/)[A-Za-z0-9._\-]+/g, "[token]")
    .replace(/(Basic|Bearer)\s+[A-Za-z0-9+/=._\-]+/gi, "$1 [hidden]");
}

/**
 * Every source. By default the API sources come from their stored copy (one small
 * query; an API is asked only when it has none yet). `fresh` asks every API now,
 * in parallel, and stores the answers: the Refresh link and the refresh cron.
 */
export async function loadEarnings(fresh = false): Promise<SourceResult[]> {
  const stored = await readStored<SourceResult>(STORED_SOURCES);
  return Promise.all(SOURCE_KEYS.map((k) => loadOne(k, fresh, stored)));
}

/** A stored answer the refresh cron should have replaced by now. */
export function overdueDetail(fetchedAt: number, now = Date.now()): string | undefined {
  if (!(now - fetchedAt > STORED_OVERDUE_MS)) return undefined;
  return `Not refreshed since ${new Date(fetchedAt).toISOString().slice(0, 16).replace("T", " ")} UTC: the earnings-refresh cron (every 3 hours) may have stopped.`;
}

/** For the ops monitor: which sources are set up and whether they answer. Names and status only. */
export async function earningsHealth(): Promise<{ key: EarningsSourceKey; status: SourceResult["status"]; detail?: string }[]> {
  const all = await loadEarnings(false);
  return all.map((s) => {
    const overdue = s.status === "ok" && isStored(s.key) ? overdueDetail(s.fetchedAt) : undefined;
    if (overdue) return { key: s.key, status: "error" as const, detail: overdue };
    return { key: s.key, status: s.status, detail: s.status === "error" ? s.detail : undefined };
  });
}

/** Drop the memo for one typed-in source (after a manual entry changes). */
export function forgetEarnings(key: EarningsSourceKey): void {
  memo.delete(key);
}
