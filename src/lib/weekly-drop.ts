// THE WEEKLY PRICE-DROP EMAIL ("TCG Price Drops", Bill 2026-12-03: "lets do all of this then and implement and deploy", the
// community step-change plan's owned-channel lever: one real, useful email a week to the list we own).
//
// This file is the pure half (no database, no mail): who is in the audience, which drops make the issue, and the email.
// lib/weekly-drop-server.ts reads the data, sends in batches and reports.
//
// AUDIENCE: verified Rift/sister accounts and Rift newsletter subscribers, once each, minus anyone who opted out of
// announcements or the digest, minus addresses that already get a site's own weekly biggest-drops email (SisterDigest:
// they asked for one, they do not get two). Price-alert-only addresses are NOT included: they asked for alerts, not a
// newsletter (Spam Act 2003 and CAN-SPAM). Never an admin or a seed persona.
//
// SINCE 2 JANUARY 2027: only people who still come. An account with a visit in the last 30 days gets it weekly (or monthly, if they
// chose that); one quiet for 30 to 90 days gets ONE last issue that says so, ever; quieter than that, nothing. Nobody who had another
// marketing email from us in the past week gets it (lib/marketing-pace.ts). A newsletter subscriber asked for it, so is always active.
//
// CONTENT: only real drops. The sister sites' this-week-against-last-week drops (SisterDigestEdition, the same figures their
// own weekly emails use: the lowest in-stock store price, 8-60% down, never eBay or Amazon, never converted) and
// RiftCompare's own biggest drops. No product, price or percentage is written by hand. A region with fewer than MIN_DROPS
// real drops that week gets no issue, never a thin one.
//
// LINKS: every link is a product page on one of our own sites, tagged utm_source=weekly-drop and utm_campaign=<the issue>,
// because that is where the affiliate tags and the buy-click events live. No eBay or Amazon link sits in the email itself
// (EPN allows no tracked eBay link in email without messaging approval; DECISIONS.md 2026-11-02). The one other link is
// Deal Planet's Discord invite. Opt-out is one click (List-Unsubscribe-Post) and the same link sits in the footer.
import { createHash } from "node:crypto";
import { escapeHtml } from "./email";
import { MAILING_ADDRESS } from "./mailing-address";
import { SISTER_REGIONS, sisterSite, type SisterRegion } from "./sister-alerts/sites";
import { REGION_LABEL, money } from "./sister-alerts/email";
import { resolvePath } from "./sister-alerts/feed";
import { formatMoney } from "./format";
import { SITE_URL } from "./site";
import { activityOf } from "./marketing-pace";
import { SALE, saleOn } from "./premium-sale";
import { PREMIUM_TRIAL_DAYS, premiumTrialEnabled } from "./trial-config";

/** The card-side sites whose drops can fill an issue, in the order their sections appear. Never a site from the other side of the network. */
export const WEEKLY_DROP_SITES = ["tcgprices", "dex", "mtg", "ygo", "lorcana", "gundam", "cyberpunk"] as const;
/** The Discord hub, TCG Deals & Restocks (the emails' own invite). Deal Planet stood here until it was folded into the hub
 * (owner, 2026-12-08). Overridable without a deploy: HUB_INVITE. */
export const HUB_INVITE = "https://discord.gg/cdJEpmuTW2";
export const MIN_DROPS = 3;
export const MAX_DROP_PCT = 60;
export const MAX_ROWS = 12;
export const PER_SITE = 3;
export const RIFT_ROWS = 3;
/** A site's edition older than this is not "this week" and is left out. */
export const EDITION_MAX_AGE_DAYS = 9;
/** Brevo's free plan allows 300 a day and other mail shares it, so a day's batch stays under this. */
export const DAILY_LIMIT = 240;
export const MAX_BATCH = 250;

