// One-off "Last week to order for Christmas" email to registered accounts (Bill, 2026-12-14: "position our sites with a
// good draw in strategy for last minute christmas gifts"; emailing users okayed 2026-12-05; go-ahead relayed 2026-12-13).
//
// CONTENT is real and dated: the carriers' own last send dates (lib/xmas-delivery.ts, never a delivery promise) and the
// cheapest in-stock independent store per market for five gifts, read from TCG Prices' public store data on
// 2026-12-15 16:50 UTC (XMAS_PICKS below). Prices move, so the email states the read date and points at the live pages.
// AUDIENCE (xmasAudience, pure): registered accounts, not admins or seed personas, not opted out of announcements or the
// account digest, deduped by lowercased email, ordered by the nearest carrier deadline (US, UK, AU, CA). SG and EU
// accounts are skipped: no carrier dates and no store read for them here.
// IDEMPOTENT through a Counter row per user, `xmaslw:<userId>`, written only after a successful send. Dry run unless
// ?dry=0. Batches of at most 300 (Brevo's free tier allows 300 a day). Nothing sends after 22 Dec 2026 00:00 UTC.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { isSeedEmail } from "./premium";
import { announcementUnsubUrls } from "./premium-offer";
import { normalizeCountry, type Country } from "./country";
import { SITE_URL } from "./site";
import { escapeHtml, getLastEmailError, isBrevoEnabled, sendXmasLastWeekEmail } from "./email";
import { TCGPLAYER_GIFT_CARD_URL, XMAS_SEND_DATES, shortDay } from "./xmas-delivery";
import { impactUrl } from "./affiliate";

export const XMAS_EMAIL_CAMPAIGN = "xmas-last-week";
export const XMAS_EMAIL_MAX_BATCH = 300;
export const XMAS_EMAIL_DEFAULT_BATCH = 280;
export const XMAS_EMAIL_ENDS = Date.UTC(2026, 11, 22);
export const XMAS_PRICES_READ = "15 Dec";

export type XmasMarket = "US" | "UK" | "AU" | "CA";
export const XMAS_MARKET_ORDER: XmasMarket[] = ["US", "UK", "AU", "CA"];

export interface XmasPick {
  name: string;
  price: string;
  store: string;
  stores: number;
}

// Cheapest in-stock independent store, its own currency, and how many stores had it in stock (tcgcompare data/public,
// read 2026-12-15T16:50Z). Riftbound first: this is Rift's audience.
export const XMAS_PICKS: Record<XmasMarket, XmasPick[]> = {
  US: [
    { name: "Riftbound Radiance Booster Display", price: "US$86.68", store: "Gamers Guild AZ", stores: 58 },
    { name: "Riftbound Radiance Vault Bundle", price: "US$25.99", store: "Mystic TCG", stores: 43 },
    { name: "Riftbound Radiance Showdown Decks (Evelynn vs Seraphine)", price: "US$12.99", store: "MetaGames.toys", stores: 60 },
    { name: "Pokémon 30th Celebration Elite Trainer Box", price: "US$100.00", store: "Loot Card Shop", stores: 65 },
    { name: "Pokémon 30th Celebration booster pack (stocking filler)", price: "US$7.99", store: "Derium's CCGs", stores: 32 },
  ],
  UK: [
    { name: "Riftbound Radiance Booster Display", price: "£75.00", store: "Roll N Play", stores: 9 },
    { name: "Riftbound Radiance Vault Bundle", price: "£24.95", store: "Roll N Play", stores: 9 },
    { name: "Riftbound Radiance Showdown Decks (Evelynn vs Seraphine)", price: "£18.00", store: "Mox in the Hole", stores: 17 },
    { name: "Pokémon 30th Celebration Elite Trainer Box", price: "£92.99", store: "Trainer's Haven", stores: 11 },
    { name: "Pokémon 30th Celebration booster pack (stocking filler)", price: "£7.49", store: "Double Sleeved", stores: 16 },
  ],
  AU: [
    { name: "Riftbound Radiance Booster Display", price: "A$174.95", store: "Grand J Games", stores: 12 },
    { name: "Riftbound Radiance Vault Bundle", price: "A$50.00", store: "Raptor Games", stores: 14 },
    { name: "Riftbound Radiance Showdown Decks (Evelynn vs Seraphine)", price: "A$44.99", store: "PokéBox", stores: 17 },
    { name: "Pokémon 30th Celebration Elite Trainer Box", price: "A$219.95", store: "Drop Store", stores: 18 },
    { name: "Pokémon 30th Celebration booster pack (stocking filler)", price: "A$17.00", store: "Troll Aus Melbourne", stores: 10 },
  ],
  CA: [
    { name: "Riftbound Radiance Booster Display", price: "C$119.99", store: "Abyss", stores: 47 },
    { name: "Riftbound Radiance Vault Bundle", price: "C$39.95", store: "401 Games", stores: 23 },
    { name: "Riftbound Radiance Showdown Decks (Evelynn vs Seraphine)", price: "C$26.21", store: "KanZenGames", stores: 51 },
    { name: "Pokémon 30th Celebration Elite Trainer Box", price: "C$139.00", store: "Cardera", stores: 73 },
    { name: "Pokémon 30th Celebration booster pack (stocking filler)", price: "C$11.99", store: "Boutique Hobby Expert", stores: 35 },
  ],
};

