import { prisma } from "./db";
import { COUNTRIES, type Country } from "./country";
import { formatMoney } from "./format";
import { cardHref } from "./card-url";
import { SITE_URL } from "./site";
import { isPremium } from "./premium";
import { defaultTcgBuyKeys, getArbitrageVsTcgplayer, type ArbItem } from "./arbitrage";
import { emailShell, escapeHtml, sendEmail } from "./email";
import {
  dealAlertSendsOpen,
  dealAlertSummary,
  matchDeals,
  nextSentIds,
  parseSentIds,
  sentTooRecently,
} from "./deal-alerts";

// The deal-alert run (rules in lib/deal-alerts.ts). Called by /api/cron/deal-alerts after each price import
// (refresh-prices.yml). One ranked deal list per market (the Deal Finder's own self-cached loader, the market's
// default store set), then one email per member with new matches, at most one a day. Before
// DEAL_ALERT_SENDS_FROM, or with dryRun, it only counts.

export interface DealAlertRunSummary {
  alerts: number;
  premium: number;
  matched: number;
  sent: number;
  failed: number;
  skippedRecent: number;
  dry: boolean;
}

const DEALS_PER_MARKET = 300;

export async function runDealAlerts(opts: { dryRun?: boolean; now?: number } = {}): Promise<DealAlertRunSummary> {
  const now = opts.now ?? Date.now();
  const dry = !!opts.dryRun || !dealAlertSendsOpen(now);
  const summary: DealAlertRunSummary = { alerts: 0, premium: 0, matched: 0, sent: 0, failed: 0, skippedRecent: 0, dry };
  // The ops monitor's freshness stamp (lib/ops/checks.ts "Deal alerts"), written on every run, dry or not.
  await prisma.counter
    .upsert({ where: { key: "deal-alerts:last-run" }, update: { value: Math.floor(now / 1000) }, create: { key: "deal-alerts:last-run", value: Math.floor(now / 1000) } })
    .catch(() => null);

  const rows = await prisma.dealAlert.findMany({
    where: { active: true },
    select: { id: true, userId: true, market: true, minPct: true, maxCents: true, sentIds: true, lastSentAt: true, unsubToken: true },
    take: 2000,
  });
  summary.alerts = rows.length;
  if (!rows.length) return summary;

  const users = await prisma.user.findMany({
    where: { id: { in: rows.map((r) => r.userId) } },
    select: { id: true, email: true, premiumUntil: true, isAdmin: true, premiumTier: true, premiumTierFloor: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  const muted = new Set(
    (await prisma.alertMute.findMany({ where: { email: { in: users.map((u) => u.email).filter(Boolean) as string[] } }, select: { email: true } })).map(
      (m) => m.email,
    ),
  );

  const dealsByMarket = new Map<string, ArbItem[]>();
  for (const row of rows) {
    const user = byId.get(row.userId);
    if (!user?.email || !isPremium(user) || muted.has(user.email)) continue;
    summary.premium++;
    if (sentTooRecently(row.lastSentAt, now)) {
      summary.skippedRecent++;
      continue;
    }
    const market = (row.market in COUNTRIES ? row.market : "US") as Country;
    let deals = dealsByMarket.get(market);
    if (!deals) {
      const page = await getArbitrageVsTcgplayer(market, { buy: defaultTcgBuyKeys(market), sort: "saving", page: 1, pageSize: DEALS_PER_MARKET });
      deals = page.items;
      dealsByMarket.set(market, deals);
    }
    const filter = { market, minPct: row.minPct, maxCents: row.maxCents };
    const picks = matchDeals(
      deals.map((d) => ({ ...d, cardId: d.card.id })),
      filter,
      parseSentIds(row.sentIds),
    );
    if (!picks.length) continue;
    summary.matched++;
    if (dry) continue;

    const currency = COUNTRIES[market].currency;
    const money = (c: number) => formatMoney(c, currency);
    const stopUrl = `${SITE_URL}/alerts/deals/stop?t=${encodeURIComponent(row.unsubToken)}`;
    const heading = picks.length === 1 ? "1 new deal matches your alert" : `${picks.length} new deals match your alert`;
    const inner =
      `<tr><td style="padding:4px 32px 10px;font-size:14px;color:#9aa4b2">${escapeHtml(dealAlertSummary(filter, money))} · ${escapeHtml(COUNTRIES[market].place)}</td></tr>` +
      picks
        .map(
          (p) =>
            `<tr><td style="padding:6px 32px;font-size:15px;line-height:1.5;color:#d6dbe3"><a href="${escapeHtml(SITE_URL + cardHref(p.card))}" style="color:#ffffff;font-weight:700;text-decoration:none">${escapeHtml(p.card.name)}</a><br>${escapeHtml(money(p.buyCents))} at ${escapeHtml(p.buyStoreName)} · ${p.belowPct}% under ${escapeHtml(money(p.marketCents))} market</td></tr>`,
        )
        .join("") +
      `<tr><td style="padding:14px 32px 8px"><a href="${SITE_URL}/tools/deal-finder" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-size:15px;font-weight:700;text-decoration:none;padding:10px 18px;border-radius:10px">Open the Deal Finder</a></td></tr>`;
    const footer = `<tr><td style="padding:18px 32px 26px;font-size:12px;line-height:1.5;color:#7d8796">You saved this Premium deal alert on RiftCompare. At most one email a day. Prices are from today's import; check the store before you buy. <a href="${escapeHtml(stopUrl)}" style="color:#9aa4b2">Stop deal alerts</a></td></tr>`;
    const text = [
      heading,
      dealAlertSummary(filter, money),
      "",
      ...picks.map((p) => `${p.card.name}: ${money(p.buyCents)} at ${p.buyStoreName}, ${p.belowPct}% under market. ${SITE_URL}${cardHref(p.card)}`),
      "",
      `Stop deal alerts: ${stopUrl}`,
    ].join("\n");
    const ok = await sendEmail(user.email, heading, emailShell(escapeHtml(heading), inner, footer, `${picks[0].card.name} ${picks[0].belowPct}% under market`), {
      text,
      headers: { "List-Unsubscribe": `<${SITE_URL}/api/deal-alert/stop?t=${encodeURIComponent(row.unsubToken)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    if (!ok) {
      summary.failed++;
      continue;
    }
    summary.sent++;
    await prisma.dealAlert.update({
      where: { id: row.id },
      data: { lastSentAt: new Date(now), sentIds: nextSentIds(row.sentIds, picks.map((p) => p.cardId)) },
    });
  }
  return summary;
}
