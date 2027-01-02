import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";
import { APP_SCAN_GAMES, readAppCard, type AppScanGame } from "@/lib/scan/read";
import { SCAN_MAX_IMAGE_BYTES, utcDay } from "@/lib/scan/caps";
import { appScanConfig, sisterDayKey, sisterVisitorKey } from "@/lib/scan/sister";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// The second look of the iPhone scanner apps (scanner-ios/; lib/scan/sister.ts "The iPhone scanner apps"). POST { image: <base64 JPEG>, game }
// -> what was read, never which card. One Haiku call; no session, no cookie, no eBay, and the photo is not stored. Websites may not call it.
export async function POST(req: Request) {
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (req.headers.get("origin")) return json({ error: "Not allowed." }, 403);
  const cfg = appScanConfig();
  if (!cfg.enabled) return json({ error: "Off." }, 404);

  const body = (await req.json().catch(() => null)) as { image?: unknown; game?: unknown } | null;
  const image = typeof body?.image === "string" ? body.image : "";
  const game = APP_SCAN_GAMES.find((g) => g === body?.game) as AppScanGame | undefined;
  if (!game || !image || image.length > SCAN_MAX_IMAGE_BYTES || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200))) return json({ error: "Bad request." }, 400);

  const day = utcDay();
  const keys = [sisterDayKey("app", day), sisterVisitorKey("app", clientIp(req), day, process.env.AUTH_SECRET || "scan")];
  const add = (key: string, n: number) => prisma.counter.upsert({ where: { key }, create: { key, value: Math.max(0, n) }, update: { value: { increment: n } } });
  const back = (...k: string[]) => Promise.all(k.map((key) => add(key, -1).catch(() => {})));
  if ((await add(keys[1], 1)).value > cfg.perVisitor) return json({ error: "Enough for today." }, 429);
  if ((await add(keys[0], 1)).value > cfg.dailyCap) return json({ error: "Enough for today." }, 429);

  try {
    const r = await readAppCard(new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 15_000 }), image, game);
    return json({ reading: r.reading });
  } catch {
    await back(...keys);
    return json({ error: "Could not read it now." }, 502);
  }
}
