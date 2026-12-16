// "PICK ONE TO WATCH" (owner, 2026-12-11: "what can we do about all these users"; thread "Ideas to monetize registered users").
// The census that day: 1,102 accounts, 621 of the 806 aged 8-120 days had set up nothing, and those come back after their first
// week 20% of the time against 58% for an account with one watch or alert. So ONE email to each account that watches nothing:
// the three products people on its own site click most, each with a Watch button. Nothing is sold in it and no price is written
// by hand; every figure is today's lowest store price from the site's own data.
//
// This file is the pure half (no database, no mail, no network): who gets it, which three products, the signed link, the email.
// lib/watch-starter-server.ts reads the data and sends; lib/watch-starter-pages.ts serves the link.
//
// AUDIENCE (starterAudience): verified accounts at least MIN_AGE_DAYS old, not admins or seed personas, not opted out of
// announcements, never sent this before (Counter `wst:<userId>`), and watching NOTHING: no card alert, sealed, deck or graded
// watch, no sister-site alert, no collection. Deduped by address. Its site is the one it signed up on (signupSource
// "sister:<key>…"), RiftCompare otherwise; an account from a site this email does not serve (paused, merged, or with no alert
// feed) is counted under `unsupported` and left alone.
//
// THE LINK (signStarter / verifyStarter): HMAC-SHA256, key derived from AUTH_SECRET with its own label (no new env var; it can
// never be replayed as a session or an alert action), over the account, site, product, region and expiry (45 days). It names
// one product for one account and can do one thing: add that watch. A GET only shows a button (mail scanners open links);
// the button's POST adds the watch. Sister links ride the site's own /account-service/alerts/confirm rewrite, so a DexCompare
// member never lands on another site's address.
import { createHmac, timingSafeEqual } from "node:crypto";
import { authSecret } from "./auth-secret";
import { escapeHtml } from "./email";
import { MAILING_ADDRESS } from "./mailing-address";
import { formatMoney } from "./format";
import { REGION_CURRENCY, SISTER_REGIONS, sisterSite, type SisterRegion } from "./sister-alerts/sites";
import { resolvePath } from "./sister-alerts/feed";
import { SITE_URL } from "./site";

export const STARTER_CAMPAIGN = "watch-starter-2026-12";
export const STARTER_COUNTER_PREFIX = "wst:";
export const starterCounterKey = (userId: string) => `${STARTER_COUNTER_PREFIX}${userId}`;
/** One row per account that set a watch from this email's button (value = unix seconds of the first tap). */
export const STARTER_TAP_PREFIX = "wsw:";
export const starterTapKey = (userId: string) => `${STARTER_TAP_PREFIX}${userId}`;
export const MIN_AGE_DAYS = 3;
export const PICKS = 3;
export const DEFAULT_BATCH = 90;
/** Brevo's free plan is 300 a day and the alert emails share it. */
export const MAX_BATCH = 200;
export const STARTER_TTL_MS = 45 * 24 * 60 * 60 * 1000;
export const STARTER_UTM = `utm_source=watch-starter&utm_medium=email&utm_campaign=${STARTER_CAMPAIGN}`;

/** The sister sites this email serves: the card sites that publish an alert feed and still run. YGO Compare and BandaiCompare
 *  merged into TCG Prices; SportsCardCompare, FigureCompare and MotorCompare are paused (owner, 2026-12-09). */
export const STARTER_SISTERS = ["dex", "mtg", "tcgprices", "lorcana", "cyberpunk", "gundam", "scent", "kaeyoung", "wargame", "brick"] as const;
export type StarterSite = "rift" | (typeof STARTER_SISTERS)[number];
const SISTER_SET = new Set<string>(STARTER_SISTERS);

/** The earnings report's site keys (lib/earnings/sites.ts) where they differ from the alert service's. */
export const CLICK_KEY: Record<string, string> = { rift: "rc", scent: "sc", kaeyoung: "ky", wargame: "wgc" };

const RIFT_MARKETS = ["AU", "US", "UK", "SG", "CA", "EU"] as const;

