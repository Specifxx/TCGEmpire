import { NextResponse } from "next/server";
import { createSession, getCurrentUser } from "@/lib/auth";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";
import { isEbayReviewer } from "@/lib/ebay-bonus-server";
import { clearSimulated, reviewAccount, reviewOpen, reviewPasswordOk, reviewSites, simulateSale, type ReviewStep } from "@/lib/ebay-bonus-review";
import { giveawayFor, giveawayState, GIVEAWAY_SITES, type GiveawaySite } from "@/lib/giveaway";
import { accountByEmail, myGiveaway } from "@/lib/giveaway-server";
import { isGiveawayTeamEmail } from "@/lib/admin-emails";
import { emailLinkUrl, premiumSite, signEmailLinkCode } from "@/lib/sister-premium";

export const dynamic = "force-dynamic";

// The eBay reviewer's test page (/giveaway/review; lib/ebay-bonus-review.ts). POST only, same origin, JSON.
// { action: "login", user, password } signs in to the one test account; every other action needs that account's session:
// state | purchase | approve | return (a simulated sale on { site }) | clear | open (a 20-minute sign-in link to a sister site).
const headers = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function state(email: string) {
  const user = await accountByEmail(email);
  if (!user) return [];
  return Promise.all(
    reviewSites().map(async (site) => {
      const g = giveawayFor(site, new Date())!;
      const me = await myGiveaway(g, user, isGiveawayTeamEmail, GIVEAWAY_SITES[site].url);
      return { site, name: GIVEAWAY_SITES[site].name, url: GIVEAWAY_SITES[site].url, open: giveawayState(g, new Date()) === "open", entered: me.entered, points: me.points, fromEbay: me.breakdown.ebay, mark: me.ebay?.mark ?? null, purchases: me.ebay?.purchases ?? [] };
    }),
  );
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== SITE_URL && !origin.endsWith("://localhost:3000")) return fail("Not allowed", 403);
  if (!reviewOpen()) return fail("This test page has closed.", 410);
  const body = (await req.json().catch(() => null)) as { action?: unknown; user?: unknown; password?: unknown; site?: unknown } | null;
  try {
    if (body?.action === "login") {
      const rl = rateLimit(`ebay-review:${clientIp(req)}`, 10, 15 * 60_000);
      if (!rl.ok) return tooManyRequests(rl.retryAfter);
      if (!reviewPasswordOk(body.user, body.password)) return fail("That user name or password isn't right.", 401);
      const account = await reviewAccount();
      await createSession(account.id);
      return NextResponse.json({ ok: true, sites: await state(account.email) }, { headers });
    }
    const user = await getCurrentUser();
    if (!user || !isEbayReviewer(user.email)) return fail("Sign in with the test account.", 401);
    if (body?.action !== "state") {
      const site = reviewSites().find((s) => s === body?.site) as GiveawaySite | undefined;
      if (body?.action === "clear") await clearSimulated(user.id);
      else if (!site) return fail("Pick one of the sites with an open giveaway.", 400);
      else if (body?.action === "open") {
        const sister = premiumSite(site);
        if (!sister) return fail("You're already signed in on RiftCompare.", 400);
        return NextResponse.json({ ok: true, url: emailLinkUrl(sister, await signEmailLinkCode(sister, user.email)) }, { headers });
      } else if (["purchase", "approve", "return"].includes(String(body?.action))) {
        const error = await simulateSale(user.id, site, body!.action as ReviewStep);
        if (error) return fail(error, 409);
      } else return fail("Unknown action.", 400);
    }
    return NextResponse.json({ ok: true, sites: await state(user.email) }, { headers });
  } catch (e) {
    console.error("[ebay-review] failed:", e);
    return fail("Something went wrong. Please try again.", 503);
  }
}