const UTM = `utm_source=email&utm_medium=email&utm_campaign=${XMAS_EMAIL_CAMPAIGN}`;

export function xmasGuideLinks(m: XmasMarket): { label: string; url: string }[] {
  const r = m.toLowerCase();
  return [
    { label: "Riftbound gift guide", url: `${SITE_URL}/blog/riftbound-gift-guide-2026?${UTM}` },
    { label: "Last-minute gifts for every card game", url: `https://tcgprices.app/blog/last-minute-trading-card-gifts-christmas-2026?${UTM}` },
    {
      label: "Pokémon gift guide",
      url: m === "AU" ? `https://dexcompare.io/au/guides/pokemon-tcg-gift-guide-australia?${UTM}` : `https://dexcompare.io/${r}/guides/pokemon-tcg-christmas-gift-guide?${UTM}`,
    },
    { label: "Magic gifts under 50", url: `https://mtgcompare.app/${r}/guides/magic-sealed-gifts-under-50?${UTM}` },
  ];
}

export function xmasMarketOf(preferredCountry: string | null | undefined): XmasMarket | null {
  const c: Country = normalizeCountry(preferredCountry);
  return (XMAS_MARKET_ORDER as string[]).includes(c) ? (c as XmasMarket) : null;
}

export interface XmasEmailContent {
  subject: string;
  heading: string;
  inner: string;
  text: string;
}