/** One issue per ISO week (Monday to Sunday), "2026-W49": reruns and later batches of the same week never double-send. */
export function weeklyDropEdition(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The issue's campaign id: utm_campaign on every link and the Brevo tag its opens and clicks are counted under. */
export const weeklyDropCampaign = (edition: string) => `weekly-drop-${edition}`;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** The Counter key marking "this address has this issue". Hashed: no address sits in the key. */
export const sentKey = (edition: string, email: string) => `wd:${edition}:${sha(email.trim().toLowerCase()).slice(0, 24)}`;
export const sentPrefix = (edition: string) => `wd:${edition}:`;

// ── Audience ────────────────────────────────────────────────────────────────

export interface AudienceUser {
  email: string;
  preferredCountry: string | null;
  isAdmin: boolean;
  /** Where the account was made (User.signupSource): "sister:<site>[:<surface>]" or a Rift surface. Picks the lead site. */
  signupSource?: string | null;
  createdAt?: Date | null;
  lastActiveAt?: Date | null;
  lastLoginAt?: Date | null;
  /** Pays for (or holds) Premium now: no Premium line in their issue. */
  premium?: boolean;
}
export interface AudienceSubscriber {
  email: string;
  market: string | null;
}
export interface Recipient {
  email: string;
  region: SisterRegion;
  /** The site whose drops lead this reader's issue (leadSiteOf), or null for the mixed issue. */
  lead: string | null;
  /** Quiet for 30 to 90 days: this issue is their last one, and says so. */
  last: boolean;
  premium: boolean;
}
export interface AudienceResult {
  /** Distinct addresses that may be written to this week (before the sent check). */
  eligible: number;
  optedOut: number;
  alreadyWeekly: number;
  alreadySent: number;
  /** Quiet too long, or already had their one last issue. */
  gone: number;
  /** Had a marketing email from us too recently, or joined in the last NEW_ACCOUNT_DAYS. */
  tooSoon: number;
  /** Of those pending, how many get the one last issue. */
  lastIssues: number;
  pending: Recipient[];
  byRegion: Partial<Record<SisterRegion, number>>;
}

/** An account this new gets "Pick one to watch" first (lib/watch-starter.ts: a Monday, from day 3); the weekly issue starts after. */
export const NEW_ACCOUNT_DAYS = 10;
/** The Counter key marking "this address had its one last issue". Hashed, like the sent key. */
export const LAST_ISSUE_PREFIX = "wdq:";
export const lastIssueKey = (email: string) => `${LAST_ISSUE_PREFIX}${sha(email.trim().toLowerCase()).slice(0, 24)}`;

const SEED = (e: string) => e.endsWith("@tcgempire.au") || e === "test@test.com";
const REGIONS = new Set<string>(SISTER_REGIONS);

/** A market code to one of the regions we have drops for; anything else is the US. */
export function regionOf(v: string | null | undefined): SisterRegion {
  let up = (v ?? "").toUpperCase();
  if (up === "GB") up = "UK";
  return REGIONS.has(up) ? (up as SisterRegion) : "US";
}

/**
 * Who is sent this week's issue, in a fixed pseudo-random order (a hash of the address). The order is what makes "the first 50"
 * a fair pilot group and every later batch continue where the last stopped.
 */
export function weeklyDropAudience(input: {
  users: AudienceUser[];
  subscribers: AudienceSubscriber[];
  optedOut: Set<string>;
  alreadyWeekly: Set<string>;
  sentKeys: Set<string>;
  edition: string;
  /** Who had a marketing email too recently (lib/marketing-pace.ts loadPace). */
  tooSoon?: (email: string) => boolean;
  /** LAST_ISSUE_PREFIX keys already used. */
  lastKeys?: Set<string>;
  now?: number;
}): AudienceResult {
  const now = input.now ?? Date.now();
  const norm = (e: string) => e.trim().toLowerCase();
  const seen = new Map<string, SisterRegion>();
  const leads = new Map<string, string | null>();
  const quiet = new Map<string, "quiet" | "gone">();
  const paying = new Set<string>();
  const fresh = new Set<string>();
  for (const u of input.users) {
    const e = norm(u.email);
    if (!e || u.isAdmin || SEED(e) || seen.has(e)) continue;
    seen.set(e, regionOf(u.preferredCountry));
    leads.set(e, leadSiteOf(u.signupSource ?? null));
    const a = activityOf(u, now);
    if (a !== "active") quiet.set(e, a);
    if (u.premium) paying.add(e);
    if (u.createdAt && now - u.createdAt.getTime() < NEW_ACCOUNT_DAYS * 86_400_000) fresh.add(e);
  }
  for (const s of input.subscribers) {
    const e = norm(s.email);
    quiet.delete(e);
    fresh.delete(e);
    if (!e || SEED(e) || seen.has(e)) continue;
    seen.set(e, regionOf(s.market));
  }
  let optedOut = 0;
  let alreadyWeekly = 0;
  let alreadySent = 0;
  let gone = 0;
  let tooSoon = 0;
  let lastIssues = 0;
  const pending: Recipient[] = [];
  const byRegion: Partial<Record<SisterRegion, number>> = {};
  for (const [email, region] of seen) {
    if (input.optedOut.has(email)) {
      optedOut++;
      continue;
    }
    if (input.alreadyWeekly.has(email)) {
      alreadyWeekly++;
      continue;
    }
    if (input.sentKeys.has(sentKey(input.edition, email))) {
      alreadySent++;
      continue;
    }
    const q = quiet.get(email);
    if (q === "gone" || (q === "quiet" && input.lastKeys?.has(lastIssueKey(email)))) {
      gone++;
      continue;
    }
    if (fresh.has(email) || input.tooSoon?.(email)) {
      tooSoon++;
      continue;
    }
    if (q) lastIssues++;
    pending.push({ email, region, lead: leads.get(email) ?? null, last: !!q, premium: paying.has(email) });
    byRegion[region] = (byRegion[region] ?? 0) + 1;
  }
  // Active readers first, so a day that runs out of room never holds their issue back for someone who stopped coming.
  pending.sort((a, b) => Number(a.last) - Number(b.last) || sha(a.email).localeCompare(sha(b.email)));
  return { eligible: seen.size - optedOut - alreadyWeekly - gone, optedOut, alreadyWeekly, alreadySent, gone, tooSoon, lastIssues, pending, byRegion };
}

// ── Content ─────────────────────────────────────────────────────────────────

/** A sister site's drop, as SisterDigestEdition stores it (lib/sister-alerts/digest.ts): prices in the region's own cents. */
export interface SisterDropIn {
  id: string;
  n: string;
  u: string;
  was: number;
  now: number;
}
/** One of RiftCompare's own biggest drops: the card, its page path and the week's change. */
export interface RiftDropIn {
  name: string;
  path: string;
  nowCents: number;
  pct: number;
  currency: string;
}
export interface DropRow {
  site: string;
  siteName: string;
  name: string;
  now: string;
  was: string | null;
  pct: number;
  href: string;
}
export interface Issue {
  rows: DropRow[];
  top: DropRow;
  sites: string[];
}

function tagged(base: string, path: string, edition: string, content: string): string {
  const u = new URL(path, base);
  u.searchParams.set("utm_source", "weekly-drop");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", weeklyDropCampaign(edition));
  u.searchParams.set("utm_content", content);
  return u.toString();
}

const pctOff = (was: number, now: number) => Math.round(((was - now) / was) * 100);

/**
 * This region's issue: up to PER_SITE drops from each site that has a fresh edition and RIFT_ROWS from RiftCompare, at most
 * MAX_ROWS, each site's own biggest first. null when fewer than MIN_DROPS: nothing is padded.
 */
export function pickIssue(input: {
  region: SisterRegion;
  edition: string;
  sister: Partial<Record<string, SisterDropIn[]>>;
  rift: RiftDropIn[];
}): Issue | null {
  const rows: DropRow[] = [];
  for (const key of WEEKLY_DROP_SITES) {
    const site = sisterSite(key);
    const list = input.sister[key];
    if (!site || !list?.length) continue;
    for (const d of list.slice(0, PER_SITE)) {
      if (!(d.now > 0 && d.was > d.now)) continue;
      rows.push({
        site: key,
        siteName: site.name,
        name: d.n,
        now: money(d.now, input.region),
        was: money(d.was, input.region),
        pct: pctOff(d.was, d.now),
        href: tagged(site.url, resolvePath(d.u, input.region), input.edition, key),
      });
    }
  }
  for (const r of input.rift.slice(0, RIFT_ROWS)) {
    // Same ceiling as the sister sites' drops: a "drop" over 60% is more likely a wrong match or a mispriced listing than a deal.
    if (!(r.pct < 0 && r.pct >= -MAX_DROP_PCT) || !r.path.startsWith("/")) continue;
    const pct = Math.round(Math.abs(r.pct));
    rows.push({
      site: "rift",
      siteName: "RiftCompare",
      name: r.name,
      now: formatMoney(r.nowCents, r.currency),
      was: null,
      pct,
      href: tagged(SITE_URL, r.path, input.edition, "rift"),
    });
  }
  if (rows.length < MIN_DROPS) return null;
  const kept = rows.slice(0, MAX_ROWS);
  const top = [...kept].sort((a, b) => b.pct - a.pct)[0]!;
  return { rows: kept, top, sites: [...new Set(kept.map((r) => r.siteName))] };
}

// ── "Your game first" (weekly usage thread, 16 Dec 2026) ─────────────────────
// Bill asked for weekly usage. The issue was one mix per region for everyone, so a Pokémon collector who signed up on Dex opened
// an email led by Magic or Lorcana. Test lf1: half the readers (by a hash of the address, fixed for the whole test) get the same
// real rows reordered so the site they signed up on leads, and the subject names its biggest drop; the other half keep the mix.
// Only the ORDER changes: never a row added, removed or reworded. Read by Brevo clicks per arm tag (weekly-drop-<issue>-lf1-<arm>).
export const LEAD_TEST = "lf1";
export type LeadArm = "lead" | "mix";

/** The site whose drops should lead: a sister sign-up's own card site, "rift" for an account made on RiftCompare, else null. */
export function leadSiteOf(source: string | null): string | null {
  if (!source) return null;
  if (source.startsWith("sister:")) {
    const site = source.split(":")[1] ?? "";
    return (WEEKLY_DROP_SITES as readonly string[]).includes(site) ? site : null;
  }
  return "rift";
}

/** Half the addresses, fixed by a hash (a different slice of it from the send order, so the arms are not the first batches). */
export function leadArm(email: string): LeadArm {
  return parseInt(sha(`lf1:${email.trim().toLowerCase()}`).slice(0, 2), 16) < 128 ? "lead" : "mix";
}

/** The issue with `lead`'s rows first (each site keeps its own order) and the subject on its biggest drop. Same rows, same count. */
export function leadFirst(issue: Issue, lead: string | null): Issue {
  if (!lead) return issue;
  const mine = issue.rows.filter((r) => r.site === lead);
  if (!mine.length) return issue;
  const rows = [...mine, ...issue.rows.filter((r) => r.site !== lead)];
  const top = [...mine].sort((a, b) => b.pct - a.pct)[0]!;
  return { rows, top, sites: [...new Set(rows.map((r) => r.siteName))] };
}

/** One line about Premium a week, two in turn, for readers who do not have it. Both are true on every site we run. */
const PREMIUM_LINES = [
  { title: "See the whole price history", line: "Free charts show the last 7 days. Premium opens 30 days, 3 months and everything we have recorded, so you can tell a real low from a normal week." },
  { title: "Browse without pop-ups", line: "Premium members never see a pop-up ad, and get the full price history on every chart." },
] as const;

export function premiumLine(edition: string, lead: string | null, now = Date.now()): { title: string; line: string; href: string } {
  const pick = PREMIUM_LINES[Number(edition.slice(-2)) % PREMIUM_LINES.length]!;
  const offer = saleOn(now)
    ? ` New Year offer: ${SALE.pct}% off your first ${SALE.months} months of a new Silver or Gold plan, until ${SALE.endsText}.`
    : premiumTrialEnabled()
      ? ` New members start with a ${PREMIUM_TRIAL_DAYS}-day trial.`
      : "";
  const base = (lead && lead !== "rift" && sisterSite(lead)?.url) || SITE_URL;
  return { title: pick.title, line: pick.line + offer, href: tagged(base, "/premium", edition, "premium") };
}

export interface BuiltIssue {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

export function hubInvite(env: Record<string, string | undefined> = process.env): string {
  const v = (env.HUB_INVITE ?? "").trim();
  return /^https:\/\/discord\.gg\/[A-Za-z0-9-]+$/.test(v) ? v : HUB_INVITE;
}

/** The email itself: light, one column, every row a real drop with its own page link, the opt-out in the headers and the footer. */
export function buildIssue(issue: Issue, o: { region: SisterRegion; edition: string; unsubUrl: string; oneClickUrl: string; invite?: string; manageUrl?: string; howOftenUrl?: string; last?: boolean; premium?: { title: string; line: string; href: string } | null }): BuiltIssue {
  const { top, rows } = issue;
  const subject = `Price drops this week: ${top.name}, down ${top.pct}%`;
  const preheader = `${rows.length} real price drops from ${issue.sites.length} ${issue.sites.length === 1 ? "site" : "sites"}, lowest in-stock store prices.`;
  const invite = o.invite ?? hubInvite();
  const items = rows
    .map(
      (r) => `<tr><td style="padding:8px 28px 2px">
        <div style="border:1px solid #e5e7eb;border-radius:10px;padding:11px 14px">
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em;color:#6b7280;text-transform:uppercase">${escapeHtml(r.siteName)}</div>
          <a href="${escapeHtml(r.href)}" style="font-size:15px;font-weight:700;color:#111827;text-decoration:none">${escapeHtml(r.name)}</a>
          <div style="margin-top:4px;font-size:14px;color:#374151"><strong style="color:#047857">${escapeHtml(r.now)}</strong>${r.was ? ` <span style="color:#6b7280;text-decoration:line-through">${escapeHtml(r.was)}</span>` : ""} · down ${r.pct}% this week</div>
          <div style="margin-top:6px"><a href="${escapeHtml(r.href)}" style="font-size:13px;font-weight:700;color:#2457d6;text-decoration:none">Compare stores →</a></div>
        </div></td></tr>`,
    )
    .join("");
  const label = REGION_LABEL[o.region];
  const note = `<tr><td style="padding:10px 28px 6px;font-size:12px;line-height:1.6;color:#6b7280">Each price is the lowest in-stock price at ${escapeHtml(label)} stores we compare, this week against last week, before postage. Stores change prices quickly, so check before you buy. These are comparison links to our own pages; where a store pays us a commission it never changes the order.</td></tr>`;
  const deal = `<tr><td style="padding:12px 28px 4px"><div style="border:1px solid #c7d2fe;background:#eef2ff;border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.5;color:#1f2937"><strong>TCG Deals &amp; Restocks</strong>, our free Discord: sealed price drops and restocks at or under market, each checked at the store minutes before it is posted. <a href="${escapeHtml(invite)}" style="color:#4338ca;font-weight:700;text-decoration:none">Join the Discord →</a></div></td></tr>`;
  const watch = "Want to know when something else drops? Open any product on our sites and set a price alert. It's free, and we only write when the price moves.";
  const alertRow = `<tr><td style="padding:8px 28px 4px;font-size:14px;line-height:1.55;color:#1f2937">${watch}</td></tr>`;
  const prem = o.premium
    ? `<tr><td style="padding:10px 28px 4px"><div style="border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px;font-size:14px;line-height:1.5;color:#1f2937"><strong>${escapeHtml(o.premium.title)}</strong><br/>${escapeHtml(o.premium.line)} <a href="${escapeHtml(o.premium.href)}" style="color:#2457d6;font-weight:700;text-decoration:none">See Premium →</a></div></td></tr>`
    : "";
  const lastLine = "You haven't visited in a while, so this is the last of these emails we'll send you. Visit again and they start back up.";
  const lastRow = o.last ? `<tr><td style="padding:6px 28px 4px;font-size:14px;line-height:1.55;color:#374151">${lastLine}</td></tr>` : "";
  const often = o.howOftenUrl ? ` · <a href="${escapeHtml(o.howOftenUrl)}" style="color:#4b5563">Get this once a month instead</a>` : "";
  const manage = o.manageUrl ?? `${SITE_URL}/profile`;
  const footer = `<tr><td style="padding:14px 28px 6px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">You're getting this because you have an account with one of our price-comparison sites or subscribed to our newsletter. <a href="${escapeHtml(o.unsubUrl)}" style="color:#4b5563">Unsubscribe in one click</a>${often} · <a href="${escapeHtml(manage)}" style="color:#4b5563">Manage your emails</a><br/>Sent by RiftCompare on behalf of the card price sites we run.</td></tr>
    <tr><td style="padding:0 28px 22px;font-size:11px;line-height:1.5;color:#6b7280">${escapeHtml(MAILING_ADDRESS)}</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:28px 8px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;background:#ffffff;border:1px solid #e3e6ea;border-radius:14px">
      <tr><td style="padding:24px 28px 4px;font-size:20px;font-weight:800;color:#2457d6">TCG Price Drops</td></tr>
      <tr><td style="padding:6px 28px 4px"><h1 style="margin:0;font-size:19px;line-height:1.3;color:#111827">${rows.length} real price drops this week</h1></td></tr>
      ${lastRow}
      ${items}
      ${note}
      ${alertRow}
      ${prem}
      ${deal}
      ${footer}
    </table></td></tr></table></body></html>`;
  const text = [
    subject,
    "",
    ...(o.last ? [lastLine, ""] : []),
    ...rows.map((r) => `${r.name} (${r.siteName}): ${r.now}${r.was ? `, was ${r.was}` : ""}, down ${r.pct}%\n${r.href}`),
    "",
    `Lowest in-stock price at ${label} stores, this week against last week, before postage. Check before you buy.`,
    "",
    watch,
    "",
    ...(o.premium ? [`${o.premium.title}: ${o.premium.line} ${o.premium.href}`, ""] : []),
    `TCG Deals & Restocks, our free Discord: ${invite}`,
    "",
    ...(o.howOftenUrl ? [`Once a month instead: ${o.howOftenUrl}`] : []),
    `Unsubscribe: ${o.unsubUrl}`,
    "",
    MAILING_ADDRESS,
  ].join("\n");
  return { subject, html, text, headers: { "List-Unsubscribe": `<${o.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}
