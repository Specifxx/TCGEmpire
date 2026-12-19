// THE WEEKLY "BIGGEST DROPS" EMAIL for the sister sites (2026-11-08, owner:
// "implement all of this", the competitor scan's gap #5; DECISIONS.md "A weekly
// biggest-drops email for the sister sites").
//
//   • Opt-in only: an UNTICKED box on the sites' alert form, or a button on the
//     manage page. It rides the address's double opt-in; an unconfirmed address
//     gets nothing but its one confirmation email. No pop-up anywhere.
//   • Once a week per site, only while the site has a subscriber, the daily run
//     reads the site's /alert-feed.json and compares each product's lowest
//     in-stock store price with the one stored a week earlier (the edition). The
//     drops it keeps are real store prices from the site's own feed: never eBay,
//     Amazon or a conversion, and the email links only to the site's own pages
//     (no eBay link in email: EPN messaging approval is not granted).
//   • Each subscriber gets each edition once, while it is fresh, inside the
//     service's daily mail cap MINUS a reserve kept for confirmations and alerts.
//   • A region with fewer than MIN_DROPS drops sends nothing that week.
import type { Prisma as PrismaNS } from "@prisma/client";
import type { prisma as Prisma } from "../db";
import { escapeHtml, getLastEmailError } from "../email";
import { sendSisterMail } from "./send";
import { discordInvite } from "./discord";
import { MAILING_ADDRESS } from "../mailing-address";
import { fetchFeed as realFetchFeed, feedIsFresh, type AlertFeed } from "./feed";
import { button, tcgplayerSaleLine, discordLine, discordText, sisterGiveawayLine, feedbackAsk, fromFor, money, REGION_LABEL, serviceUrl, shell, senderOf, siteLink, type BuiltMail } from "./email";
import { SISTER_ALERT_SITES, SISTER_REGIONS, sisterSite, type SisterAlertSite, type SisterRegion } from "./sites";
import { claimMailSlot, mailLane, SISTER_DAILY_MAIL_CAP } from "./mail-cap";
import { caseCount } from "../sealed-rank";

/** An edition is rebuilt this long after the last one (a little under a week: the cron runs at a fixed hour). Since 2026-12-14
 *  it is the gap the WEEKEND rule below waits for at least, unless a pinned edition came in between (EDITION_MIN_GAP_MS). */
export const EDITION_EVERY_MS = 7 * 24 * 60 * 60 * 1000 - 2 * 60 * 60 * 1000;
/** After a pinned edition (Black Friday, Cyber Monday) the next Friday edition still builds if it is at least this old. */
export const EDITION_MIN_GAP_MS = 3 * 24 * 60 * 60 * 1000;
/** A safety net: an edition this old is rebuilt on any day (a missed Friday and Saturday never skip a whole fortnight). */
export const EDITION_MAX_GAP_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * WEEKEND EDITIONS (owner, 2026-12-14: "we earn a lot more money on weekends ... time our marketing"). Measured 16 Nov-13 Dec
 * (Black Friday week left out): buy clickers are flat across the week, but a click on a Sydney Saturday or Sunday (the US
 * Friday evening to Sunday) earned A$51 per 100 against A$31 on weekdays. So the weekly email lands on the US Friday morning
 * (the 14:20 UTC run, 9:20 in New York), with Saturday as the catch-up day, and its 4-day send window runs over the weekend.
 */
export function inWeekendWindow(now: Date): boolean {
  const d = now.getUTCDay();
  return (d === 5 && now.getUTCHours() >= 12) || d === 6;
}
/** An edition not yet sent to someone this long after it was built waits for the next one. */
export const EDITION_SEND_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;
/** Products under this (in their region's cents) are not stored: a drop on them is never news. */
export const MIN_PRICE_CENTS = 500;
/** A drop must be at least this share of last week's price… */
export const MIN_DROP_PCT = 8;
/** …and at least this many cents… */
export const MIN_DROP_CENTS = 300;
/** …and at most this share: a bigger "drop" is more likely a wrong match or a mispriced listing than a deal. */
export const MAX_DROP_PCT = 60;
export const MAX_DROPS = 10;
export const MIN_DROPS = 3;
/** Digests may claim a send only while the day's counter is at or under this, so confirmations and alerts keep the rest. */
export const DIGEST_MAIL_CEILING = SISTER_DAILY_MAIL_CAP - 10;

