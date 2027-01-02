// The two emails the shared alert service sends for a sister site: the
// double opt-in confirmation and the price alert. Branded as the SISTER site
// (its name and colour), sent from RiftCompare's verified domain, and saying so
// in the footer. Every product name, path and deal comes from the site's own
// feed; the confirmation carries nothing a form typed but the numbers.
import { MAILING_ADDRESS, mailingAddressRow } from "../mailing-address";
import { discordInvite, telegramChannel } from "./discord";
import { escapeHtml } from "../email";
import { giveawayFor, giveawayState, sitePath, sydneyDate, type GiveawaySite } from "../giveaway";
import { SITE_URL } from "../site";
import { impactUrl } from "../affiliate";
import { cyberBannerState, cyberBannerText } from "../tcgplayer-cyber";
import { REGION_CURRENCY, sisterSite, type SisterAlertSite, type SisterRegion } from "./sites";
import { resolvePath, type FeedDeal } from "./feed";
import { RESTOCK_TARGET_CENTS } from "./evaluate";

export const LOCALE: Record<SisterRegion, string> = { US: "en-US", UK: "en-GB", CA: "en-CA", AU: "en-AU", NZ: "en-NZ", EU: "en-IE", SG: "en-SG", KR: "en-US" };
export const REGION_LABEL: Record<SisterRegion, string> = { US: "US", UK: "UK", CA: "Canadian", AU: "Australian", NZ: "NZ", EU: "EU", SG: "Singapore", KR: "US" };

export function money(cents: number, region: SisterRegion): string {
  const cur = REGION_CURRENCY[region];
  const s = new Intl.NumberFormat(LOCALE[region], { style: "currency", currency: cur, currencyDisplay: "narrowSymbol" }).format(cents / 100);
  // "$" alone is ambiguous across US/CA/AU/NZ/SG: prefix the country, as the sites do.
  if (cur === "USD") return `US${s}`;
  if (cur === "CAD") return `CA${s}`;
  if (cur === "AUD") return `A${s}`;
  if (cur === "NZD") return `NZ${s}`;
  if (cur === "SGD") return `S${s}`;
  return s;
}

/**
 * Sites whose next.config.js rewrites /account-service/alerts/<confirm|manage|unsubscribe> to this service (owner, 2026-11-19: the
 * visitor never lands on another site's address). Their mail links use the site's own address; add a key only once that site's
 * rewrite is live in production. All eleven checked live on 2026-11-21 (each returned this service's "That link has expired" page).
 */
export const ON_SITE_ALERT_LINKS: ReadonlySet<string> = new Set<string>([
  "dex",
  "mtg",
  "tcgprices",
  "gundam",
  "ygo",
  "lorcana",
  "cyberpunk",
  "wargame",
  "wax",
  "scent",
  "kaeyoung",
  "brick",
  // FabCompare and SWUCompare (2026-12-18) ship the /account-service rewrite in their first release, so their mail links start on-site.
  "fab",
  "swu",
]);

export const serviceUrl = (path: string, token: string, site?: Pick<SisterAlertSite, "key" | "url">) =>
  site && ON_SITE_ALERT_LINKS.has(site.key)
    ? `${site.url}/account-service/alerts/${path}?t=${encodeURIComponent(token)}`
    : `${SITE_URL}/api/sister-alerts/${path}?t=${encodeURIComponent(token)}`;

/** A site link with the alert's attribution. */
export function siteLink(site: SisterAlertSite, path: string, campaign: string, region = "us"): string {
  const u = new URL(resolvePath(path, region), site.url);
  u.searchParams.set("utm_source", "alert-email");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", campaign);
  return u.toString();
}

/** One line asking for feedback (owner, 2026-11-18: "we need more feedback"): the site's own /feedback form, no reply address needed. */
export function feedbackAsk(site: SisterAlertSite, campaign: string): string {
  return `What would make ${escapeHtml(site.name)} better? <a href="${escapeHtml(siteLink(site, "/feedback", campaign))}" style="color:#4b5563;font-weight:700">Tell us in a sentence</a>.`;
}