export function buildXmasEmail(m: XmasMarket, displayName: string): XmasEmailContent {
  const carrier = XMAS_SEND_DATES.find((c) => c.market === m)!;
  const first = displayName.includes("@") ? "" : (displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${first},` : "Hi there,";
  const dates = carrier.dates.map((d) => `${d.service} ${shortDay(d.date)}${d.note ? ` (${d.note})` : ""}`);
  const picks = XMAS_PICKS[m];
  const links = xmasGuideLinks(m);
  const giftCard = m === "US" ? impactUrl(TCGPLAYER_GIFT_CARD_URL, "rc-xmas-giftcard-email") : null;
  const p = (html: string, pad = "4px 32px 8px") => `<tr><td style="padding:${pad};font-size:14px;line-height:1.6;color:#b8c0cc">${html}</td></tr>`;
  const heading = "Last week to order card gifts for Christmas";
  const inner = [
    p(escapeHtml(greeting), "8px 32px 4px"),
    p(`${escapeHtml(carrier.carrier)}'s last recommended send dates for Christmas in ${escapeHtml(carrier.place)}: <strong>${dates.map(escapeHtml).join(" · ")}</strong>.${carrier.footnote ? ` ${escapeHtml(carrier.footnote)}` : ""} Shops usually need a day to pack, so ordering a day or two before is safer. These are the carrier's dates, not a promise from any store.`),
    p(`The cheapest in-stock store we found for five popular gifts (store prices read ${XMAS_PRICES_READ}; they change daily):`),
    p(`<ul style="margin:0;padding-left:18px">${picks.map((x) => `<li>${escapeHtml(x.name)}: <strong>${escapeHtml(x.price)}</strong> at ${escapeHtml(x.store)} (${x.stores} stores in stock)</li>`).join("")}</ul>`),
    p(`Too late to post? Buy from a game shop near you${giftCard ? `, or send a <a href="${giftCard}" style="color:#5fd393">TCGplayer digital gift card</a> (emailed, Ad)` : ""}.`),
    p(links.map((l) => `<a href="${l.url}" style="color:#5fd393">${escapeHtml(l.label)}</a>`).join(" · "), "4px 32px 24px"),
  ].join("\n");
  const text = [
    greeting,
    "",
    `${carrier.carrier}'s last recommended send dates for Christmas in ${carrier.place}: ${dates.join(" · ")}.${carrier.footnote ? ` ${carrier.footnote}` : ""} These are the carrier's dates, not a promise from any store.`,
    "",
    `Cheapest in-stock store for five popular gifts (prices read ${XMAS_PRICES_READ}):`,
    ...picks.map((x) => `- ${x.name}: ${x.price} at ${x.store} (${x.stores} stores in stock)`),
    "",
    `Too late to post? Buy from a game shop near you${giftCard ? `, or send a TCGplayer digital gift card (Ad): ${giftCard}` : ""}.`,
    "",
    ...links.map((l) => `${l.label}: ${l.url}`),
  ].join("\n");
  return { subject: "Last week to order card gifts for Christmas", heading, inner, text };
}

export function xmasCounterKey(userId: string): string {
  return `xmaslw:${userId}`;
}

export interface XmasUserRow {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  preferredCountry: string | null;
}

export function xmasAudience(
  rows: XmasUserRow[],
  sentKeys: Set<string>,
  optedOut: Set<string>,
): { registered: number; optedOut: number; alreadySent: number; otherMarket: number; pending: (XmasUserRow & { market: XmasMarket })[] } {
  const seen = new Set<string>();
  let opted = 0;
  let alreadySent = 0;
  let otherMarket = 0;
  const pending: (XmasUserRow & { market: XmasMarket })[] = [];
  for (const u of rows) {
    const key = u.email.trim().toLowerCase();
    if (!key || seen.has(key) || u.isAdmin || isSeedEmail(key)) continue;
    seen.add(key);
    if (optedOut.has(key)) {
      opted++;
      continue;
    }
    if (sentKeys.has(xmasCounterKey(u.id))) {
      alreadySent++;
      continue;
    }
    const market = xmasMarketOf(u.preferredCountry);
    if (!market) {
      otherMarket++;
      continue;
    }
    pending.push({ ...u, market });
  }
  pending.sort((a, b) => XMAS_MARKET_ORDER.indexOf(a.market) - XMAS_MARKET_ORDER.indexOf(b.market));
  return { registered: seen.size, optedOut: opted, alreadySent, otherMarket, pending };
}

export interface XmasEmailResult {
  ok: boolean;
  dryRun: boolean;
  error?: string;
  registered?: number;
  optedOut?: number;
  alreadySent?: number;
  otherMarket?: number;
  pending?: number;
  pendingByMarket?: Record<string, number>;
  sent?: number;
  failed?: number;
  remaining?: number;
  errors?: string[];
}

export async function runXmasLastWeek(opts: { dryRun: boolean; limit?: number; now?: number }): Promise<XmasEmailResult> {
  const { dryRun } = opts;
  const now = opts.now ?? Date.now();
  if (!dryRun && now >= XMAS_EMAIL_ENDS) return { ok: false, dryRun, error: "The Christmas send window closed on 22 Dec 2026" };
  if (!dryRun && !isBrevoEnabled()) return { ok: false, dryRun, error: "BREVO_API_KEY is not set in this environment, so nothing would send" };
  const limit = opts.limit && opts.limit > 0 ? Math.min(opts.limit, XMAS_EMAIL_MAX_BATCH) : XMAS_EMAIL_DEFAULT_BATCH;
  const [users, sentRows, annRows, digestRows] = await Promise.all([
    prisma.user.findMany({ select: { id: true, email: true, displayName: true, isAdmin: true, preferredCountry: true } }),
    prisma.counter.findMany({ where: { key: { startsWith: "xmaslw:" } }, select: { key: true } }),
    prisma.announcementOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
    prisma.userDigestOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
  ]);
  const optedOut = new Set([...annRows, ...digestRows].map((r) => r.email.trim().toLowerCase()));
  const a = xmasAudience(users, new Set(sentRows.map((r) => r.key)), optedOut);
  const pendingByMarket: Record<string, number> = {};
  for (const u of a.pending) pendingByMarket[u.market] = (pendingByMarket[u.market] ?? 0) + 1;
  const base = { ok: true, dryRun, registered: a.registered, optedOut: a.optedOut, alreadySent: a.alreadySent, otherMarket: a.otherMarket, pending: a.pending.length, pendingByMarket };
  if (dryRun) return { ...base, sent: 0, failed: 0, remaining: a.pending.length };

  let sent = 0;
  let failed = 0;
  const errors = new Set<string>();
  for (const u of a.pending.slice(0, limit)) {
    const key = u.email.trim().toLowerCase();
    const token = await prisma.announcementOptOut
      .upsert({ where: { email: key }, create: { email: key, token: randomUUID() }, update: {} })
      .then((r) => r.token)
      .catch(() => null);
    if (!token) {
      failed++;
      if (errors.size < 5) errors.add("opt-out row could not be written");
      continue;
    }
    const c = buildXmasEmail(u.market, u.displayName);
    const ok = await sendXmasLastWeekEmail(u.email, c.subject, c.heading, c.inner, c.text, announcementUnsubUrls(token).unsubUrl).catch(() => false);
    if (ok) {
      sent++;
      await prisma.counter.create({ data: { key: xmasCounterKey(u.id), value: Math.floor(now / 1000) } }).catch(() => {});
    } else {
      failed++;
      if (errors.size < 5) errors.add(getLastEmailError() ?? "the mail provider returned false");
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return { ...base, sent, failed, remaining: a.pending.length - sent, ...(errors.size ? { errors: [...errors] } : {}) };
}
