import { cookies } from "next/headers";
import { cache } from "react";
import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import { touchActivity } from "./activity";
import { isAdminEmail } from "./admin-emails";
import { authSecret } from "./auth-secret";

const SESSION_COOKIE = "tcge_session";

// The session-signing secret: AUTH_SECRET, with its production refusal policy,
// lives in lib/auth-secret.ts (shared with the alert action links).
const getSecret = authSecret;

// Moderator emails: the list lives in lib/admin-emails.ts so the alert cron
// reads the same one (re-exported here for the existing import sites).
export { isAdminEmail };

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  /** The profile picture choice (lib/avatars.ts): a preset id, "photo" or null. */
  avatarPick: string | null;
  emailVerified: boolean;
  balanceCents: number;
  isAdmin: boolean;
  // End of the current paid Premium period (drives the ad-free site etc.).
  premiumUntil: Date | null;
  // Which paid tier premiumUntil buys ("plus" | "premium") — see isPremium()'s
  // `min` argument in lib/premium.ts.
  premiumTier: string;
  premiumTierFloor: string | null;
  // When this account first started a free trial (null = never → trial-eligible).
  trialStartedAt: Date | null;
  // The Stripe customer behind the account, if any: the half-price intro is
  // for customers who have never paid (lib/premium.ts introEligibleFor).
  stripeCustomerId: string | null;
  // The market (AU/US/UK/SG/CA) this account browses/prices in — see the
  // schema comment on User.preferredCountry. Raw/untyped here (auth.ts stays
  // decoupled from lib/country.ts); consumers normalize with normalizeCountry().
  preferredCountry: string | null;
  // When the account was created. Lets a page greet a brand-new account as new
  // ("Welcome", not "Welcome back") on the very first render, without waiting
  // for the client's ?welcome handling (2026-09-29, /dashboard).
  createdAt: Date;
}


// One-time tokens: email verification, password reset (retired) and, since
// 2026-11-06, the emailed sign-in link ("login", lib/email-sign-in.ts).
export type AuthTokenPurpose = "verify" | "reset" | "login" | "app"; // "app": lib/app-auth.ts writes its own rows
export async function createAuthToken(
  userId: string,
  purpose: AuthTokenPurpose,
  ttlMs = 60 * 60 * 1000
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await prisma.authToken.create({
    data: { token, purpose, userId, expiresAt: new Date(Date.now() + ttlMs) },
  });
  return token;
}

// Consume a token: returns the userId if valid+unexpired (and deletes it), else null.
export async function consumeAuthToken(
  token: string,
  purpose: AuthTokenPurpose
): Promise<string | null> {
  const row = await prisma.authToken.findUnique({ where: { token } });
  if (!row || row.purpose !== purpose) return null;
  await prisma.authToken.delete({ where: { id: row.id } }).catch(() => {});
  if (row.expiresAt.getTime() < Date.now()) return null;
  return row.userId;
}


// Issue a signed session cookie for the given user id.
export async function createSession(userId: string): Promise<void> {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret());

  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** A session cookie older than this is re-issued for another 30 days by /api/me (the chrome calls it after every page mount). */
export const SESSION_RENEW_AFTER_MS = 7 * 86_400_000;

/**
 * Sliding session (weekly usage thread, 16 Dec 2026): the cookie used to be a fixed 30 days, so a member visiting every day was
 * signed out on day 30 anyway, and a signed-out member stops counting as active and rarely signs back in. Called only from a route
 * handler (cookies can be set there, never in a page render): verifies the current cookie and, when it was issued over
 * SESSION_RENEW_AFTER_MS ago, issues a fresh one for the same user. Returns whether it renewed. Never signs anyone in.
 */
export async function renewSessionIfOld(userId: string, now = Date.now()): Promise<boolean> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.sub !== userId || typeof payload.iat !== "number") return false;
    if (now - payload.iat * 1000 <= SESSION_RENEW_AFTER_MS) return false;
    await createSession(userId);
    return true;
  } catch {
    return false;
  }
}

export function destroySession(): void {
  cookies().set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}

// Read + verify the session cookie and load the current user, or null.
// Request-memoised so the layout and the page can both read the user within one
// render without a second DB round-trip (needed now the root layout reads it for
// the ad-free Premium check).
export const getCurrentUser = cache(async function getCurrentUser(): Promise<SessionUser | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const userId = payload.sub as string;
    if (!userId) return null;
    // NARROW SELECT (2026-09-14, DECISIONS.md "Find the fifth burn before RM10
    // dies"). This used to be a bare findUnique with no `select`, pulling all
    // ~35 User columns — including passwordHash and nine free-text shipping
    // fields — on essentially every authenticated render (the root layout calls
    // this for the ad-free check). React's `cache()` above makes it one read
    // per request rather than per component, so the bytes were modest, but
    // reading a password hash into every page render was wrong regardless of
    // size. lastActiveAt/activeDays MUST stay in this projection: touchActivity
    // below reasons "free to decide, the row is already loaded" and its
    // 30-minute throttle silently breaks (writes on every render) if either is
    // dropped from here — see egress rule 3 in src/lib/db.ts.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, email: true, displayName: true, avatarUrl: true, avatarPick: true, emailVerified: true,
        balanceCents: true, isAdmin: true, premiumUntil: true, premiumTier: true,
        premiumTierFloor: true, trialStartedAt: true, preferredCountry: true, stripeCustomerId: true,
        lastActiveAt: true, activeDays: true, createdAt: true,
      },
    });
    if (!user) return null;
    // "They are here right now." Free to decide (the row is already loaded) and
    // throttled to at most one write per ACTIVITY_STAMP_INTERVAL_MS per user,
    // because this function runs on essentially every authenticated render.
    // Deliberately NOT awaited — bookkeeping must not add latency to a page.
    touchActivity(user);
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      avatarPick: user.avatarPick,
      emailVerified: !!user.emailVerified,
      balanceCents: user.balanceCents,
      isAdmin: user.isAdmin || isAdminEmail(user.email),
      premiumUntil: user.premiumUntil,
      premiumTier: user.premiumTier,
      premiumTierFloor: user.premiumTierFloor,
      trialStartedAt: user.trialStartedAt,
      stripeCustomerId: user.stripeCustomerId,
      preferredCountry: user.preferredCountry,
      createdAt: user.createdAt,
    };
  } catch {
    return null;
  }
});
