// DEXCOMPARE PREMIUM IS A REGISTERED RIFTCOMPARE PREMIUM ACCOUNT (2026-11-10,
// owner: "one account for both … whatever's easier"). DECISIONS.md, "DexCompare
// Premium". DexCompare has no accounts, no Stripe and no database, so it holds
// nothing: the member signs in HERE (the ordinary RiftCompare session), this
// file signs a long-lived "premium session" token for that address and the
// browser hands it back to DexCompare, which keeps it in localStorage and asks
// /api/sister-premium/* what it is worth. Every call re-reads the account, so
// a lapsed subscription stops working at once and no entitlement is copied.
//
// The token is an EdDSA JWT signed with the same key as the sister sign-in
// links (lib/sister-sign-in.ts) but carries `use: "premium-session"`, which a
// sign-in link never has, so one can never stand in for the other. It names
// ONE site (aud) and an address (sub); it grants nothing by itself.
import { grantFreeWeekIfNew } from "./premium-free-week-server";
import { SignJWT, createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";
import { sisterKeyPair, SISTER_SIGN_IN_ISSUER } from "./sister-sign-in";
import { isPremium } from "./premium";
import { planLevel, type PlanLevel } from "./plan-level";
import { prisma } from "./db";
import type { SisterAlertSite } from "./sister-alerts/sites";

export interface PremiumSite {
  key: string;
  name: string;
  /** Canonical origin, no trailing slash. */
  url: string;
  /** Hosts the site answered on before (DexCompare: dexcompare.app until 2026-11-17); accepted as origins, never used to link. */
  oldHosts?: string[];
}

/** Sites whose members can use their RiftCompare Premium there. Add a site here only once it has the perks. */
export const SISTER_PREMIUM_SITES: PremiumSite[] = [
  { key: "dex", name: "DexCompare", url: "https://dexcompare.io", oldHosts: ["dexcompare.app"] },
  // MTG Compare (2026-11-18, owner: expand accounts beyond Rift and OP): the same sign-in, watch list and Premium as DexCompare. Email
  // link only until it has its own Google client (MTG_GOOGLE_CLIENT_ID); the email goes from the shared alert sender.
  { key: "mtg", name: "MTG Compare", url: "https://mtgcompare.app" },
  // TCG Prices (2026-11-18): sign-in, watch list and Premium (no back-in-stock button yet: its pages are multi-market).
  { key: "tcgprices", name: "TCG Prices", url: "https://tcgprices.app" },
  // Gundam Compare and YGO Compare (2026-11-18): the same sign-in, watch list and Premium, no back-in-stock button yet.
  { key: "gundam", name: "Gundam Compare", url: "https://gundamcompare.com" },
  { key: "ygo", name: "YGO Compare", url: "https://ygocompare.com" },
  // ScentCompare and KaeYoung (2026-11-19, owner: accounts and Premium on every compare site): sign-in, watch list, back-in-stock and
  // Premium. Their emails never name RiftCompare (`quiet` in lib/sister-alerts/sites.ts).
  { key: "scent", name: "ScentCompare", url: "https://scentcompare.app" },
  { key: "kaeyoung", name: "KaeYoung", url: "https://kaeyoung.com" },
  // Lorcana Compare and Cyberpunk Compare (2026-11-19, the same rollout): sign-in, watch list, collection behind sign-in and Premium.
  { key: "lorcana", name: "Lorcana Compare", url: "https://lorcanacompare.com" },
  { key: "cyberpunk", name: "Cyberpunk Compare", url: "https://cyberpunkcompare.com" },
  // SportsCardCompare (2026-11-19, the same rollout): sign-in, watch list, back-in-stock, collection behind sign-in and Premium. Quiet.
  { key: "wax", name: "SportsCardCompare", url: "https://sportscardcompare.com" },
  // Compare Empire (2026-11-28, owner: "stores like Compare Empire should also have login … all the features that users have"): sign-in,
  // Premium (no banner ads) and its OWN price alerts, which stay in its own table (DECISIONS.md there, 2026-11-19). Quiet: never names RiftCompare.
  { key: "ce", name: "Compare Empire", url: "https://compareempire.com" },
  // BrickCompare (2026-11-28, owner: sealed LEGO; the collection tracker and alerts on the same account). Email link only until it has
  // its own Google client. brickcompare.vercel.app is accepted while the domain is not bought (lib/sister-alerts/sites.ts).
  { key: "brick", name: "BrickCompare", url: "https://brickcompare.app", oldHosts: ["brickcompare.vercel.app"] },
  // FabCompare and SWUCompare (2026-12-18, owner: new Flesh and Blood and Star Wars: Unlimited sites): sign-in, watch list and Premium
  // as on TCG Prices, whose engine they copy. Email link only until each has its own Google client.
  { key: "fab", name: "FabCompare", url: "https://fabcompare.app", oldHosts: ["fabcompare.vercel.app", "www.fabcompare.app"] },
  { key: "swu", name: "SWUCompare", url: "https://swucompare.com", oldHosts: ["swucompare.vercel.app", "www.swucompare.com"] },
  // TCG Release Dates and Rip the Box (2026-12-19, owner: "integrate our new websites into the premium and account ecosystem"): sign-in and
  // Premium (no pop-ups for members) on the one shared account. They keep no alerts or watches of their own, so like Compare Empire they
  // are sign-in-only sites (SIGN_IN_ONLY_BRANDS, quiet emails).
  // FigureCompare (2026-12-19, owner: Premium and accounts on the new and smaller sites): sign-in and Premium (no pop-ups for members). Its
  // alerts stay in the shared alert service as before; the sign-in email is quiet (never names RiftCompare), from its alert-site entry.
  { key: "figure", name: "FigureCompare", url: "https://figurecompare.com", oldHosts: ["www.figurecompare.com"] },
  // WargameCompare (2026-12-31): its sign-in and Premium pages shipped on 2026-11-19 with the other sites but it was never added here, so
  // every sign-in, plan and day-of-Premium call from it was refused by CORS. tests/sister-premium.test.ts now holds the two lists together.
  { key: "wargame", name: "WargameCompare", url: "https://wargamecompare.com", oldHosts: ["www.wargamecompare.com"] },
  // CamCompare (2026-12-19, owner: "connect it as well"): Premium on the shared account next to its own community sign-in (magic links, its
  // own database), which is unchanged. Apex url with the www host as an old host: the canonical host is www.camcompare.app, and an origin's
  // www is dropped before matching. Sign-in only and quiet (SIGN_IN_ONLY_BRANDS).
  { key: "cam", name: "CamCompare", url: "https://camcompare.app", oldHosts: ["www.camcompare.app"] },
  { key: "trd", name: "TCG Release Dates", url: "https://tcgreleasedates.com", oldHosts: ["www.tcgreleasedates.com"] },
  { key: "rtb", name: "Rip the Box", url: "https://ripthebox.com", oldHosts: ["www.ripthebox.com"] },
];

/**
 * The sign-in email's look for a premium site that keeps its own alerts and so is not a shared-alert site (Compare Empire, 2026-11-28:
 * its alert table is its own, and it must never accept a shared alert, tests/sister-alerts.test.ts). Quiet: the email names only it.
 */
const SIGN_IN_ONLY_BRANDS: Record<string, { color: string }> = { ce: { color: "#5B3DF5" }, trd: { color: "#2457e0" }, rtb: { color: "#d9480f" }, cam: { color: "#2563eb" } };

export function signInMailBrand(site: PremiumSite): SisterAlertSite | null {
  const b = SIGN_IN_ONLY_BRANDS[site.key];
  return b ? { key: site.key as SisterAlertSite["key"], name: site.name, url: site.url, group: "home" as SisterAlertSite["group"], color: b.color, quiet: true } : null;
}

export const PREMIUM_SESSION_DAYS = 60;
/**
 * A sister session slides (weekly usage thread, 16 Dec 2026): when the status check sees a VERIFIED token older than this, it hands
 * back a fresh 60-day one, and the sister keeps it. Before, a member using Dex or MTG every day was still signed out silently on day 60
 * (the sisters drop a token the status check refuses), and a signed-out member stops counting, stops getting the one-tap watch and
 * rarely signs in again. Only the status route renews, only for its own site and address, and only an already-valid token.
 */
export const PREMIUM_RENEW_AFTER_DAYS = 7;

/** Whether a (verified) session token was issued more than PREMIUM_RENEW_AFTER_DAYS ago. Unreadable or no iat: false. */
export function sessionNeedsRenewal(token: string, now = Date.now()): boolean {
  try {
    const iat = decodeJwt(token).iat;
    return typeof iat === "number" && now - iat * 1000 > PREMIUM_RENEW_AFTER_DAYS * 86_400_000;
  } catch {
    return false;
  }
}
const KID = "sister-sign-in-1";

export function premiumSite(key: unknown): PremiumSite | null {
  return SISTER_PREMIUM_SITES.find((s) => s.key === key) ?? null;
}

/** The premium site whose browser origin this is (canonical origin or its www twin, https, no port). */
export function premiumSiteForOrigin(origin: string | null): PremiumSite | null {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" || u.port) return null;
    const bare = u.hostname.toLowerCase().replace(/^www\./, "");
    return SISTER_PREMIUM_SITES.find((s) => new URL(s.url).hostname === bare || (s.oldHosts ?? []).includes(bare)) ?? null;
  } catch {
    return null;
  }
}

