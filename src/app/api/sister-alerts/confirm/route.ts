import { prisma } from "@/lib/db";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { badLink, confirmWords, hidden, page } from "@/lib/sister-alerts/pages";
import { escapeHtml } from "@/lib/email";
import { sisterSite } from "@/lib/sister-alerts/sites";
import { resolvePath } from "@/lib/sister-alerts/feed";
import { STARTER_TOKEN_PREFIX } from "@/lib/watch-starter";
import { starterGet, starterPost } from "@/lib/watch-starter-pages";
import { emailLinkUrl, premiumSite, signEmailLinkCode } from "@/lib/sister-premium";

export const dynamic = "force-dynamic";

// Double opt-in for the sister-site alerts (lib/sister-alerts). GET shows a
// button; only its POST confirms (a mail scanner opening the link confirms
// nothing).

async function lookup(token: string) {
  if (!token || token.length > 100) return null;
  return prisma.sisterAlertAddress.findUnique({ where: { token }, select: { email: true, confirmedAt: true } });
}

/** The address asked for a weekly email and has no price alert. */
async function onlyWeekly(email: string): Promise<boolean> {
  const [alerts, weekly] = await Promise.all([prisma.sisterAlert.count({ where: { email } }), prisma.sisterDigest.count({ where: { email } })]);
  return alerts === 0 && weekly > 0;
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  // The "Pick one to watch" email's sister buttons (lib/watch-starter.ts) arrive here through each site's own rewrite.
  if (token.startsWith(STARTER_TOKEN_PREFIX)) return starterGet(req);
  const a = await lookup(token);
  if (!a) return badLink();
  const w = confirmWords(await onlyWeekly(a.email));
  if (a.confirmedAt) return page(w.doneTitle, `<h1>You're already confirmed</h1><p>${w.already}</p>`);
  return page(w.title, `<h1>${w.title}</h1><p>${w.ask}</p><form method="post">${hidden("t", token)}<button type="submit">${w.button}</button></form>`);
}

export async function POST(req: Request) {
  const rl = rateLimit(`sister-alerts:confirm:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("t") ?? "");
  if (token.startsWith(STARTER_TOKEN_PREFIX)) return starterPost(req, "sister", token);
  const a = await lookup(token);
  if (!a) return badLink();
  const firstConfirm = !a.confirmedAt;
  if (firstConfirm) await prisma.sisterAlertAddress.update({ where: { token }, data: { confirmedAt: new Date() } });
  const last = await prisma.sisterAlert.findFirst({ where: { email: a.email }, orderBy: { createdAt: "desc" }, select: { site: true, path: true, region: true } });
  const site = last ? sisterSite(last.site) : null;
  const digest = await prisma.sisterDigest.findFirst({ where: { email: a.email }, orderBy: { createdAt: "desc" }, select: { site: true } });
  const weekly = digest !== null;
  const back = site ? `<p><a href="${new URL(last?.path ? resolvePath(last.path, last.region) : "/", site.url).toString()}">Back to ${site.name}</a></p>` : "";
  if (!last && digest) {
    const from = sisterSite(digest.site);
    const home = from ? `<p><a href="${new URL("/", from.url).toString()}">Back to ${escapeHtml(from.name)}</a></p>` : "";
    return page(confirmWords(true).doneTitle, `<h1>You're all set</h1><p>Your weekly email of the biggest price drops is on; the first one comes within about a week. Every email has a link to stop it.</p>${home}`);
  }
  // Repeat awareness (2026-11-21, opt-in only): the moment someone confirms is where a weekly email is most welcome, so an
  // address without one is ASKED, with one button that posts to the manage route. Never subscribed without that click.
  // A RELATIVE action, like unsubscribe's Location: this page is served at the sister's own /account-service/alerts/confirm, where
  // "/api/sister-alerts/manage" is no address at all (until 23 Dec 2026 the button led to that site's 404 page and nobody got the email).
  const offer =
    !weekly && site
      ? `<form method="post" action="manage">${hidden("t", token)}${hidden("weekly", site.key)}<p><strong>Also get ${escapeHtml(site.name)}'s biggest price drops once a week?</strong> One email a week, real store prices, with a link to stop it.</p><button type="submit">Yes, send it weekly</button></form>`
      : "";
  // A free account, one tap (weekly usage thread, 16 Dec 2026): someone who just confirmed an emailed link has proved the address, so
  // the FIRST confirmation of an address with no account offers the site's own sign-in link (a 20-minute email-link code, exactly
  // what "email me a sign-in link" sends: lib/sister-premium.ts). Their alerts are kept by address, so the account shows them, and
  // a member gets one-tap alerts and a profile. Never for an address that already has an account, never on a later confirm (the
  // token is long-lived: it sits in every alert email), and nothing is created until they press it.
  const psite = site ? premiumSite(site.key) : null;
  const hasAccount = firstConfirm && psite ? await prisma.user.count({ where: { email: a.email.toLowerCase() } }).catch(() => 1) : 1;
  const join =
    firstConfirm && psite && !hasAccount
      ? `<p><strong>Keep these alerts in a free ${escapeHtml(psite.name)} account?</strong> See and change them in one place, and set new ones with one tap. No password.</p><p><a href="${emailLinkUrl(psite, await signEmailLinkCode(psite, a.email.toLowerCase()))}">Create my free account</a></p>`
      : "";
  return page("Price alerts confirmed", `<h1>You're all set</h1><p>Your price alerts are on. We check prices once a day and email you when one reaches your price. New alerts you set on any of our sites start straight away.</p>${weekly ? `<p>Your weekly email of the biggest price drops is on too; the first one comes within about a week.</p>` : ""}${join}${offer}${back}`);
}
