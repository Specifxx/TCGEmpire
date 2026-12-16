// The pages the "Pick one to watch" email's Watch buttons open (lib/watch-starter.ts, DECISIONS.md 2026-12-11).
// GET shows one button and changes nothing (mail scanners open links); only its POST sets the watch. The signed
// token names the account, site, product, region and the price the email showed; nothing in it comes from a form.
//
// RiftCompare: a SealedWatch on the account (createSealedWatch, the account's own limits: a free account that
// already watches a product gets the same answer the site gives). A sister site: a SisterAlert for the account's
// address at 10% under the price the email showed, plus a restock follow, and the address counts as confirmed
// (the account proved it; the link went only to that address).
import { prisma } from "./db";
import { clientIp, rateLimit, tooManyRequests } from "./rate-limit";
import { escapeHtml } from "./email";
import { badLink, hidden, page } from "./sister-alerts/pages";
import { sisterSite } from "./sister-alerts/sites";
import { suggestedTarget } from "./sister-alerts/evaluate";
import { createSealedWatch } from "./sealed-watch";
import { sealedPath } from "./sealed-slug";
import { normalizeCountry } from "./country";
import { SITE_URL } from "./site";
import { STARTER_UTM, starterTapKey, verifyStarter, type StarterClaims } from "./watch-starter";
import { randomBytes } from "node:crypto";

const MAX_SISTER_ALERTS = 25;

function ask(token: string, claims: StarterClaims): Response {
  const where = claims.site === "rift" ? "RiftCompare" : (sisterSite(claims.site)?.name ?? "our site");
  return page(
    "Start watching",
    `<h1>Watch this product?</h1><p>We'll check ${escapeHtml(where)} prices every day and email you when it drops. Every alert email has a link to stop it.</p><form method="post">${hidden("t", token)}<button type="submit">Yes, watch it</button></form>`,
  );
}

/** Counts the account once as having watched from the email (the measure of whether the email works). Never fails the page. */
async function countTap(userId: string): Promise<void> {
  await prisma.counter
    .upsert({ where: { key: starterTapKey(userId) }, create: { key: starterTapKey(userId), value: Math.floor(Date.now() / 1000) }, update: {} })
    .catch(() => {});
}

const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${STARTER_UTM}`;

/** GET for both routes: a valid token gets the button, anything else the expired-link page. */
export function starterGet(req: Request): Response {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const claims = verifyStarter(token);
  return claims ? ask(token, claims) : badLink();
}

/** POST for both routes. `site` limits which tokens a route accepts: the Rift route takes only "rift", the sister one only sisters. */
export async function starterPost(req: Request, route: "rift" | "sister", token?: string): Promise<Response> {
  const rl = rateLimit(`watch-starter:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  if (token === undefined) {
    const form = await req.formData().catch(() => null);
    token = String(form?.get("t") ?? "");
  }
  const claims = verifyStarter(token);
  if (!claims || (route === "rift") !== (claims.site === "rift")) return badLink();
  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, email: true, premiumUntil: true, isAdmin: true, premiumTier: true, premiumTierFloor: true },
  });
  if (!user?.email) return badLink();
  const email = user.email.trim().toLowerCase();

  if (claims.site === "rift") {
    const market = normalizeCountry(claims.region);
    const res = await createSealedWatch(prisma, { ...user, email }, { groupKey: claims.productId, targetCents: suggestedTarget(claims.priceCents) }, market);
    const link = withUtm(`${SITE_URL}${sealedPath(claims.productId)}`);
    if (res.status === 402 || res.status === 409) {
      const msg = String((res.body as { error?: unknown }).error ?? "Your watch list is full.");
      return page("Watch list full", `<h1>Your watch list is full</h1><p>${escapeHtml(msg)}</p><p><a href="${escapeHtml(withUtm(`${SITE_URL}/watching`))}">See what you watch</a> · <a href="${escapeHtml(link)}">Open the product</a></p>`);
    }
    if (res.status >= 400) return badLink();
    await countTap(user.id);
    return page("Watching", `<h1>You're watching it</h1><p>We'll email you when the price drops. Every email has a link to stop it.</p><p><a href="${escapeHtml(link)}">Open the product on RiftCompare</a></p>`);
  }

  const site = sisterSite(claims.site);
  if (!site) return badLink();
  const { productId, region } = claims;
  const targetCents = suggestedTarget(claims.priceCents);
  const address = await prisma.sisterAlertAddress.findUnique({ where: { email }, select: { confirmedAt: true } });
  if (!address) await prisma.sisterAlertAddress.create({ data: { email, token: randomBytes(24).toString("base64url"), confirmedAt: new Date() } });
  else if (!address.confirmedAt) await prisma.sisterAlertAddress.update({ where: { email }, data: { confirmedAt: new Date() } });
  const existing = await prisma.sisterAlert.findUnique({ where: { email_site_productId_region: { email, site: site.key, productId, region } }, select: { id: true } });
  const home = withUtm(new URL("/", site.url).toString());
  if (!existing) {
    const count = await prisma.sisterAlert.count({ where: { email } });
    if (count >= MAX_SISTER_ALERTS) {
      return page("Alert list full", `<h1>You already have ${MAX_SISTER_ALERTS} price alerts</h1><p>Stop one from an alert email to add another.</p><p><a href="${escapeHtml(home)}">Back to ${escapeHtml(site.name)}</a></p>`);
    }
    await prisma.sisterAlert.create({ data: { email, site: site.key, productId, region, targetCents, alsoRestock: true } });
  }
  await countTap(user.id);
  return page("Watching", `<h1>You're watching it</h1><p>We'll check prices once a day and email you when it drops under your price, or comes back in stock. Every email has a link to stop it.</p><p><a href="${escapeHtml(home)}">Back to ${escapeHtml(site.name)}</a></p>`);
}