export type PriceSnapshot = Record<string, Partial<Record<SisterRegion, number>>>;
export interface Drop {
  id: string;
  n: string;
  u: string;
  was: number;
  now: number;
}
export type DropsByRegion = Partial<Record<SisterRegion, Drop[]>>;

const REGIONS = new Set<string>(SISTER_REGIONS);
const isCents = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x > 0 && x < 1e9;

/** The prices worth keeping for next week's comparison: every region price of 5.00 or more. */
export function snapshotOf(feed: Pick<AlertFeed, "items">): PriceSnapshot {
  const out: PriceSnapshot = {};
  for (const [id, it] of Object.entries(feed.items)) {
    const p: Partial<Record<SisterRegion, number>> = {};
    let any = false;
    for (const r of SISTER_REGIONS) {
      const c = it.p[r];
      if (c != null && c >= MIN_PRICE_CENTS) {
        p[r] = c;
        any = true;
      }
    }
    if (any) out[id] = p;
  }
  return out;
}

/** Reads a stored snapshot back, dropping anything malformed (the column is Json). */
export function readSnapshot(raw: unknown): PriceSnapshot {
  const out: PriceSnapshot = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const p: Partial<Record<SisterRegion, number>> = {};
    for (const [r, c] of Object.entries(v as Record<string, unknown>)) if (REGIONS.has(r) && isCents(c)) p[r as SisterRegion] = c;
    out[id] = p;
  }
  return out;
}

export function readDrops(raw: unknown): DropsByRegion {
  const out: DropsByRegion = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [r, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!REGIONS.has(r) || !Array.isArray(list)) continue;
    const ok = list.filter(
      (d): d is Drop => !!d && typeof d === "object" && typeof d.id === "string" && typeof d.n === "string" && typeof d.u === "string" && isCents(d.was) && isCents(d.now) && d.now < d.was,
    );
    out[r as SisterRegion] = ok.slice(0, MAX_DROPS);
  }
  return out;
}

/**
 * This week's biggest drops per region: a product priced in both weeks whose
 * lowest in-stock store price fell by MIN_DROP_PCT–MAX_DROP_PCT and at least
 * MIN_DROP_CENTS, biggest share first (then the bigger saving), at most MAX_DROPS.
 */
export function computeDrops(previous: PriceSnapshot, feed: Pick<AlertFeed, "items">): DropsByRegion {
  const out: DropsByRegion = {};
  for (const region of SISTER_REGIONS) {
    const list: (Drop & { pct: number })[] = [];
    for (const [id, it] of Object.entries(feed.items)) {
      const was = previous[id]?.[region];
      const now = it.p[region];
      if (was == null || now == null || now >= was) continue;
      const saved = was - now;
      const pct = (saved / was) * 100;
      if (pct < MIN_DROP_PCT || pct > MAX_DROP_PCT || saved < MIN_DROP_CENTS) continue;
      list.push({ id, n: it.n, u: it.u, was, now, pct });
    }
    list.sort((a, b) => b.pct - a.pct || b.was - b.now - (a.was - a.now) || a.id.localeCompare(b.id));
    if (list.length) out[region] = list.slice(0, MAX_DROPS).map(({ pct: _pct, ...d }) => d);
  }
  return out;
}

/**
 * BOXES AND CASES THIS WEEK (owner, 2026-12-18: "boxes and cases everywhere"; plan W9). Up to three sealed cases per region, each
 * a feed item that a box names as its case (`c`), priced in the region this week, with last week's price beside it when the
 * edition has one. Biggest fall first, then the dearest. Stored with the edition's drops under CASES_KEY (readDrops skips any key
 * that is not a region), so no new column and no new send: the block rides an email that already goes out. Links go to the site's
 * own case page (no eBay link in email), utm placement `email-case`. The box count, and so the price a box, only from the case's
 * own name (caseCount), never guessed.
 */
export const CASES_KEY = "_cases";
export const MAX_CASES = 3;
export interface CaseRow {
  id: string;
  n: string;
  u: string;
  now: number;
  was: number | null;
}
export type CasesByRegion = Partial<Record<SisterRegion, CaseRow[]>>;

