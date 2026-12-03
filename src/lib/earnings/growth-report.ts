import { formatMoney } from "../format";
import { addDays, SOURCE_LABELS, tagGroup, toDisplay, type DayAmount, type SourceResult, type TagDay } from "./core";
import { siteLedger, type ProjectCharge, type SiteRow } from "./sites";

// THE WEEKLY GROWTH REPORT (2026-10-30, owner: "I want significant jumps to our
// affiliate link revenue … it's not growing these past week"). DECISIONS.md,
// "A private weekly growth report for the growth review".
//
// The Monday digest answers "how much, 7 and 30 days". A growth review needs
// "which site, placement and market moved, week over week", so this breaks the
// eBay and TCGplayer tags (rc-us-card_pinned, gundam-au-card-ebay-strip …) into
// site, market and placement, for the last four whole weeks, plus our own
// outbound click counts so earnings per click can be read.
//
// Private, like the digest: the route mails it to a fixed business inbox
// (lib/ops/owner.ts growthReportEmail) and returns only ok. No amount reaches a
// log, the response or the repository.
//
// PURE: the route loads the sources and click counts; this only formats them.

const DISPLAY = "AUD";
export const WEEKS = 4;

export interface Week {
  start: string;
  end: string;
}

/** The last `n` whole 7-day weeks ending the day before `today`, oldest first (eBay's report lags a day). */
export function reportWeeks(today: string, n = WEEKS): Week[] {
  const out: Week[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const end = addDays(today, -1 - 7 * i);
    out.push({ start: addDays(end, -6), end });
  }
  return out;
}

function weekIndex(day: string, weeks: readonly Week[]): number {
  return weeks.findIndex((w) => day >= w.start && day <= w.end);
}

/** site / market / placement from a tag: `rc-us-card_pinned-xyz` -> rc, us, card_pinned. Only the third segment
 *  is the placement, so a product slug after it never splits one placement into hundreds of lines. */
export function tagParts(tag: string): { site: string; market: string; placement: string } {
  const t = tag.trim().toLowerCase();
  if (!t) return { site: "(no tag)", market: "?", placement: "?" };
  const [, market = "?", placement = "(none)"] = t.split("-");
  return { site: tagGroup(t).key, market, placement };
}

export interface Line {
  label: string;
  weeks: number[]; // cents per week, oldest first
  sales: number; // in the last week
}

function addTo(map: Map<string, Line>, label: string, wi: number, cents: number, sales: number, n: number, last: boolean) {
  const l = map.get(label) ?? { label, weeks: Array(n).fill(0), sales: 0 };
  l.weeks[wi] += cents;
  if (last) l.sales += sales;
  map.set(label, l);
}

const byLatest = (a: Line, b: Line) => b.weeks[b.weeks.length - 1] - a.weeks[a.weeks.length - 1] || b.weeks.reduce((x, y) => x + y, 0) - a.weeks.reduce((x, y) => x + y, 0);

export interface GrowthReport {
  weeks: Week[];
  sources: Line[];
  bySite: Line[];
  byPlacement: Line[];
  byMarket: Line[];
  clicks: { group: string; weeks: number[] }[];
  off: string[];
  /** Word of mouth per site (2026-11-02): share taps and visits shared links brought, per week; null when not connected. */
  wordOfMouth: { site: string; shares: number[]; visits: number[] }[] | null;
  /** Per site, last week and all four weeks: earned, Vercel cost, net (2026-10-30). */
  sites: { lastWeek: SiteRow[]; fourWeeks: SiteRow[]; vercelConnected: boolean };
}

/** Costs for the per-site table: Vercel per project (null when not connected) and every other cost line's days. */
export interface ReportCosts {
  vercel: ProjectCharge[] | null;
  other: DayAmount[];
}

/** One site's share days, as lib/analytics/vercel.ts loadShareCounts returns them. */
export interface ShareSite {
  label: string;
  days: { day: string; shares: number; visits: number }[];
}

