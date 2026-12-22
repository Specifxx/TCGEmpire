import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { allowedOrigin, corsHeaders } from "@/lib/sister-alerts/sites";
import { isPushEndpoint, publicPushConfig, PUSH_SITE_KEYS, pushSite, SUBSCRIPTION_TTL_MS, vapidKeys } from "@/lib/web-push/config";

export const dynamic = "force-dynamic";

// THE SISTER SITES' "NOTIFY ME" BUTTON (2026-12-21, owner: browser push, no account). Called cross-origin from the sites in
// lib/sister-alerts/sites.ts only (exact origins). The browser's push subscription is the only thing kept: endpoint and keys, the
// site and its topics. No address, name or IP. Pressing the button is the opt-in; the same button posts "unsubscribe".

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("subscribe"),
    site: z.enum(PUSH_SITE_KEYS),
    topic: z.string().trim().min(1).max(20),
    subscription: z.object({
      endpoint: z.string().max(1000),
      keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
    }),
  }),
  z.object({ action: z.literal("unsubscribe"), site: z.enum(PUSH_SITE_KEYS), topic: z.string().trim().min(1).max(20), endpoint: z.string().max(1000) }),
]);

// The public VAPID key and each site's topics, so a site needs no key of its own: its button stays hidden until this answers with
// its topic. Public by design, the same for everyone, so any origin may read it and the CDN keeps it for six hours; a 503 is never kept.
export function GET() {
  const config = publicPushConfig();
  const cors = { "Access-Control-Allow-Origin": "*" };
  if (!config) return NextResponse.json({ error: "Notifications are not switched on yet." }, { status: 503, headers: { ...cors, "Cache-Control": "no-store" } });
  return NextResponse.json(config, { headers: { ...cors, "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" } });
}

export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: allowedOrigin(origin) ? 204 : 403, headers: corsHeaders(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...corsHeaders(origin), "Cache-Control": "no-store" };
  const fromSite = allowedOrigin(origin);
  if (!fromSite) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  const rl = rateLimit(`sister-push:${clientIp(req)}`, 10, 60_000);
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { ...headers, "Retry-After": String(rl.retryAfter) } });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400, headers });
  const body = parsed.data;
  const site = pushSite(body.site);
  if (!site || body.site !== fromSite.key || !site.topics.includes(body.topic)) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });

  try {
    if (body.action === "unsubscribe") {
      const row = await prisma.webPushSubscription.findUnique({ where: { endpoint: body.endpoint }, select: { id: true, topics: true, site: true } });
      if (row && row.site === body.site) {
        const topics = row.topics.filter((t) => t !== body.topic);
        if (topics.length) await prisma.webPushSubscription.update({ where: { id: row.id }, data: { topics } });
        else await prisma.webPushSubscription.delete({ where: { id: row.id } });
      }
      return NextResponse.json({ ok: true }, { headers });
    }

    // Subscribing needs the keys on the server: before the owner sets them the button must not report success.
    if (!vapidKeys()) return NextResponse.json({ error: "Notifications are not switched on yet." }, { status: 503, headers });
    const { endpoint, keys } = body.subscription;
    if (!isPushEndpoint(endpoint)) return NextResponse.json({ error: "Bad request" }, { status: 400, headers });
    const expiresAt = new Date(Date.now() + SUBSCRIPTION_TTL_MS);
    const existing = await prisma.webPushSubscription.findUnique({ where: { endpoint }, select: { id: true, topics: true, site: true } });
    if (existing && existing.site !== body.site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
    if (existing) {
      const topics = Array.from(new Set([...existing.topics, body.topic]));
      await prisma.webPushSubscription.update({ where: { id: existing.id }, data: { topics, p256dh: keys.p256dh, auth: keys.auth, expiresAt, failCount: 0 } });
    } else {
      await prisma.webPushSubscription.create({ data: { endpoint, p256dh: keys.p256dh, auth: keys.auth, site: body.site, topics: [body.topic], expiresAt } });
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500, headers });
  }
}