export function computeCases(previous: PriceSnapshot | null, feed: Pick<AlertFeed, "items">): CasesByRegion {
  const caseIds = new Set<string>();
  for (const it of Object.values(feed.items)) if (it.c && feed.items[it.c]) caseIds.add(it.c);
  const out: CasesByRegion = {};
  for (const region of SISTER_REGIONS) {
    const list: (CaseRow & { fall: number })[] = [];
    for (const id of caseIds) {
      const it = feed.items[id]!;
      const now = it.p[region];
      if (now == null || now < MIN_PRICE_CENTS) continue;
      const was = previous?.[id]?.[region] ?? null;
      list.push({ id, n: it.n, u: it.u, now, was, fall: was ? (was - now) / was : 0 });
    }
    list.sort((a, b) => b.fall - a.fall || b.now - a.now || a.id.localeCompare(b.id));
    if (list.length) out[region] = list.slice(0, MAX_CASES).map(({ fall: _fall, ...c }) => c);
  }
  return out;
}

export function readCases(raw: unknown, region: SisterRegion): CaseRow[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const all = (raw as Record<string, unknown>)[CASES_KEY];
  if (!all || typeof all !== "object" || Array.isArray(all)) return [];
  const list = (all as Record<string, unknown>)[region];
  if (!Array.isArray(list)) return [];
  return list
    .filter((c): c is CaseRow => !!c && typeof c === "object" && typeof c.id === "string" && typeof c.n === "string" && typeof c.u === "string" && c.u.startsWith("/") && isCents(c.now) && (c.was === null || isCents(c.was)))
    .slice(0, MAX_CASES);
}

function caseFacts(c: CaseRow, region: SisterRegion): string {
  const count = caseCount(c.n);
  const per = count ? ` (≈ ${money(Math.floor(c.now / count), region)} a box, ${count} boxes)` : "";
  const pct = c.was ? Math.round(((c.now - c.was) / c.was) * 100) : null;
  const week = pct == null || pct === 0 ? "" : pct < 0 ? ` · down ${-pct}% this week` : ` · up ${pct}% this week`;
  return `${money(c.now, region)}${per}${week}`;
}

export function casesBlock(siteKey: string, region: SisterRegion, cases: CaseRow[]): { html: string; text: string } {
  const site = sisterSite(siteKey);
  if (!site || !cases.length) return { html: "", text: "" };
  const rows = cases
    .map((c) => `<div style="margin-top:6px"><a href="${escapeHtml(siteLink(site, c.u, "email-case", region))}" style="color:#111827;font-weight:700;text-decoration:none">${escapeHtml(c.n)}</a><br/><span style="color:#374151">${escapeHtml(caseFacts(c, region))}</span></div>`)
    .join("");
  const html = `<tr><td style="padding:8px 28px 2px"><div style="border:1px solid #e5e7eb;border-radius:10px;padding:11px 14px;font-size:14px;line-height:1.5"><div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#6b7280">Boxes and cases this week</div>${rows}</div></td></tr>`;
  const text = ["Boxes and cases this week:", ...cases.map((c) => `${c.n}: ${caseFacts(c, region)}\n${siteLink(site, c.u, "email-case", region)}`)].join("\n");
  return { html, text };
}

export const editionId = (now: Date) => now.toISOString().slice(0, 10);

/**
 * Cyber Weekend 2026 (owner, 2026-11-21: "capitalise on cyber weekend"): the editions land on Black Friday and Cyber Monday
 * mornings (the daily run is 14:20 UTC, 9:20 in New York). On those UTC days every site with subscribers builds a fresh edition
 * unless it already built one that day; in the three days before one, a regular edition waits for it, so the Black Friday email
 * compares with the week before instead of a day. Still real feed prices only and still MIN_DROPS: a quiet site sends nothing.
 */
export const PINNED_EDITIONS: Record<string, string> = { "2026-11-27": "Black Friday", "2026-11-30": "Cyber Monday" };
const PIN_HOLD_MS = 3 * 24 * 60 * 60 * 1000;
const utcDay = (d: Date) => d.toISOString().slice(0, 10);

/** The occasion an edition built at this time is for ("Black Friday"), or null for an ordinary week. */
export function editionOccasion(builtAt: Date): string | null {
  return PINNED_EDITIONS[utcDay(builtAt)] ?? null;
}