/** The site an account belongs to: "sister:<key>…" names it; no prefix is RiftCompare; any other sister is unsupported (null). */
export function starterSiteOf(signupSource: string | null | undefined): StarterSite | null {
  const m = typeof signupSource === "string" ? /^sister:([a-z0-9]+)/.exec(signupSource) : null;
  if (!m) return "rift";
  return SISTER_SET.has(m[1]!) ? (m[1] as StarterSite) : null;
}

/** The account's region on its site: its saved country when the site sells there, else the US. */
export function starterRegionOf(site: StarterSite, preferredCountry: string | null | undefined): string {
  const c = (preferredCountry ?? "").toUpperCase();
  const allowed: readonly string[] = site === "rift" ? RIFT_MARKETS : SISTER_REGIONS;
  return allowed.includes(c) ? c : "US";
}

export interface StarterUserRow {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  emailVerified: Date | null;
  signupSource: string | null;
  preferredCountry: string | null;
  createdAt: Date;
}

export interface StarterRecipient {
  user: StarterUserRow;
  site: StarterSite;
  region: string;
}

export interface StarterAudience {
  registered: number;
  tooNew: number;
  unverified: number;
  optedOut: number;
  alreadySent: number;
  watching: number;
  unsupported: number;
  pending: StarterRecipient[];
  bySite: Record<string, number>;
}

/**
 * Who gets the email, newest accounts first. `watching` holds the lowercased addresses and the user ids that already have
 * any watch, alert or collection; `isSeed` is lib/premium.ts isSeedEmail. Pure.
 */
