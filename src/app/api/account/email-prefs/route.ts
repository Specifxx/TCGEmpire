import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getEmailPrefs, setAlertsPref, setNewsPref } from "@/lib/email-preferences";

export const dynamic = "force-dynamic";

// The signed-in member's email switches (/profile): GET reads them, POST { alerts?, news? } sets either. Own address only.
function sameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser callers carry no cookie
  try {
    return new URL(origin).host === (req.headers.get("host") ?? "");
  } catch {
    return false;
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  return NextResponse.json(await getEmailPrefs(user.email.toLowerCase()), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!sameSite(req)) return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { alerts?: unknown; news?: unknown } | null;
  const email = user.email.toLowerCase();
  if (typeof body?.alerts === "boolean") await setAlertsPref(email, body.alerts, "page");
  if (typeof body?.news === "boolean") await setNewsPref(email, body.news);
  return NextResponse.json(await getEmailPrefs(email), { headers: { "Cache-Control": "no-store" } });
}