export function editionDue(builtAt: Date | null, now: Date): boolean {
  if (!builtAt) return true;
  if (PINNED_EDITIONS[utcDay(now)]) return utcDay(builtAt) !== utcDay(now);
  const nextPin = Object.keys(PINNED_EDITIONS).map((d) => Date.parse(`${d}T00:00:00Z`)).find((t) => t > now.getTime() && t - now.getTime() <= PIN_HOLD_MS);
  if (nextPin != null) return false;
  const age = now.getTime() - builtAt.getTime();
  if (age >= EDITION_MAX_GAP_MS) return true;
  return inWeekendWindow(now) && age >= EDITION_MIN_GAP_MS;
}

/**
 * The site's weekly winners & losers post (owner, 2026-12-19: MTGStocks' habit loop, "Hubs + weekly movers + Reddit"): one line
 * under the drops, linking the site's own page. Only sites that have such a post; {r} is the subscriber's region.
 */
export const WINNERS_PATH: Partial<Record<string, string>> = { dex: "/{r}/winners-losers", mtg: "/{r}/winners-losers", tcgprices: "/hot-100" };
export function winnersBlock(siteKey: string, region: SisterRegion): { html: string; text: string } {
  const site = sisterSite(siteKey);
  const path = WINNERS_PATH[siteKey];
  if (!site || !path) return { html: "", text: "" };
  const link = siteLink(site, path, "weekly-winners", region);
  return {
    html: `<tr><td style="padding:8px 28px 2px"><div style="border:1px solid #e5e7eb;border-radius:10px;padding:11px 14px;font-size:14px;line-height:1.5;color:#374151"><a href="${escapeHtml(link)}" style="color:#111827;font-weight:700;text-decoration:none">This week's winners &amp; losers →</a><br/>The products that rose and fell most on ${escapeHtml(site.name)} this week.</div></td></tr>`,
    text: `This week's winners & losers on ${site.name}: ${link}`,
  };
}

const pctOff = (d: Drop) => Math.round(((d.was - d.now) / d.was) * 100);

/** One subscriber's weekly email: the site's biggest drops in their region, each linking to the site's own page. */
export function buildDigestEmail(siteKey: string, region: SisterRegion, drops: Drop[], token: string, occasion: string | null = null, now: Date = new Date(), cases: CaseRow[] = []): BuiltMail {
  const site = sisterSite(siteKey)!;
  const rows = drops.slice(0, MAX_DROPS);
  const top = rows[0]!;
  const subject = occasion
    ? `${occasion}: the real price drops on ${site.name}, ${top.n} −${pctOff(top)}%`
    : `This week's biggest price drops on ${site.name}: ${top.n} −${pctOff(top)}%`;
  const items = rows
    .map((d) => {
      const link = siteLink(site, d.u, "weekly-drops", region);
      return `<tr><td style="padding:8px 28px 2px">
        <div style="border:1px solid #e5e7eb;border-radius:10px;padding:11px 14px">
          <a href="${escapeHtml(link)}" style="font-size:15px;font-weight:700;color:#111827;text-decoration:none">${escapeHtml(d.n)}</a>
          <div style="margin-top:4px;font-size:14px;color:#374151"><strong style="color:#047857">${escapeHtml(money(d.now, region))}</strong> <span style="color:#6b7280;text-decoration:line-through">${escapeHtml(money(d.was, region))}</span> · down ${pctOff(d)}% this week</div>
        </div></td></tr>`;
    })
    .join("");
  const cta = `<tr><td style="padding:14px 28px 6px">${button(site, siteLink(site, "/", "weekly-drops", region), `Compare prices on ${site.name}`)}</td></tr>`;
  // TCGplayer's Cyber Weekend sale, while it is on (owner, 2026-11-27): one labelled block under the drops, never above them.
  const sale = tcgplayerSaleLine(site.key, now);
  const saleHtml = sale
    ? `<tr><td style="padding:8px 28px 2px"><div style="border:1px solid #e5e7eb;border-radius:10px;padding:11px 14px;font-size:14px;line-height:1.5;color:#374151">${sale.html.replace(/<br\/>$/, "")}</div></td></tr>`
    : "";
  const kases = casesBlock(site.key, region, cases);
  const winners = winnersBlock(site.key, region);
  const note = `<tr><td style="padding:10px 28px 16px;font-size:12px;line-height:1.6;color:#6b7280">Each price is the lowest in-stock price at ${REGION_LABEL[region]} stores we compare, this week against last week, before postage. Stores change prices quickly, so check before you buy.<br/>${feedbackAsk(site, "weekly-drops")}</td></tr>`;
  const stop = `${serviceUrl("manage", token, site)}&stop=${encodeURIComponent(`digest:${site.key}`)}`;
  const footer = `<tr><td style="padding:14px 28px 22px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">You're getting this because you asked ${escapeHtml(site.name)} for its weekly biggest price drops. <a href="${escapeHtml(stop)}" style="color:#4b5563">Stop the weekly email</a> · <a href="${escapeHtml(serviceUrl("manage", token, site))}" style="color:#4b5563">Manage your emails</a><br/>${sisterGiveawayLine(site.key)?.html ?? ""}${discordLine(site.key)}Sent by ${senderOf(site)}.</td></tr>`;
  const text = [
    subject,
    "",
    ...rows.map((d) => `${d.n}: ${money(d.now, region)} (was ${money(d.was, region)}, down ${pctOff(d)}%)\n${siteLink(site, d.u, "weekly-drops", region)}`),
    "",
    ...(sale ? [sale.text, ""] : []),
    ...(kases.text ? [kases.text, ""] : []),
    ...(winners.text ? [winners.text, ""] : []),
    `Lowest in-stock price at ${REGION_LABEL[region]} stores, this week against last week, before postage.`,
    `What would make ${site.name} better? Tell us in a sentence: ${siteLink(site, "/feedback", "weekly-drops", region)}`,
    `Stop the weekly email: ${stop}`,
    ...(sisterGiveawayLine(site.key) ? [sisterGiveawayLine(site.key)!.text] : []),
    ...(discordInvite(site.key) ? [discordText(site.key)!] : []),
    "",
    MAILING_ADDRESS,
  ].join("\n");
  const heading = `${rows.length} biggest price drops this week`;
  return { subject, html: shell(site, heading, items + winners.html + cta + saleHtml + kases.html + note, footer, `${top.n}: ${money(top.now, region)}, down ${pctOff(top)}%`), text };
}

