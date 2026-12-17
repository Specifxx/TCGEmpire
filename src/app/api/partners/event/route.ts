import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { looksLikeBot, normalisePartnerCode, siteForOrigin } from "@/lib/partners/rules";
import { recordEvent } from "@/lib/partners/server";

export const dynamic = "force-dynamic";

// The partner link beacon (lib/partner-ref.ts on RiftCompare, DexCompare, MTG Compare, OP Compare and
// TCG Prices). Exact origins only: a site reports only for itself. Body is JSON sent as text/plain
// (a simple request, no preflight). Always 204: a stranger learns nothing about codes or counts.

function cors(origin: string | null): Record<string, string> {
  const site = siteForOrigin(origin);
  return site && origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" } : { Vary: "Origin" };
}

export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: siteForOrigin(origin) ? 204 : 403, headers: cors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...cors(origin), "Cache-Control": "no-store" };
  const done = new NextResponse(null, { status: 204, headers });
  const site = siteForOrigin(origin);
  if (!site || looksLikeBot(req.headers.get("user-agent"))) return done;
  const ip = clientIp(req);
  if (!rateLimit(`partner-event:${ip}`, 60, 60 * 60 * 1000).ok) return done;
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse((await req.text()).slice(0, 2_000)) as Record<string, unknown>;
  } catch {
    return done;
  }
  const code = normalisePartnerCode(body?.code);
  const kind = body?.kind;
  if (!code || body?.site !== site.key || (kind !== "visit" && kind !== "shopper" && kind !== "both")) return done;
  const referrer = typeof body?.referrer === "string" ? body.referrer.slice(0, 300) : null;
  try {
    if (kind === "visit" || kind === "both") await recordEvent({ code, site: site.key, kind: "visit", ip, referrer });
    if (kind === "shopper" || kind === "both") await recordEvent({ code, site: site.key, kind: "shopper", ip });
  } catch {
    /* a count never breaks the page */
  }
  return done;
}
