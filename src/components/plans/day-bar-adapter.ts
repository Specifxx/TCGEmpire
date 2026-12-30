"use client";

// How the day-of-Premium row reaches THIS site's accounts. DayBar.tsx is the same on every site; this file is not.
// Rift: the session cookie, this site's own /api/loyalty.
import { invalidateMe, useMe } from "@/lib/use-me";
import { trackEvent } from "@/lib/analytics";
import type { DayState } from "./DayBar";

export const SIGN_IN_HREF = "/login?next=%2Fprofile";
export const ACCOUNT_HREF = "/profile#rewards";

/** Who is signed in here (undefined until known, null for nobody). */
export function useAccount(): string | null | undefined {
  const me = useMe();
  return me.loaded ? (me.user ? (me.inviteCode ?? "me") : null) : undefined;
}

export type LoyaltyAnswer = { state: DayState; note: string | null } | { state: null; error: string; signedOut: boolean };

export async function askLoyalty(body: { action?: "checkin" | "redeem"; reward?: string }): Promise<LoyaltyAnswer> {
  try {
    const r = await fetch("/api/loyalty", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as DayState & { ok?: boolean; error?: string; note?: string | null };
    if (r.ok && j.ok) return { state: j, note: j.note ?? null };
    return { state: null, error: j.error ?? "That didn't work. Try again.", signedOut: r.status === 401 };
  } catch {
    return { state: null, error: "That didn't work. Try again.", signedOut: false };
  }
}

/** Premium has just come on: the page reads the member again. */
export async function afterClaim(): Promise<void> {
  invalidateMe();
}

export function track(event: string, props: Record<string, string | number>): void {
  trackEvent(event, props);
}
