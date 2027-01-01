import { NextResponse } from "next/server";
import { touchActivity } from "@/lib/activity";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { freeWeekMayCheckout } from "@/lib/premium-free-week-server";
import { trialOfferedTo } from "@/lib/premium";
import { PASS_USER_SELECT, passOffersForUser, premiumSourceFor } from "@/lib/premium-pass-server";
import { maskEmail, premiumCors, premiumSiteForOrigin, premiumStatusFor, sessionNeedsRenewal, signPremiumSession, verifyPremiumSession } from "@/lib/sister-premium";

export const dynamic = "force-dynamic";

// Is this sister-site token a Premium member right now? (lib/sister-premium.ts)
// Called from the sister's browser only (exact origin). Returns the address
// masked, whether Premium is active and when it ends, and the member's own community handle: nothing else.
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: premiumSiteForOrigin(origin) ? 204 : 403, headers: premiumCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...premiumCors(origin), "Cache-Control": "no-store" };
  const site = premiumSiteForOrigin(origin);
  if (!site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  const rl = rateLimit(`sister-premium:${clientIp(req)}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429, headers });
  const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const email = await verifyPremiumSession(body?.token, site);
  if (!email) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
  try {
    const s = await premiumStatusFor(email);
    if (!s) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
    // The community handle (lib/handles.ts), so the sister's profile can show and edit it.
    // The same read also carries lastActiveAt/activeDays: a member using a sister site (Dex, MTG, TCG Prices...) is USING our sites,
    // so it counts as activity exactly like a Rift page view (lib/activity.ts, throttled, fire-and-forget). Before 16 Dec 2026 only
    // Rift renders stamped it, so weekly-active undercounted every sister-site member (weekly usage thread, 16 Dec 2026).
    const row = await prisma.user
      .findUnique({ where: { email }, select: { id: true, handle: true, lastActiveAt: true, activeDays: true } })
      .catch(() => null);
    if (row) touchActivity(row);
    const handle = row?.handle ?? null;
    // The one-off passes (lib/premium-pass.ts): the ones this account may buy now (none for a subscriber), and where its
    // Premium comes from, so the sister shows a pass's end with no "Manage billing" ("pass": it just ends) or a lifetime.
    const passUser = await prisma.user.findUnique({ where: { email }, select: PASS_USER_SELECT }).catch(() => null);
    const passes = passUser ? await passOffersForUser(passUser).catch(() => []) : [];
    const source = passUser && s.premium ? await premiumSourceFor(passUser).catch(() => null) : null;
    // Whether checkout would give this account the free trial, so the sister's plan page says "$0 today" only when it is true.
    // Someone on an earned day or a pass may subscribe too, so they are told as well (2027-01-02).
    const mayBuy = !s.premium || (!!passUser && (await freeWeekMayCheckout(passUser).catch(() => false)));
    const trialRow = !mayBuy ? null : await prisma.user.findUnique({ where: { email }, select: { trialStartedAt: true, stripeCustomerId: true } }).catch(() => null);
    const trial = trialRow ? await trialOfferedTo(trialRow).catch(() => false) : false;
    // A sliding session: a token over a week old comes back renewed for another 60 days (lib/sister-premium.ts PREMIUM_RENEW_AFTER_DAYS).
    // Sisters that do not read `token` yet simply keep the old one.
    const token = sessionNeedsRenewal(body!.token as string) ? await signPremiumSession(site, email).catch(() => null) : null;
    return NextResponse.json({ ok: true, premium: s.premium, level: s.level, until: s.until, source, who: maskEmail(email), handle, passes, trial, ...(token ? { token } : {}) }, { headers });
  } catch (e) {
    console.warn("[sister-premium] status failed:", e);
    return NextResponse.json({ error: "Couldn't check your membership. Try again." }, { status: 503, headers });
  }
}