export function starterAudience(
  rows: readonly StarterUserRow[],
  o: { sent: Set<string>; optedOut: Set<string>; watchingIds: Set<string>; watchingEmails: Set<string>; isSeed: (email: string) => boolean; now: number },
): StarterAudience {
  const out: StarterAudience = { registered: 0, tooNew: 0, unverified: 0, optedOut: 0, alreadySent: 0, watching: 0, unsupported: 0, pending: [], bySite: {} };
  const seen = new Set<string>();
  const minAge = MIN_AGE_DAYS * 86_400_000;
  for (const u of [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const key = u.email.trim().toLowerCase();
    if (!key || seen.has(key) || u.isAdmin || o.isSeed(key)) continue;
    seen.add(key);
    out.registered++;
    if (!u.emailVerified) {
      out.unverified++;
      continue;
    }
    if (o.now - u.createdAt.getTime() < minAge) {
      out.tooNew++;
      continue;
    }
    if (o.optedOut.has(key)) {
      out.optedOut++;
      continue;
    }
    if (o.sent.has(starterCounterKey(u.id))) {
      out.alreadySent++;
      continue;
    }
    if (o.watchingIds.has(u.id) || o.watchingEmails.has(key)) {
      out.watching++;
      continue;
    }
    const site = starterSiteOf(u.signupSource);
    if (!site) {
      out.unsupported++;
      continue;
    }
    out.pending.push({ user: u, site, region: starterRegionOf(site, u.preferredCountry) });
    out.bySite[site] = (out.bySite[site] ?? 0) + 1;
  }
  return out;
}

// ── The three products ──────────────────────────────────────────────────────

export interface StarterPick {
  /** The sister feed's product id, or RiftCompare's sealed group key. */
  id: string;
  name: string;
  /** The product page's path on its site, region resolved. */
  path: string;
  priceCents: number;
}

export interface Candidate {
  id: string;
  name: string;
  /** The page path as the site serves it ("/{r}/p/slug" in a feed; "/sealed/slug" on RiftCompare). */
  path: string;
  /** Lowest store price per region, cents. */
  prices: Partial<Record<string, number>>;
}

/** The last path segment, the key the click counts use ("/{r}/p/delta-reign-booster-box" → "delta-reign-booster-box"). */
export const slugOf = (path: string) => path.split("?")[0]!.split("/").filter(Boolean).pop() ?? path;

/**
 * The `n` most-wanted products with a price in `region`: ranked by the demand map (slug or path → [28 days, 7 days]),
 * 7 days first, ties broken by 28 days, then name. A product nobody clicked is never picked: an empty map picks nothing. Pure.
 */
export function pickProducts(cands: readonly Candidate[], demand: Record<string, [number, number]>, region: string, n = PICKS): StarterPick[] {
  const score = (c: Candidate): [number, number] => {
    const a = demand[slugOf(c.path)] ?? [0, 0];
    const b = demand[c.path] ?? [0, 0];
    return [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  };
  return cands
    .map((c) => ({ c, s: score(c), p: c.prices[region] }))
    .filter((x) => typeof x.p === "number" && x.p > 0 && (x.s[0] > 0 || x.s[1] > 0))
    .sort((a, b) => b.s[1] - a.s[1] || b.s[0] - a.s[0] || a.c.name.localeCompare(b.c.name))
    .slice(0, n)
    .map(({ c, p }) => ({ id: c.id, name: c.name, path: resolvePath(c.path, region), priceCents: p as number }));
}

// ── The signed link ─────────────────────────────────────────────────────────

const LABEL = "watch-starter:v1";
let derivedKey: Buffer | null = null;
const key = () => (derivedKey ??= createHmac("sha256", Buffer.from(authSecret())).update(LABEL).digest());
const mac = (payload: string) => createHmac("sha256", key()).update(payload).digest();

export interface StarterClaims {
  userId: string;
  site: StarterSite;
  productId: string;
  region: string;
  /** The price the email showed (cents): the alert's target is set from it, so the link never reads a feed. */
  priceCents: number;
  exp: number;
}

/** Tokens start "ws1." so the sister confirm route can tell one from an address token. */
export const STARTER_TOKEN_PREFIX = "ws1.";
const SAFE = /^[A-Za-z0-9._:|\- ]{1,120}$/;

export function signStarter(c: Omit<StarterClaims, "exp">, now: Date = new Date()): string {
  if (![c.userId, c.site, c.productId, c.region].every((x) => SAFE.test(x) && !x.includes("\n"))) throw new Error("not signable");
  if (!Number.isInteger(c.priceCents) || c.priceCents <= 0) throw new Error("not signable");
  const exp = Math.floor((now.getTime() + STARTER_TTL_MS) / 1000);
  const payload = JSON.stringify([c.userId, c.site, c.productId, c.region, c.priceCents, exp]);
  return `${STARTER_TOKEN_PREFIX}${Buffer.from(payload).toString("base64url")}.${mac(payload).toString("base64url")}`;
}

export function verifyStarter(token: string | null | undefined, now: Date = new Date()): StarterClaims | null {
  if (!token || token.length > 600 || !token.startsWith(STARTER_TOKEN_PREFIX)) return null;
  const [p, s, extra] = token.slice(STARTER_TOKEN_PREFIX.length).split(".");
  if (!p || !s || extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(p) || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const payload = Buffer.from(p, "base64url").toString("utf8");
  const given = Buffer.from(s, "base64url");
  const want = mac(payload);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  let arr: unknown;
  try {
    arr = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!Array.isArray(arr) || arr.length !== 6) return null;
  const [userId, site, productId, region, priceCents, exp] = arr as [string, string, string, string, number, number];
  if (![userId, site, productId, region].every((x) => typeof x === "string")) return null;
  if (typeof exp !== "number" || exp * 1000 < now.getTime()) return null;
  if (!Number.isInteger(priceCents) || priceCents <= 0) return null;
  if (site !== "rift" && !SISTER_SET.has(site)) return null;
  return { userId, site: site as StarterSite, productId, region, priceCents, exp };
}

/** Where the Watch button goes: the sister site's own rewrite of the alert service, or RiftCompare's route. */
export function starterLink(site: StarterSite, token: string): string {
  if (site === "rift") return `${SITE_URL}/api/watch-starter?t=${encodeURIComponent(token)}`;
  const s = sisterSite(site)!;
  return `${s.url}/account-service/alerts/confirm?t=${encodeURIComponent(token)}`;
}

// ── The email ───────────────────────────────────────────────────────────────

export interface StarterBrand {
  name: string;
  url: string;
  color: string;
}

export function brandOf(site: StarterSite): StarterBrand {
  if (site === "rift") return { name: "RiftCompare", url: SITE_URL, color: "#1ea65c" };
  const s = sisterSite(site)!;
  return { name: s.name, url: s.url, color: s.color };
}

export function moneyIn(cents: number, site: StarterSite, region: string): string {
  const cur = site === "rift" ? ({ AU: "AUD", US: "USD", UK: "GBP", SG: "SGD", CA: "CAD", EU: "EUR" } as Record<string, string>)[region] ?? "USD" : REGION_CURRENCY[region as SisterRegion] ?? "USD";
  return formatMoney(cents, cur);
}

export interface StarterEmail {
  subject: string;
  html: string;
  text: string;
}

export function buildStarterEmail(o: {
  site: StarterSite;
  region: string;
  displayName: string;
  picks: readonly (StarterPick & { watchUrl: string })[];
  unsubUrl: string;
}): StarterEmail {
  const b = brandOf(o.site);
  const first = (o.displayName || "").trim().split(/\s+/)[0] ?? "";
  const hi = first && first.length <= 30 && !/@/.test(first) ? `Hi ${escapeHtml(first)},` : "Hi,";
  const pageUrl = (path: string) => {
    const u = new URL(path, b.url);
    for (const kv of STARTER_UTM.split("&")) {
      const [k, v] = kv.split("=");
      u.searchParams.set(k!, v!);
    }
    return u.toString();
  };
  const what = o.site === "rift" ? "its price drops by 10%" : "its price drops by 10% or it comes back in stock";
  const rows = o.picks
    .map(
      (p) => `<tr><td style="padding:12px 0;border-top:1px solid #eef0f2">
  <a href="${escapeHtml(pageUrl(p.path))}" style="color:#111827;font-weight:700;text-decoration:none">${escapeHtml(p.name)}</a><br/>
  <span style="color:#6b7280;font-size:13px">From ${escapeHtml(moneyIn(p.priceCents, o.site, o.region))} today at the cheapest store we track</span>
</td><td style="padding:12px 0 12px 12px;border-top:1px solid #eef0f2;text-align:right;white-space:nowrap">
  <a href="${escapeHtml(p.watchUrl)}" style="display:inline-block;background:${b.color};color:#fff;font-weight:700;text-decoration:none;padding:9px 16px;border-radius:9px">Watch</a>
</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e3e6ea;border-radius:14px">
<tr><td style="padding:22px 28px 6px;font-size:18px;font-weight:800;color:${b.color}">${escapeHtml(b.name)}</td></tr>
<tr><td style="padding:6px 28px;font-size:15px;line-height:1.6;color:#111827">${hi}<br/>You have a ${escapeHtml(b.name)} account but you're not watching anything yet. Pick one of the three products people here are clicking most this week, tap <strong>Watch</strong>, and we'll email you when ${what}. That's all it does.</td></tr>
<tr><td style="padding:6px 28px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.5">${rows}</table></td></tr>
<tr><td style="padding:0 28px 18px;font-size:13px;line-height:1.6;color:#6b7280">One tap adds it to your account. You can stop it from any alert email. We won't send this email again.</td></tr>
<tr><td style="padding:14px 28px 18px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280">You're getting this once because you made an account on ${escapeHtml(b.name)}. <a href="${escapeHtml(o.unsubUrl)}" style="color:#4b5563">Unsubscribe from announcements</a><br/>${escapeHtml(MAILING_ADDRESS)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    `${first ? `Hi ${first},` : "Hi,"}`,
    "",
    `You have a ${b.name} account but you're not watching anything yet. Pick one of the three products people here are clicking most this week and we'll email you when ${what}.`,
    "",
    ...o.picks.flatMap((p) => [`${p.name}: from ${moneyIn(p.priceCents, o.site, o.region)} today`, `  Watch: ${p.watchUrl}`, `  Prices: ${pageUrl(p.path)}`, ""]),
    "We won't send this email again.",
    `Unsubscribe from announcements: ${o.unsubUrl}`,
    MAILING_ADDRESS,
  ].join("\n");
  return { subject: `Pick one to watch on ${b.name}`, html, text };
}
