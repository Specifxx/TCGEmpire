import { NextResponse } from "next/server";
import { sendEmail, sendEmailBrevo, isBrevoEnabled, getLastEmailError } from "@/lib/email";
import { growthReportEmail } from "@/lib/ops/owner";
import { liveRoute } from "@/lib/public-data/live-route";
import { loadEarnings } from "@/lib/earnings/sources";
import { loadCosts } from "@/lib/earnings/costs";
import { addDays, dayIn } from "@/lib/earnings/core";
import { readClickCounts } from "@/lib/click-counter";
import { loadShareCounts } from "@/lib/analytics/vercel";
import { buildGrowthReport, growthReportHtml, growthReportText, WEEKS } from "@/lib/earnings/growth-report";
import { prisma } from "@/lib/db";
import { stripeEnabled } from "@/lib/stripe";
import { computeSubscriptionMetrics, fetchAllSubscriptions } from "@/lib/subscription-metrics";
import { premiumReportSection } from "@/lib/premium-report";
import { readStored } from "@/lib/earnings/stored";
import { loadReportedClicks, reportedClicksText } from "@/lib/earnings/network-clicks";
import { loadAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { AMAZON_PRODUCT_KEYS, allItems, sellingReportText } from "@/lib/earnings/top-items";
import { loadTopClicks } from "@/lib/earnings/top-clicks";
import type { AmazonStoredProducts } from "@/lib/earnings/amazon";
import { loadSignals, signalLines, signalProblems } from "@/lib/analytics/signals";
import { experimentLines, loadExperiments } from "@/lib/earnings/experiments";

// WHAT THE DATA SAYS and the A/B PROGRAMME (lib/analytics/signals.ts, lib/earnings/experiments.ts): the weekly data loop's list.
// It used to ride the Monday email, which has been off since 27 Dec 2026 (owner: no emails). Read from the stored
// copies only, never from Vercel. Never fails the report, and says so when a copy is missing or old.
async function loopSections(today: string): Promise<string> {
  const read = async (title: string, lines: () => Promise<string[]>) => {
    const got = await lines().catch(() => ["Could not be read this time."]);
    return `${title}\n${(got.length ? got : ["Nothing stored yet."]).join("\n")}`;
  };
  return (
    await Promise.all([
      read("WHAT THE DATA SAYS, WHAT WE CHANGE", async () => {
        const signals = await loadSignals();
        return [...signalProblems(signals, Date.now()).map((p) => `Problem: ${p}.`), ...signalLines(signals)];
      }),
      read("A/B PROGRAMME", async () => experimentLines(await loadExperiments(), today)),
    ])
  ).join("\n\n");
}

// WHAT'S SELLING (lib/earnings/top-items.ts): the top products and sets sold, then the most-clicked items. Never fails the report.
async function sellingSection(sources: Awaited<ReturnType<typeof loadEarnings>>, today: string): Promise<string> {
  try {
    const [amazon, clicks] = await Promise.all([readStored<AmazonStoredProducts>(AMAZON_PRODUCT_KEYS), loadTopClicks().catch(() => null)]);
    return sellingReportText(allItems(sources, [...amazon.values()]), clicks, today);
  } catch {
    return "WHAT'S SELLING: could not be read this time.";
  }
}

// NETWORK-REPORTED CLICKS (lib/earnings/network-clicks.ts): the networks' own click counts beside revenue, with
// conversion, earnings per click and the reconciliation against our tracked buy clicks. Never fails the report.
async function reportedClicksSection(sources: Awaited<ReturnType<typeof loadEarnings>>, today: string): Promise<string> {
  try {
    const [read, tracked] = await Promise.all([loadReportedClicks(), loadAmazonClicks().catch(() => null)]);
    return reportedClicksText(sources, read, tracked?.sites, today);
  } catch {
    return "NETWORK-REPORTED CLICKS: could not be read this time.";
  }
}

// The PREMIUM section (lib/premium-report.ts): Stripe counts and the entitled-account count. Never fails the report.
async function premiumSection(): Promise<string> {
  if (!stripeEnabled()) return premiumReportSection(null);
  try {
    const [{ rows, capped }, entitled] = await Promise.all([
      fetchAllSubscriptions(),
      prisma.user.count({ where: { premiumUntil: { gt: new Date() } } }).catch(() => null),
    ]);
    return premiumReportSection(computeSubscriptionMetrics(rows, Date.now()), { entitled, capped });
  } catch {
    return premiumReportSection(null, { entitled: null, error: true });
  }
}

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST → one email with the weekly growth report (lib/earnings/growth-report.ts)
// to the fixed business inbox (lib/ops/owner.ts growthReportEmail). Called by
// .github/workflows/growth-report.yml, whose logs are public: the response says
// only whether it was sent, never an amount. Needs CRON_SECRET, fails closed.
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handlePOST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const today = dayIn(Date.now());
  const [sources, clicks, costs, shares, premium] = await Promise.all([
    loadEarnings(true),
    readClickCounts(addDays(today, -7 * WEEKS - 1)).catch(() => new Map()),
    loadCosts(true).catch(() => []),
    loadShareCounts(addDays(today, -7 * WEEKS - 1), today).catch(() => null),
    premiumSection(),
  ]);
  const vercel = costs.find((c) => c.key === "vercel");
  const text = `${growthReportText(
    buildGrowthReport(sources, clicks, today, {
      vercel: vercel?.status === "ok" ? vercel.projects ?? [] : null,
      other: costs.filter((c) => c.key !== "vercel").flatMap((c) => c.days),
    }, shares?.status === "ok" ? shares.sites : null),
  )}\n\n${await reportedClicksSection(sources, today)}\n\n${await sellingSection(sources, today)}\n\n${await loopSections(today)}\n\n${premium}`;
  const subject = `Growth report ${today}`;
  const to = growthReportEmail();
  if (await sendEmail(to, subject, growthReportHtml(text), { text })) return NextResponse.json({ ok: true, via: "resend" });
  if (isBrevoEnabled() && (await sendEmailBrevo(to, subject, growthReportHtml(text), { text }))) return NextResponse.json({ ok: true, via: "brevo" });
  return NextResponse.json({ ok: false, error: getLastEmailError() ?? "no mail provider accepted it" }, { status: 502 });
}

export const POST = liveRoute(handlePOST);