/** RFC 8058 one-click unsubscribe for the weekly email: stops that site's digest only. */
export function digestUnsubscribeHeaders(token: string, siteKey: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${serviceUrl("unsubscribe", token)}&digest=${encodeURIComponent(siteKey)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

type Db = typeof Prisma;

export interface DigestDeps {
  db: Db;
  now?: Date;
  fetchFeed?: (site: SisterAlertSite) => Promise<AlertFeed>;
  send?: (to: string, subject: string, html: string, extras: { text: string; headers: Record<string, string>; from: string }, siteKey?: string) => Promise<boolean>;
  dryRun?: boolean;
}

export interface DigestSummary {
  subscribers: number;
  sites: Record<string, { subscribers: number; edition: "built" | "first" | "current" | "error" | "unused"; drops?: number; error?: string }>;
  emailed: number;
  skippedFewDrops: number;
  deferred: number;
  failed: number;
  lastError?: string | null;
}

export async function runSisterDigest(deps: DigestDeps): Promise<DigestSummary> {
  const { db } = deps;
  const now = deps.now ?? new Date();
  const fetchFeed = deps.fetchFeed ?? ((s: SisterAlertSite) => realFetchFeed(s));
  const send = deps.send ?? ((to, subject, html, extras, siteKey) => sendSisterMail(siteKey, to, subject, html, extras));
  const dryRun = !!deps.dryRun;
  const summary: DigestSummary = { subscribers: 0, sites: {}, emailed: 0, skippedFewDrops: 0, deferred: 0, failed: 0 };

  // 1. Who wants it (bounded, only the columns used). Confirmed addresses only.
  const subs = await db.sisterDigest.findMany({ select: { email: true, site: true, region: true, lastEdition: true }, orderBy: { lastSentAt: { sort: "asc", nulls: "first" } }, take: 20000 });
  const confirmed = subs.length
    ? await db.sisterAlertAddress.findMany({ where: { email: { in: [...new Set(subs.map((s) => s.email))] }, confirmedAt: { not: null } }, select: { email: true, token: true } })
    : [];
  const tokenOf = new Map(confirmed.map((a) => [a.email, a.token]));
  const live = subs.filter((s) => tokenOf.has(s.email) && sisterSite(s.site));
  summary.subscribers = live.length;

  // 2. Editions: the daily read is builtAt only; the prices blob only when one is due.
  const editions = await db.sisterDigestEdition.findMany({ select: { site: true, edition: true, builtAt: true } });
  const edOf = new Map(editions.map((e) => [e.site, e]));
  const wanted = new Set(subs.filter((s) => sisterSite(s.site)).map((s) => s.site)); // unconfirmed too: the baseline is ready when they confirm
  for (const site of SISTER_ALERT_SITES) {
    const count = live.filter((s) => s.site === site.key).length;
    if (!wanted.has(site.key)) {
      summary.sites[site.key] = { subscribers: 0, edition: "unused" };
      continue;
    }
    const ed = edOf.get(site.key);
    if (!editionDue(ed?.builtAt ?? null, now)) {
      summary.sites[site.key] = { subscribers: count, edition: "current" };
      continue;
    }
    try {
      const feed = await fetchFeed(site);
      if (!feedIsFresh(feed, now)) throw new Error(`feed generated ${feed.generatedAt}`);
      const prev = ed ? readSnapshot((await db.sisterDigestEdition.findUnique({ where: { site: site.key }, select: { prices: true } }))?.prices) : null;
      const drops = prev ? computeDrops(prev, feed) : {};
      const stored = { ...drops, [CASES_KEY]: computeCases(prev, feed) };
      const row = { edition: editionId(now), builtAt: now, prices: snapshotOf(feed) as PrismaNS.InputJsonObject, drops: stored as unknown as PrismaNS.InputJsonObject };
      if (!dryRun) await db.sisterDigestEdition.upsert({ where: { site: site.key }, create: { site: site.key, ...row }, update: row });
      edOf.set(site.key, { site: site.key, edition: row.edition, builtAt: now });
      summary.sites[site.key] = { subscribers: count, edition: prev ? "built" : "first", drops: Object.values(drops).reduce((n, l) => n + (l?.length ?? 0), 0) };
    } catch (e) {
      summary.sites[site.key] = { subscribers: count, edition: "error", error: e instanceof Error ? e.message : String(e) };
    }
  }

  // 3. Send each fresh edition once per subscriber, inside the digest's share of the daily cap.
  const dropsCache = new Map<string, DropsByRegion>();
  const casesRaw = new Map<string, unknown>();
  // Per lane (mail-cap.ts): DexCompare's own counter running out never stops the shared one, or the reverse.
  const capped = new Set<string>();
  for (const s of live) {
    const ed = edOf.get(s.site);
    if (!ed || s.lastEdition === ed.edition || now.getTime() - ed.builtAt.getTime() > EDITION_SEND_WINDOW_MS) continue;
    if (!dropsCache.has(s.site)) {
      const row = await db.sisterDigestEdition.findUnique({ where: { site: s.site }, select: { drops: true } });
      dropsCache.set(s.site, readDrops(row?.drops));
      casesRaw.set(s.site, row?.drops);
    }
    const drops = dropsCache.get(s.site)![s.region as SisterRegion] ?? [];
    if (drops.length < MIN_DROPS) {
      summary.skippedFewDrops += 1;
      continue;
    }
    if (capped.has(mailLane(s.site))) {
      summary.deferred += 1;
      continue;
    }
    if (dryRun) {
      summary.emailed += 1;
      continue;
    }
    if (!(await claimMailSlot(db, now, DIGEST_MAIL_CEILING, s.site))) {
      capped.add(mailLane(s.site)); // stop claiming: every refused claim still spends a slot of the day
      summary.deferred += 1;
      continue;
    }
    const site = sisterSite(s.site)!;
    const token = tokenOf.get(s.email)!;
    const mail = buildDigestEmail(site.key, s.region as SisterRegion, drops, token, editionOccasion(ed.builtAt), now, readCases(casesRaw.get(s.site), s.region as SisterRegion));
    const ok = await send(s.email, mail.subject, mail.html, { text: mail.text, headers: digestUnsubscribeHeaders(token, site.key), from: fromFor(site) }, site.key);
    if (ok) {
      summary.emailed += 1;
      await db.sisterDigest.update({ where: { email_site: { email: s.email, site: s.site } }, data: { lastEdition: ed.edition, lastSentAt: now } });
    } else {
      summary.failed += 1;
      summary.lastError = getLastEmailError();
    }
  }
  return summary;
}

/** True when a site with confirmed subscribers could not build its due edition. */
export function digestHasSiteFailure(s: DigestSummary): boolean {
  return Object.values(s.sites).some((x) => x.subscribers > 0 && x.edition === "error");
}