export function shell(site: SisterAlertSite, heading: string, inner: string, footer: string, preheader: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:28px 8px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;background:#ffffff;border:1px solid #e3e6ea;border-radius:14px">
      <tr><td style="padding:24px 28px 4px;font-size:20px;font-weight:800;color:${site.color}">${escapeHtml(site.name)}</td></tr>
      <tr><td style="padding:6px 28px 4px"><h1 style="margin:0;font-size:19px;line-height:1.3;color:#111827">${heading}</h1></td></tr>
      ${inner}
      ${footer}
      ${mailingAddressRow("#6b7280", 28)}
    </table></td></tr></table></body></html>`;
}

export const button = (site: SisterAlertSite, href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background:${site.color};color:#ffffff;font-weight:700;text-decoration:none;padding:11px 20px;border-radius:9px">${escapeHtml(label)}</a>`;

export interface BuiltMail {
  subject: string;
  html: string;
  text: string;
}

export function buildConfirmEmail(siteKey: string, token: string, targetCents: number, region: SisterRegion, weekly = false, alsoRestock = false): BuiltMail {
  const site = sisterSite(siteKey)!;
  const url = serviceUrl("confirm", token, site);
  const restock = targetCents >= RESTOCK_TARGET_CENTS;
  const target = money(targetCents, region);
  const what = restock ? `when a sold-out product is back in stock at ${REGION_LABEL[region]} stores` : `when a product drops to ${target} or less at ${REGION_LABEL[region]} stores${alsoRestock ? ", or is back in stock after selling out" : ""}`;
  const subject = `Confirm your ${site.name} price alert`;
  const inner = `
    <tr><td style="padding:8px 28px 6px;font-size:14px;line-height:1.6;color:#374151">Someone, hopefully you, asked ${escapeHtml(site.name)} to email this address ${escapeHtml(what)}${weekly ? `, and to send its biggest price drops once a week` : ""}. Confirm and we'll start checking prices every day.</td></tr>
    <tr><td style="padding:10px 28px 18px">${button(site, url, "Confirm my price alert")}</td></tr>
    <tr><td style="padding:0 28px 18px;font-size:13px;line-height:1.6;color:#6b7280">You only confirm once: alerts you add later on any of our sites start straight away. If you didn't ask for this, ignore this email and nothing will be sent.</td></tr>`;
  const footer = `<tr><td style="padding:14px 28px 22px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">${escapeHtml(site.name)} price alerts are sent by ${senderOf(site)}.</td></tr>`;
  const text = `${subject}\n\nSomeone, hopefully you, asked ${site.name} to email this address ${what}${weekly ? ", and to send its biggest price drops once a week" : ""}.\n\nConfirm: ${url}\n\nIf you didn't ask for this, ignore this email and nothing will be sent.`;
  return { subject, html: shell(site, "Confirm your price alert", inner, footer, `One click and we'll watch the price for you.`), text };
}

/** The confirmation for a weekly-drops sign-up that came with no price alert (the sites' "weekly price drops" box, 2026-11-12). */
export function buildWeeklyConfirmEmail(siteKey: string, token: string, region: SisterRegion): BuiltMail {
  const site = sisterSite(siteKey)!;
  const url = serviceUrl("confirm", token, site);
  const subject = `Confirm your ${site.name} weekly price drops`;
  const inner = `
    <tr><td style="padding:8px 28px 6px;font-size:14px;line-height:1.6;color:#374151">Someone, hopefully you, asked ${escapeHtml(site.name)} to email this address its biggest price drops at ${REGION_LABEL[region]} stores, once a week. Confirm and the next edition comes to you.</td></tr>
    <tr><td style="padding:10px 28px 18px">${button(site, url, "Confirm my weekly email")}</td></tr>
    <tr><td style="padding:0 28px 18px;font-size:13px;line-height:1.6;color:#6b7280">One email a week, real store prices only, and every email has a link to stop it. If you didn't ask for this, ignore this email and nothing will be sent.</td></tr>`;
  const footer = `<tr><td style="padding:14px 28px 22px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">${escapeHtml(site.name)} emails are sent by ${senderOf(site)}.</td></tr>`;
  const text = `${subject}\n\nSomeone, hopefully you, asked ${site.name} to email this address its biggest price drops at ${REGION_LABEL[region]} stores, once a week.\n\nConfirm: ${url}\n\nOne email a week, and every email has a link to stop it. If you didn't ask for this, ignore this email and nothing will be sent.`;
  return { subject, html: shell(site, "Confirm your weekly email", inner, footer, `One click and the weekly price drops come to you.`), text };
}

export interface FiredAlert {
  id: string;
  site: string;
  name: string;
  path: string;
  region: SisterRegion;
  priceCents: number;
  targetCents: number;
  /** A back-in-stock watch (evaluate.ts RESTOCK_TARGET_CENTS): the email says it is back, not that a price dropped. */
  restock?: boolean;
  /** Boxes and cases (owner, 2026-12-18): this box's case, from the same feed, with its own lowest in-stock store price here. */
  kase?: { name: string; path: string; priceCents: number };
}

/** The case line under a box's price: the case's own in-stock store price, never a guessed per-box figure. */
export function caseLine(site: SisterAlertSite, a: FiredAlert): { html: string; text: string } | null {
  if (!a.kase) return null;
  const link = siteLink(site, a.kase.path, "email-case", a.region);
  const price = money(a.kase.priceCents, a.region);
  return {
    html: `<div style="margin-top:6px;font-size:13px;color:#374151">Buying more than one? <a href="${escapeHtml(link)}" style="color:#111827;font-weight:600">${escapeHtml(a.kase.name)}</a> is ${escapeHtml(price)} at ${REGION_LABEL[a.region]} stores today.</div>`,
    text: `Buying more than one? ${a.kase.name} is ${price} at ${REGION_LABEL[a.region]} stores today: ${link}`,
  };
}

export interface DealPick {
  site: SisterAlertSite;
  deal: FeedDeal;
}

function friendLink(site: SisterAlertSite, a: FiredAlert): string {
  const subject = `${a.name} is down to ${money(a.priceCents, a.region)}`;
  const body = `Thought you'd want this: ${a.name} is ${money(a.priceCents, a.region)} on ${site.name}.\n\n${siteLink(site, a.path, "alert-share", a.region)}`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** One email per address per run: every alert of one site that fired, plus at most one deal from a sister of the same group. */
export function buildAlertEmail(siteKey: string, fired: FiredAlert[], token: string, deal: DealPick | null): BuiltMail {
  const site = sisterSite(siteKey)!;
  const rows = fired.slice(0, 10);
  const first = rows[0]!;
  const allRestock = rows.every((a) => a.restock);
  const subject =
    rows.length === 1
      ? first.restock
        ? `Back in stock: ${first.name} from ${money(first.priceCents, first.region)}`
        : `Price drop: ${first.name} is now ${money(first.priceCents, first.region)}`
      : allRestock
        ? `${rows.length} of your ${site.name} products are back in stock`
        : (rows.some((a) => a.restock) ? `${rows.length} of your ${site.name} alerts fired` : `${rows.length} of your ${site.name} price alerts hit their target`);
  const items = rows
    .map((a) => {
      const link = siteLink(site, a.path, "sister-alert", a.region);
      return `<tr><td style="padding:10px 28px 4px">
        <div style="border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px">
          <div style="font-size:15px;font-weight:700;color:#111827">${escapeHtml(a.name)}</div>
          <div style="margin-top:4px;font-size:14px;color:#374151">${a.restock ? `Back in stock at ${REGION_LABEL[a.region]} stores from <strong style="color:#047857">${escapeHtml(money(a.priceCents, a.region))}</strong>` : `Now <strong style="color:#047857">${escapeHtml(money(a.priceCents, a.region))}</strong> at ${REGION_LABEL[a.region]} stores · your alert: ${escapeHtml(money(a.targetCents, a.region))} or less`}</div>
          ${caseLine(site, a)?.html ?? ""}
          <div style="margin-top:10px">${button(site, link, "Compare store prices")}</div>
          <div style="margin-top:8px;font-size:12px"><a href="${escapeHtml(friendLink(site, a))}" style="color:#4b5563">Send this to a friend</a> · <a href="${escapeHtml(serviceUrl("manage", token, site) + `&stop=${encodeURIComponent(a.id)}`)}" style="color:#4b5563">Stop this alert</a></div>
        </div></td></tr>`;
    })
    .join("");
  const dealHtml = deal
    ? `<tr><td style="padding:14px 28px 4px">
        <div style="background:#f9fafb;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.55;color:#374151">
          <div style="font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">A deal on ${escapeHtml(deal.site.name)}, our sister site</div>
          <a href="${escapeHtml(siteLink(deal.site, deal.deal.u, `sister-deal-from-${site.key}`, deal.deal.r))}" style="color:#111827;font-weight:700;text-decoration:none">${escapeHtml(deal.deal.n)}</a>
          · ${escapeHtml(money(deal.deal.p, deal.deal.r))}${deal.deal.ref && deal.deal.refLabel ? ` (${escapeHtml(deal.deal.refLabel)} ${escapeHtml(money(deal.deal.ref, deal.deal.r))})` : ""}
        </div></td></tr>`
    : "";
  const note = `<tr><td style="padding:10px 28px 16px;font-size:12px;line-height:1.6;color:#6b7280">Prices are the lowest in-stock store price we saw today, before postage. Stores change prices quickly, so check before you buy.<br/>${feedbackAsk(site, "sister-alert")}</td></tr>`;
  const footer = `<tr><td style="padding:14px 28px 22px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">You're getting this because you set a price alert on ${escapeHtml(site.name)}. <a href="${escapeHtml(serviceUrl("manage", token, site))}" style="color:#4b5563">Manage your alerts</a> · <a href="${escapeHtml(serviceUrl("manage", token, site) + "&stop=all")}" style="color:#4b5563">Unsubscribe from all</a><br/><a href="${escapeHtml(serviceUrl("manage", token, site) + `&weekly=${encodeURIComponent(site.key)}`)}" style="color:#4b5563">Get ${escapeHtml(site.name)}'s biggest price drops once a week</a><br/>${tcgplayerSaleLine(site.key)?.html ?? ""}${sisterGiveawayLine(site.key)?.html ?? ""}${discordLine(site.key)}Sent by ${senderOf(site)}.</td></tr>`;
  const invite = discordInvite(site.key);
  const text = [
    subject,
    "",
    ...rows.map((a) => `${a.name}: ${a.restock ? `back in stock from ${money(a.priceCents, a.region)}` : `now ${money(a.priceCents, a.region)} (your alert: ${money(a.targetCents, a.region)} or less)`}\n${siteLink(site, a.path, "sister-alert", a.region)}${caseLine(site, a) ? `\n${caseLine(site, a)!.text}` : ""}`),
    deal ? `\nA deal on ${deal.site.name}: ${deal.deal.n}, ${money(deal.deal.p, deal.deal.r)}\n${siteLink(deal.site, deal.deal.u, `sister-deal-from-${site.key}`, deal.deal.r)}` : "",
    `\nWhat would make ${site.name} better? Tell us in a sentence: ${siteLink(site, "/feedback", "sister-alert")}`,
    `\nManage or stop your alerts: ${serviceUrl("manage", token, site)}`,
    tcgplayerSaleLine(site.key) ? `\n${tcgplayerSaleLine(site.key)!.text}` : "",
    sisterGiveawayLine(site.key) ? `\n${sisterGiveawayLine(site.key)!.text}` : "",
    invite ? `\n${discordText(site.key)}` : "",
    `\n${MAILING_ADDRESS}`,
  ].join("\n");
  const heading = allRestock ? (rows.length === 1 ? "It's back in stock" : `${rows.length} products are back in stock`) : rows.length === 1 ? "Your price alert hit its target" : rows.some((a) => a.restock) ? `${rows.length} alerts fired` : `${rows.length} price alerts hit their target`;
  return { subject, html: shell(site, heading, items + dealHtml + note, footer, `${first.name}: ${money(first.priceCents, first.region)}`), text };
}

/** RFC 8058 one-click unsubscribe headers. */
export function listUnsubscribeHeaders(token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${serviceUrl("unsubscribe", token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** Who the footer says sent it. Never RiftCompare (owner, 2026-11-19: no RiftCompare name or logo anywhere in another site's sign-up,
 * sign-in or alert mail), so every site, quiet or not, reads "our shared alert service". */
export function senderOf(_site: SisterAlertSite): string {
  return "our shared alert service";
}

/**
 * The sites with a sending domain of their own, verified in Resend on 2 January 2027 (owner: "we now get more domains … I'll let you
 * decide"): the address in the sender line is then the site the reader signed up on, and each site's reputation is its own. Add one
 * ONLY once Resend shows it Verified. A site not here (Lorcana's domain sits in another Resend team) keeps the shared address.
 */
export const OWN_SENDER_DOMAINS: Readonly<Record<string, string>> = {
  dex: "dexcompare.io",
  mtg: "mtgcompare.app",
  tcgprices: "tcgprices.app",
  ygo: "ygocompare.com",
  cyberpunk: "cyberpunkcompare.com",
  gundam: "gundamcompare.com",
  brick: "brickcompare.app",
};

/** "MTG Compare alerts <alerts@mtgcompare.app>", or the sister's name on RiftCompare's sender for a site with no domain of its own. */
export function fromFor(site: SisterAlertSite, env: Record<string, string | undefined> = process.env): string {
  const own = OWN_SENDER_DOMAINS[site.key];
  return own ? `${site.name} alerts <alerts@${own}>` : sharedFromFor(site, env);
}

/** The sister's name on RiftCompare's verified sender: what a refused own-domain send falls back to (send.ts). */
export function sharedFromFor(site: SisterAlertSite, env: Record<string, string | undefined> = process.env): string {
  const raw = env.EMAIL_FROM ?? "noreply@riftcompare.com";
  const addr = /<([^>]+)>/.exec(raw)?.[1] ?? raw.trim();
  return `${site.name} alerts <${addr}>`;
}

// TCGplayer's Cyber Weekend sale (owner, 2026-11-27: "capture this opportunity with TCG Player"), one labelled line in the alert and
// weekly emails of the sites TCGplayer sells, only while the sale is on (lib/tcgplayer-cyber.ts: 9AM New York 27 Nov to 11PM 30 Nov).
// Inside the emails people already asked for: no extra send. Never in a wargame, sports, figure, scent or K-beauty email.
const TCGPLAYER_SISTERS = new Set(["dex", "mtg", "gundam", "lorcana", "ygo", "cyberpunk", "bandai", "tcgprices", "fab", "swu"]);

export function tcgplayerSaleLine(siteKey: string, now: Date = new Date()): { html: string; text: string; url: string } | null {
  if (!TCGPLAYER_SISTERS.has(siteKey) || cyberBannerState(now.getTime()) !== "on") return null;
  const url = impactUrl("https://www.tcgplayer.com/", `email-${siteKey}-cyber`);
  const { head, line } = cyberBannerText("on");
  return {
    url,
    html: `<span style="color:#6b7280">Ad ·</span> <a href="${escapeHtml(url)}" rel="sponsored" style="color:#4b5563;font-weight:700">${escapeHtml(head)}</a>: ${escapeHtml(line)}<br/>`,
    text: `Ad: ${head}, ${line} ${url}`,
  };
}

/** One footer line inviting a card site's subscribers to the Discord hub; empty for the other sites. */
/** "Get these first on Discord or Telegram" (2026-11-21): the site's own hub invite (its uses count per site) and the channel. */
// The site's own giveaway, one line in the footer of its alert and weekly emails while it is open (owner, 2026-11-23: "Is there
// anything we can do similar for Dex Compare and MTG Compare as well?"). Rift's own alert emails carry the same line
// (lib/email.ts giveawayLine). Not a prompt: it sits in the footer, and it is gone by itself once the giveaway closes.
const GIVEAWAY_SITE_KEYS: readonly string[] = ["dex", "mtg", "ygo", "op", "tcgprices"];
export function sisterGiveawayLine(siteKey: string, now: Date = new Date()): { html: string; text: string } | null {
  if (!GIVEAWAY_SITE_KEYS.includes(siteKey)) return null;
  const g = giveawayFor(siteKey as GiveawaySite, now);
  if (!g || giveawayState(g, now) !== "open") return null;
  const url = `${sitePath(g)}?utm_source=email&utm_medium=email&utm_campaign=giveaway-footer`;
  const closes = sydneyDate(g.closesAt).replace(/ 20\d\d$/, "");
  return {
    html: `Free giveaway: <a href="${escapeHtml(url)}" style="color:#4b5563">${escapeHtml(g.title)}</a> (worldwide, closes ${escapeHtml(closes)})<br/>`,
    text: `Free giveaway, ${g.title} (worldwide, closes ${closes}): ${url}`,
  };
}

export function discordLine(siteKey: string): string {
  const invite = discordInvite(siteKey);
  const tg = telegramChannel(siteKey);
  if (!invite) return "";
  const a = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:#4b5563">${label}</a>`;
  return `Get these first on ${a(invite, "Discord")}${tg ? ` or ${a(tg, "Telegram")}` : ""}<br/>`;
}

/** The same line for the plain-text part, or null. */
export function discordText(siteKey: string): string | null {
  const invite = discordInvite(siteKey);
  if (!invite) return null;
  const tg = telegramChannel(siteKey);
  return `Get these first on Discord: ${invite}${tg ? `\nor Telegram: ${tg}` : ""}`;
}