export function buildGrowthReport(
  sources: readonly SourceResult[],
  clicks: Map<string, Partial<Record<string, number>>>,
  today: string,
  costs: ReportCosts = { vercel: null, other: [] },
  shares: readonly ShareSite[] | null = null,
): GrowthReport {
  const weeks = reportWeeks(today);
  const n = weeks.length;
  const src = new Map<string, Line>();
  for (const s of sources) {
    if (s.status === "not-configured" && !s.days.length) continue;
    const label = `${SOURCE_LABELS[s.key]}${s.status === "error" ? " (not answering)" : ""}`;
    src.set(label, { label, weeks: Array(n).fill(0), sales: 0 });
    for (const d of s.days) {
      const wi = weekIndex(d.day, weeks);
      if (wi >= 0) addTo(src, label, wi, toDisplay(d.cents, d.currency, DISPLAY), 0, n, false);
    }
  }
  const site = new Map<string, Line>();
  const place = new Map<string, Line>();
  const market = new Map<string, Line>();
  for (const key of ["ebay", "tcgplayer", "amazon"] as const) {
    const net = key === "ebay" ? "eBay" : key === "amazon" ? "Amazon" : "TCGplayer";
    for (const r of sources.find((s) => s.key === key)?.tags ?? ([] as TagDay[])) {
      const wi = weekIndex(r.day, weeks);
      if (wi < 0) continue;
      const cents = toDisplay(r.cents, r.currency, DISPLAY);
      const p = tagParts(r.tag);
      const last = wi === n - 1;
      addTo(site, `${p.site} · ${net}`, wi, cents, r.sales, n, last);
      addTo(place, `${p.site} · ${p.placement} · ${net}`, wi, cents, r.sales, n, last);
      addTo(market, `${p.site} · ${p.market}`, wi, cents, r.sales, n, last);
    }
  }
  const clickLines = (["ebay", "tcgplayer", "amazon", "store", "checkout"] as const).map((group) => ({
    group,
    weeks: weeks.map((w) => {
      let c = 0;
      for (let d = w.start; d <= w.end; d = addDays(d, 1)) c += clicks.get(d)?.[group] ?? 0;
      return c;
    }),
  }));
  return {
    weeks,
    sources: [...src.values()].sort(byLatest),
    bySite: [...site.values()].sort(byLatest),
    byPlacement: [...place.values()].sort(byLatest).slice(0, 25),
    byMarket: [...market.values()].sort(byLatest).slice(0, 15),
    clicks: clickLines,
    off: sources.filter((s) => s.status === "not-configured" && !s.days.length).map((s) => SOURCE_LABELS[s.key]),
    wordOfMouth: shares
      ? shares
          .map((x) => {
            const sh = Array(n).fill(0) as number[];
            const vi = Array(n).fill(0) as number[];
            for (const d of x.days) {
              const wi = weekIndex(d.day, weeks);
              if (wi < 0) continue;
              sh[wi] += d.shares;
              vi[wi] += d.visits;
            }
            return { site: x.label, shares: sh, visits: vi };
          })
          .filter((x) => x.shares.some(Boolean) || x.visits.some(Boolean))
          .sort((a, b) => b.visits[n - 1] - a.visits[n - 1] || b.shares[n - 1] - a.shares[n - 1] || a.site.localeCompare(b.site))
      : null,
    sites: {
      lastWeek: siteLedger(sources, costs.vercel ?? [], costs.other, weeks[n - 1].start, weeks[n - 1].end, DISPLAY),
      fourWeeks: siteLedger(sources, costs.vercel ?? [], costs.other, weeks[0].start, weeks[n - 1].end, DISPLAY),
      vercelConnected: costs.vercel !== null,
    },
  };
}