export function premiumCors(origin: string | null): Record<string, string> {
  if (!origin || !premiumSiteForOrigin(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export async function signPremiumSession(site: PremiumSite, email: string): Promise<string> {
  return new SignJWT({ use: "premium-session" })
    .setProtectedHeader({ alg: "EdDSA", kid: KID })
    .setIssuer(SISTER_SIGN_IN_ISSUER)
    .setAudience(site.url)
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${PREMIUM_SESSION_DAYS}d`)
    .sign(sisterKeyPair().privateKey);
}

/** The address a valid premium-session token for `site` names, or null. */
export async function verifyPremiumSession(token: unknown, site: PremiumSite): Promise<string | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return null;
  try {
    const { payload } = await jwtVerify(token, sisterKeyPair().publicKey, { issuer: SISTER_SIGN_IN_ISSUER, audience: site.url, algorithms: ["EdDSA"] });
    if (payload.use !== "premium-session" || typeof payload.sub !== "string") return null;
    const email = payload.sub.trim().toLowerCase();
    return email.length >= 3 && email.length <= 254 ? email : null;
  } catch {
    return null;
  }
}

export interface PremiumStatus {
  email: string;
  premium: boolean;
  /** Which paid plan: "silver", "gold" or "diamond"; null on Bronze (lib/plan-level.ts). */
  level: PlanLevel | null;
  until: string | null;
  verified: boolean;
}

/** Re-reads the account: Premium right now (the same isPremium the whole site uses), never copied. */
export async function premiumStatusFor(email: string): Promise<PremiumStatus | null> {
  const u = await prisma.user.findUnique({
    where: { email },
    select: { premiumUntil: true, premiumTier: true, premiumTierFloor: true, isAdmin: true, emailVerified: true },
  });
  if (!u) return null;
  return { email, premium: isPremium(u, "premium"), level: planLevel(u), until: u.premiumUntil ? u.premiumUntil.toISOString() : null, verified: !!u.emailVerified };
}

/** Members get more price alerts than the free 25, and restock alerts. */
export const MEMBER_MAX_ALERTS = 200;

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(6, local.length - 2)))}@${domain}`;
}

// ─── Signing in ON the sister site (owner, 2026-11-10: "I don't want them to go into the RiftCompare website to sign in … it needs to be
// sign in via DexCompare"). DECISIONS.md, "DexCompare signs in on DexCompare". The member never visits riftcompare.com: DexCompare shows
// Google's own sign-in button and an email-link form, and its browser calls these routes. Nothing secret lives on DexCompare.
//   • Google: Google Identity Services hands DexCompare's page an ID token (a JWT Google signs, audience = DexCompare's OAuth client id,
//     a public value). We check it against Google's published keys, so a token minted for any other app is refused.
//   • Email: we mail a 20-minute link from DexCompare's own sender (lib/sister-alerts/send.ts). The link lands on DexCompare, whose page
//     hands the code back; a valid code proves the inbox.
// Either way the account is the ordinary RiftCompare account for that verified address (found, linked or created), so the admin pages,
// Stripe and isPremium see one member.

/** Each premium site's own Google OAuth client id (public): an env override, else the one registered for it. */
/** Each sister site's own Google sign-in client. A client id is public by design (Google checks the page's origin), so it lives here;
 *  `<SITE>_GOOGLE_CLIENT_ID` overrides it. DexCompare's is the "DexCompare web" client in the owner's Google Cloud project "dexcompare". */
const GOOGLE_CLIENT_IDS: Record<string, string> = {
  dex: "36388598689-mqo784k6r1s3ndeiht9eu98dgsdbaked.apps.googleusercontent.com",
};

export function googleClientIdFor(site: PremiumSite, env: Record<string, string | undefined> = process.env): string | null {
  const v = env[`${site.key.toUpperCase()}_GOOGLE_CLIENT_ID`]?.trim() || GOOGLE_CLIENT_IDS[site.key];
  return v ? v : null;
}

const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string | null;
  picture: string | null;
}

/** A Google ID token minted for this site's client, with a Google-verified address; else null. */
export async function verifyGoogleCredential(credential: unknown, clientId: string): Promise<GoogleIdentity | null> {
  if (typeof credential !== "string" || credential.length < 100 || credential.length > 8192) return null;
  try {
    const { payload } = await jwtVerify(credential, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const verified = payload.email_verified === true || payload.email_verified === "true";
    if (!verified || !email || typeof payload.sub !== "string") return null;
    return {
      sub: payload.sub,
      email,
      name: typeof payload.name === "string" ? payload.name : null,
      picture: typeof payload.picture === "string" ? payload.picture : null,
    };
  } catch {
    return null;
  }
}

export const EMAIL_LINK_MINUTES = 20;

export async function signEmailLinkCode(site: PremiumSite, email: string): Promise<string> {
  return new SignJWT({ use: "premium-email-link" })
    .setProtectedHeader({ alg: "EdDSA", kid: KID })
    .setIssuer(SISTER_SIGN_IN_ISSUER)
    .setAudience(site.url)
    .setSubject(email)
    .setIssuedAt()
    .setExpirationTime(`${EMAIL_LINK_MINUTES}m`)
    .sign(sisterKeyPair().privateKey);
}

export async function verifyEmailLinkCode(code: unknown, site: PremiumSite): Promise<string | null> {
  if (typeof code !== "string" || code.length < 20 || code.length > 4096) return null;
  try {
    const { payload } = await jwtVerify(code, sisterKeyPair().publicKey, { issuer: SISTER_SIGN_IN_ISSUER, audience: site.url, algorithms: ["EdDSA"] });
    if (payload.use !== "premium-email-link" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}

/** The sign-in link the email carries: on the sister site, the code in the fragment (never sent to a server log). */
export function emailLinkUrl(site: PremiumSite, code: string): string {
  return `${site.url}/account/verify#c=${encodeURIComponent(code)}`;
}

export const EMAIL_SHAPE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * The RiftCompare account for an address its owner just proved (Google said so, or they opened the emailed link): linked by Google id
 * first, then by address, else created. Same rules as the OAuth callback: an address only enters the system verified.
 */
/**
 * User.signupSource for an account a sister site created (owner, 2026-11-22: sign-in prompts on every site): "sister:<site>", plus
 * ":<surface>" when the sister names the prompt that sent the visitor (home, product, corner, signin, giveaway, collection…). The owned-
 * audience count credits these accounts to the sister ("dex:account"), and /admin/accounts shows each surface. Only a known site key
 * and a short lower-case surface pass; anything else is just "sister:<site>".
 */
export function sisterSignupSource(siteKey: string, surface?: unknown): string {
  const s = typeof surface === "string" && /^[a-z][a-z_]{1,19}$/.test(surface) ? `:${surface}` : "";
  return `sister:${siteKey}${s}`;
}

export async function memberFor(email: string, google?: GoogleIdentity | null, signupSource?: string): Promise<{ id: string; email: string; isNew: boolean }> {
  if (google) {
    const byGoogle = await prisma.user.findFirst({ where: { googleId: google.sub }, select: { id: true, email: true } });
    if (byGoogle) return { ...byGoogle, isNew: false };
  }
  const byEmail = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, emailVerified: true, googleId: true } });
  if (byEmail) {
    await prisma.user.update({
      where: { id: byEmail.id },
      data: {
        emailVerified: byEmail.emailVerified ?? new Date(),
        ...(google && !byEmail.googleId ? { googleId: google.sub } : {}),
        lastLoginAt: new Date(),
      },
    });
    return { id: byEmail.id, email: byEmail.email, isNew: false };
  }
  const created = await prisma.user.create({
    data: {
      email,
      displayName: (google?.name ?? email.split("@")[0]!).slice(0, 24),
      emailVerified: new Date(),
      ...(google ? { googleId: google.sub, avatarUrl: google.picture } : {}),
      ...(signupSource ? { signupSource } : {}),
      lastLoginAt: new Date(),
    },
    select: { id: true, email: true },
  });
  // The free Premium week test (lib/premium-free-week.ts): half of new accounts, 2-16 Dec 2026 only.
  await grantFreeWeekIfNew(created.id).catch(() => false);
  return { ...created, isNew: true };
}
