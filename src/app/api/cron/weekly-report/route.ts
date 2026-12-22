import { NextResponse } from "next/server";
import { sendEmail, sendEmailBrevo, isBrevoEnabled, getLastEmailError } from "@/lib/email";
import { growthReportEmail, ownerEmail } from "@/lib/ops/owner";
import { prisma } from "@/lib/db";
import { liveRoute } from "@/lib/public-data/live-route";
import { loadEarnings } from "@/lib/earnings/sources";
import { loadCosts } from "@/lib/earnings/costs";
import { addDays, dayIn } from "@/lib/earnings/core";
import { EARNINGS_UNAVAILABLE, earningsDigest } from "@/lib/earnings/digest";
import { buildGrowthReport, growthReportText, WEEKS } from "@/lib/earnings/growth-report";
import { readStored } from "@/lib/earnings/stored";
import { AMAZON_PRODUCT_KEYS, allItems, sellingReportText } from "@/lib/earnings/top-items";
import { loadTopClicks } from "@/lib/earnings/top-clicks";
import type { AmazonStoredProducts } from "@/lib/earnings/amazon";
import { readClickCounts } from "@/lib/click-counter";
import { getLatestReport } from "@/lib/ops/snapshot";
import { loadHq } from "@/lib/hq/load";
import { earningsTrend, visitorsWeek } from "@/lib/hq/trends";
import { buildWeeklyEmail, buyClicksBySite } from "@/lib/hq/weekly-email";
import { buildScoreboard, focusGoogleClicks } from "@/lib/hq/scoreboard";
import { bingLines, bingSubmitLines, loadBing, loadBingSubmit } from "@/lib/hq/bing";
import { aiReadLines, loadAiReads } from "@/lib/hq/ai-reads";
import { loadBuyClickCounts } from "@/lib/analytics/vercel";
import { aiReferralLines, loadAiReferrals } from "@/lib/analytics/ai-referrals";
import { loadNetworkClicks } from "@/lib/analytics/click-networks";
import { loadUnpaidStores } from "@/lib/analytics/unpaid-stores";
import { loadReportedClicks, reportedClicksText } from "@/lib/earnings/network-clicks";
import { loadAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { loadSisterSignups, signupLines } from "@/lib/sister-alerts/report";
import { loadSearchTest, searchTestInput } from "@/lib/earnings/search-test";
import { abTestLines, loadAbTest } from "@/lib/earnings/ab-test";
import { experimentLines, loadExperiments } from "@/lib/earnings/experiments";
import { loadPlacements, placementLines } from "@/lib/earnings/placements";
import { amazonGapLine } from "@/lib/earnings/amazon";
import { loadSignals, signalLines } from "@/lib/analytics/signals";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST → THE ONE MONDAY REPORT (lib/hq/weekly-email.ts): Empire HQ's rows, the
// owner's open steps, RiftCompare's flagged checks, the money section and the
// growth review's detail, to the owner and the business inbox the growth review
// reads. Called by the ops monitor's Sunday-evening (Monday Sydney) run, which falls
// back to its own plain digest if this fails. It replaces the weekly digest and the
// separate growth report email (DECISIONS.md, "Empire HQ and the one Monday report").
// The caller's logs are public: the response says only whether it was sent.
// Needs CRON_SECRET, fails closed; recipients are fixed on the server.
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

const within = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

async function send(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (await sendEmail(to, subject, html, { text })) return true;
  return isBrevoEnabled() && (await sendEmailBrevo(to, subject, html, { text }));
}

async function handlePOST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const origin = new URL(req.url).origin;
  const today = dayIn(Date.now());
  const weekFrom = addDays(today, -7);
  const weekTo = addDays(today, -1);
  const [hq, report, sources, costs, clicks, buy, nets, searchTest, bing, bingSubmit, signups, abTest, reported, xp, ai, aiReads, place, signals] = await Promise.all([
    loadHq(true),
    getLatestReport(),
    within(loadEarnings(false), 25_000, null),
    within(loadCosts(false), 25_000, null),
    within(readClickCounts(addDays(today, -7 * WEEKS - 1)), 10_000, new Map()),
    within(loadBuyClickCounts(addDays(today, -14), weekTo), 20_000, null),
    within(loadNetworkClicks(weekFrom, weekTo), 30_000, null),
    within(loadSearchTest(), 10_000, null),
    within(loadBing(), 10_000, null),
    within(loadBingSubmit(), 10_000, null),
    within(loadSisterSignups(prisma), 10_000, null),
    within(loadAbTest(), 10_000, null),
    within(loadReportedClicks(), 10_000, null),
    within(loadExperiments(), 10_000, null),
    within(loadAiReferrals(), 30_000, null),
    within(loadAiReads(), 10_000, []),
    within(loadPlacements(), 10_000, null),
    within(loadSignals(), 10_000, null),
  ]);
  // Top unpaid stores per site, after the network read (its 7-day answers are shared; only the 30-day window is new calls).
  const unpaid = nets?.status === "ok" ? await within(loadUnpaidStores(nets.unpaidByProject ?? []).then((u) => (u.status === "ok" ? u.sites : null)), 40_000, null) : null;
  const money = sources && costs ? earningsDigest(sources, costs, today, `${origin}/admin/earnings`, reported) : EARNINGS_UNAVAILABLE;
  const vercel = costs?.find((c) => c.key === "vercel");
  const growthDetail = sources
    ? growthReportText(
        buildGrowthReport(sources, clicks, today, {
          vercel: vercel?.status === "ok" ? vercel.projects ?? [] : null,
          other: (costs ?? []).filter((c) => c.key !== "vercel").flatMap((c) => c.days),
        }),
      )
    : null;
  // What's selling (lib/earnings/top-items.ts), under the growth detail. Never fails the report.
  const selling = sources
    ? await Promise.all([readStored<AmazonStoredProducts>(AMAZON_PRODUCT_KEYS), loadTopClicks()])
        .then(([amazon, top]) => sellingReportText(allItems(sources, [...amazon.values()]), top, today))
        .catch(() => null)
    : null;
  const trackedAmazon = sources ? await loadAmazonClicks().catch(() => null) : null;
  const reportedText = sources ? reportedClicksText(sources, reported, trackedAmazon?.sites, today) : null;
  const growthParts = [growthDetail, reportedText, selling].filter(Boolean);
  const growthText = growthDetail ? growthParts.join("\n\n") : growthDetail;
  // The Monday traffic scoreboard (lib/hq/scoreboard.ts): this week's real visitors and focus-site Google clicks
  // against the traffic-first plan's checkpoint. Reddit and Instagram have no source wired yet, so they say so.
  const weekVisitors = buy?.status === "ok" ? visitorsWeek(buy.sites, today).last7 : null;
  const scoreboard = buildScoreboard({ today, visitors: weekVisitors, googleClicks: focusGoogleClicks(hq.rows) });
  const mail = buildWeeklyEmail({ scoreboard, hq, riftChecks: report?.results ?? [], money, growthText, siteUrl: origin, today, buyClicks: buy?.status === "ok" ? buyClicksBySite(buy.sites, weekFrom, weekTo) : null, trends: sources ? { visitors: visitorsWeek(buy?.status === "ok" ? buy.sites : [], today), earnings: earningsTrend(sources, today) } : null, networks: nets?.status === "ok" ? nets.sites : null, unpaid, search: searchTestInput(searchTest, sources, today), abTests: abTestLines(abTest, today), experiments: experimentLines(xp, today), placements: placementLines(place, today), signals: signalLines(signals), amazonGap: amazonGapLine(sources?.find((s) => s.key === "amazon")?.throughBy, weekTo, nets?.status === "ok" ? [...nets.sites.values()].reduce((a, s) => a + s.amazon, 0) : null), ai: ai?.status === "ok" ? aiReferralLines(ai.sites) : [], aiReads: aiReadLines(aiReads, new Date()), bing: bingLines(bing), bingSubmit: bingSubmitLines(bingSubmit), signups: signupLines(signups) });

  const recipients = [...new Set([ownerEmail(), growthReportEmail()])];
  let sent = 0;
  for (const to of recipients) if (await send(to, mail.subject, mail.html, mail.text)) sent++;
  if (!sent) return NextResponse.json({ ok: false, error: getLastEmailError() ?? "no mail provider accepted it" }, { status: 502 });
  return NextResponse.json({ ok: true, sent, of: recipients.length });
}

export const POST = liveRoute(handlePOST);
