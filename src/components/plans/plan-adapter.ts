"use client";

// How the plan page and the Gold tools reach THIS site's accounts and checkout. Every other file in components/plans is the
// same on every site; this one is not. Rift: the session from useMe, Stripe through /api/premium/* and /api/stores/checkout.
import { useMe, invalidateMe } from "@/lib/use-me";
import { firePremiumClickBeacon, trackEvent } from "@/lib/analytics";
import { pabKey } from "@/lib/premium-ab";
import { markSignupSource } from "@/lib/signup-source";
import { premiumStartHref } from "@/lib/premium-start";
import { recallPremiumSurface } from "@/lib/premium-surface";
import { useIsNativeApp } from "@/lib/native";
import { useEffect, useState } from "react";
import { cardHref } from "@/lib/card-url";
import { cardDisplayName } from "@/lib/card-name";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import type { CardTileData } from "@/components/CardTile";
import type { PlanLevel } from "@/lib/plans";

export interface PlanState {
  /** The session answer has arrived. */
  ready: boolean;
  signedIn: boolean;
  level: PlanLevel | null;
  /** False once the account has had its free days; left out while we do not know, which means offer them. */
  trial?: boolean;
}
export interface MemberInfo {
  level: PlanLevel;
  billing: "month" | "year" | null;
  /** Checkout would accept this account (a pass holder, an admin). */
  canCheckout: boolean;
  /** That checkout would start with the free days. */
  trial?: boolean;
  canUpgradeGold: boolean;
  canSwitchAnnual: boolean;
  canManage: boolean;
  /** Gold to Silver on the same subscription. */
  canGoSilver: boolean;
  /** Renewal is off, and can be turned back on here. */
  ending: boolean;
  canKeep: boolean;
  /** Paid up to (ISO). */
  until: string | null;
  source: "pass" | "lifetime" | "subscription" | null;
  who: string | null;
}
/** The member's own watches, nearest to their price first. */
export interface MyWatches {
  total: number;
  items: { key: string; name: string; href: string | null; price: string | null; note: string | null; hit: boolean }[];
}

export function usePlan(): PlanState {
  const me = useMe();
  return { ready: me.loaded, signedIn: !!me.user, level: me.level, trial: me.user ? me.trialEligible : undefined };
}

/** Rift's server page passes the member's details in, so nothing is loaded here. */
export function useMemberInfo(given: MemberInfo | null | undefined): MemberInfo | null {
  return given ?? null;
}

/** False inside the Android app, where Google does not allow a sale outside its own billing. */
export function useCanBuy(): boolean {
  return !useIsNativeApp();
}

export function track(event: string, props: Record<string, string | number | boolean>): void {
  trackEvent(event, props);
}
/** A press on something that leads to the plans, with the surface it came from. */
export function planClick(surface: string): void {
  firePremiumClickBeacon(surface);
}

async function post(url: string, body: unknown, method = "POST"): Promise<{ url?: string; ok?: boolean; error?: string; signIn?: string }> {
  try {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = (await r.json().catch(() => ({}))) as { url?: string; error?: string; signIn?: string };
    return r.ok ? { ok: true, ...d } : { error: d.error ?? "That didn't work. Try again.", signIn: d.signIn };
  } catch {
    return { error: "Network error. Try again." };
  }
}
const follow = (d: { url?: string; error?: string; signIn?: string }): string | null => {
  const to = d.url ?? d.signIn;
  if (to) location.href = to;
  return to ? null : (d.error ?? "That didn't work. Try again.");
};

/** Opens Stripe for Silver or Gold. Returns an error to show, or null when the browser is on its way. */
export async function startPlan(tier: "silver" | "gold", interval: "month" | "year", state: PlanState): Promise<string | null> {
  const plan = interval === "year" ? "annual" : "monthly";
  const key = tier === "gold" ? "gold" : "premium";
  if (!state.signedIn) {
    trackEvent("premium_signin_step", { tier: key, plan, source: "plans" });
    markSignupSource("premium_cta");
    location.href = premiumStartHref({ tier: key, plan, src: "premium-page" });
    return null;
  }
  trackEvent("premium_checkout_started", { plan, tier: key, source: "plans", pk: pabKey() });
  return follow(await post("/api/premium/checkout", { plan, tier: key, surface: recallPremiumSurface() }));
}

export async function startDiamond(interval: "month" | "year", storeName: string, storeUrl: string, state: PlanState): Promise<string | null> {
  if (!state.signedIn) {
    location.href = `/login?next=${encodeURIComponent("/premium?plan=diamond")}`;
    return null;
  }
  trackEvent("premium_checkout_started", { plan: interval === "year" ? "annual" : "monthly", tier: "diamond", source: "plans", pk: pabKey() });
  return follow(await post("/api/stores/checkout", { storeName, storeUrl, plan: interval === "year" ? "annual" : "monthly" }));
}

export async function buyPass(kind: string, state: PlanState): Promise<string | null> {
  if (!state.signedIn) {
    location.href = `/login?src=premium_pass&next=${encodeURIComponent("/premium#passes")}`;
    return null;
  }
  trackEvent("premium_checkout_started", { plan: `pass-${kind}`, source: "pass", pk: pabKey() });
  return follow(await post("/api/premium/pass", { pass: kind }));
}

/** Silver to Gold on the same subscription. */
export async function upgradeToGold(): Promise<string | null> {
  return changePlan("/api/premium/upgrade", { to: "gold" });
}
export async function switchToAnnual(): Promise<string | null> {
  return changePlan("/api/premium/switch-to-annual", {});
}
export async function openBilling(): Promise<string | null> {
  return follow(await post("/api/premium/portal", {}));
}

async function changePlan(url: string, body: unknown): Promise<string | null> {
  const d = await post(url, body);
  if (d.error) return d.error;
  invalidateMe();
  location.reload();
  return null;
}
/** Gold to Silver on the same subscription: the unused part comes off the next bill. */
export const downgradeToSilver = () => changePlan("/api/premium/downgrade", { to: "silver" });
/** Turn renewal back on. Nothing is charged now. */
export const keepPlan = () => changePlan("/api/premium/resume", {});

type WatchItem = { id: string; market: string; lastPriceCents: number | null; targetCents: number | null; card: CardTileData };
/** The member's own cards, the ones at their price first. Null until the list has arrived. */
export function useMyWatches(): MyWatches | null {
  const [mine, setMine] = useState<MyWatches | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/alerts/watchlist", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: WatchItem[] } | null) => {
        if (!live || !d?.items) return;
        const rows = d.items.map((w) => {
          const cur = COUNTRIES[w.market as Country]?.currency;
          const price = w.lastPriceCents;
          const money = (c: number) => formatMoney(c, cur);
          const hit = !!price && !!w.targetCents && price <= w.targetCents;
          const gap = hit ? -1 : price && w.targetCents ? price / w.targetCents - 1 : Infinity;
          return {
            gap,
            row: { key: w.id, name: cardDisplayName(w.card.name, w.card), href: cardHref(w.card), price: price ? money(price) : null, note: hit ? "At your price" : w.targetCents ? `Your price ${money(w.targetCents)}` : price ? null : "Sold out", hit },
          };
        });
        setMine({ total: rows.length, items: rows.sort((a, b) => a.gap - b.gap).map((x) => x.row) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return mine;
}
export async function signOut(): Promise<void> {
  await post("/api/auth/logout", {});
  invalidateMe();
  location.reload();
}