function change(weeks: readonly number[]): string {
  const [prev, cur] = weeks.slice(-2);
  if (!prev) return cur ? "new" : "";
  const pct = Math.round(((cur - prev) / prev) * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

/** Plain text, one table per section: easy to read in a mail client and easy for the growth review to parse. */
/**
 * Two-week averages, so one lumpy week (a few huge TCGplayer orders) cannot read as a slowdown or a
 * surge on its own (owner asked 2026-11-16: "are we slowing down?"). Needs four whole weeks.
 */
export function trendLine(totals: readonly number[], money: (c: number) => string): string {
  if (totals.length < 4) return "";
  const avg = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const prev = avg(totals.slice(-4, -2));
  const cur = avg(totals.slice(-2));
  const pct = prev > 0 ? ` (${cur >= prev ? "+" : ""}${Math.round(((cur - prev) / prev) * 100)}%)` : "";
  return `TREND, average of 2 weeks: ${money(Math.round(prev))} then ${money(Math.round(cur))}${pct}. Judge growth on this, not on one week.`;
}

export function growthReportText(r: GrowthReport): string {
  const money = (c: number) => formatMoney(c, DISPLAY);
  const head = `Weeks (Sydney days): ${r.weeks.map((w, i) => `W${i + 1} ${w.start}..${w.end}`).join(", ")}. Amounts in AUD incl. pending; last column is W${r.weeks.length} vs W${r.weeks.length - 1}.`;
  const table = (title: string, lines: readonly Line[], sales: boolean) =>
    [
      title,
      ...(lines.length ? lines.map((l) => `  ${l.label}: ${l.weeks.map(money).join(" | ")}${sales ? ` (${l.sales} sales last week)` : ""} ${change(l.weeks)}`.trimEnd()) : ["  (nothing)"]),
    ].join("\n");
  const totals = r.weeks.map((_, i) => r.sources.reduce((n, l) => n + l.weeks[i], 0));
  return [
    "GROWTH REPORT",
    head,
    `TOTAL: ${totals.map(money).join(" | ")} ${change(totals)}`.trimEnd(),
    trendLine(totals, money),
    table("BY SOURCE", r.sources, false),
    siteTable(r, money),
    table("AFFILIATE BY SITE", r.bySite, true),
    table("TOP PLACEMENTS (site · placement · network)", r.byPlacement, true),
    table("TOP MARKETS (site · market)", r.byMarket, true),
    wordOfMouthTable(r),
    ["RIFTCOMPARE OUTBOUND CLICKS (our /api/click counters)", ...r.clicks.map((c) => `  ${c.group}: ${c.weeks.join(" | ")} ${change(c.weeks)}`.trimEnd())].join("\n"),
    ...(r.off.length ? [`Not connected: ${r.off.join(", ")}.`] : []),
  ].join("\n\n");
}

/** Share taps and the visits shared links (utm_source=share) brought, per site and week (Vercel events). */
function wordOfMouthTable(r: GrowthReport): string {
  const title = "WORD OF MOUTH (share taps / visits from shared links, Vercel share + share_visit events)";
  if (!r.wordOfMouth) return `${title}\n  Not connected (VERCEL_ANALYTICS_TOKEN + VERCEL_TEAM_ID).`;
  const total = r.weeks.map((_, i) => r.wordOfMouth!.reduce((a, x) => a + x.visits[i], 0));
  return [
    title,
    ...(r.wordOfMouth.length
      ? r.wordOfMouth.map((x) => `  ${x.site}: ${x.shares.map((s, i) => `${s}/${x.visits[i]}`).join(" | ")} ${change(x.visits)}`.trimEnd())
      : ["  (no shares yet)"]),
    `  All sites, visits: ${total.join(" | ")} ${change(total)}`.trimEnd(),
  ].join("\n");
}

/** Each site's earned / Vercel / net, last week then the four weeks, losers visible (every site is listed). */
function siteTable(r: GrowthReport, money: (c: number) => string): string {
  const four = new Map(r.sites.fourWeeks.map((x) => [x.key, x]));
  const lines = r.sites.lastWeek
    .filter((x) => x.key !== "" || x.earned || four.get(x.key)?.earned)
    .map((x) => {
      const f = four.get(x.key)!;
      const cell = (y: SiteRow) => `${money(y.earned)} - ${money(y.vercel + y.other)} = ${money(y.net)}`;
      return `  ${x.label}: last week ${cell(x)} | 4 weeks ${cell(f)}`;
    });
  return [
    "COST AND EARNINGS BY SITE (earned - Vercel cost = net; the shared row carries the Vercel plan, AI and hand-entered costs)",
    ...lines,
    ...(r.sites.vercelConnected ? [] : ["  Vercel per project is not connected (VERCEL_BILLING_TOKEN + VERCEL_TEAM_ID), so site costs read 0."]),
  ].join("\n");
}

export function growthReportHtml(text: string): string {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<pre style="font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap">${esc}</pre>`;
}
