"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { trackEvent } from "@/lib/analytics";
import { trackSignupComplete } from "@/lib/growth-events";
import { useMe } from "@/lib/use-me";
import { freeWeekOpen } from "@/lib/premium-free-week";
import { useWatchlist } from "@/lib/use-watchlist";
import { readRecentCards } from "@/lib/recently-viewed";
import { useCountry } from "./CountryProvider";
import type { Country } from "@/lib/country";
import { PENDING_WATCH_KEY } from "@/lib/signup-source-shared";
import { markSignupSession } from "@/lib/signup-session";
import { Toast } from "./ui/Toast";
import { PAB3, pabCurrent, pabEnsureArm, pabKey } from "@/lib/premium-ab";

// Fires the sign_up analytics event for a BRAND-NEW account.
//
// WHY THIS EXISTS: the OAuth callback is the only code that knows whether a
// sign-in created an account (isNew) — but it's a server route, and analytics
// fire in the browser. The callback bridges the gap by appending
// ?welcome=<provider> to its redirect for new accounts only; this component,
// mounted once in the root layout, converts that param into a single
// trackEvent("sign_up", { method }) and then strips the param from the URL
// with router.replace — so a refresh, share, or bookmark of the landing page
// can never re-fire it. Returning sign-ins carry no param and fire nothing.
//
// ISR-safe: reads searchParams purely client-side, renders nothing, and query
// params never enter cached server HTML — so mounting it globally cannot leak
// per-user state into any shared page. Self-wrapped in <Suspense> (same
// pattern as GAPageViewTracker) because useSearchParams requires a boundary
// in the app router — callers just mount <SignupWelcome />.
const WELCOME_FREE = "Your free account is ready.";
const WELCOME_FREE_WEEK = "Your account is ready, with 7 days of Premium free.";
// P4 arm B (lib/premium-ab.ts PAB3, 21-28 Dec 2026): the one-off Day Pass in place of the setup link. Never a trial.
export const WELCOME_PASS = "Your free account is ready. Want every tool for a day? A Day Pass is US$0.99 and never renews.";
export const WELCOME_PASS_HREF = "/premium?tab=passes&src=welcome";

function SignupWelcomeInner() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const fired = useRef(false);
  const { user, loaded, premium } = useMe();
  const welcomed = useRef(false);
  const { watch } = useWatchlist();
  const { country } = useCountry();
  const claimed = useRef(false);
  const [toast, setToast] = useState<string | null>(null);
  // Only the welcome toast carries an action ("Get set up →"); the watch
  // toasts below clear it when they take over.
  const [toastAction, setToastAction] = useState<{ href: string; label: string } | null>(null);
  // The card they were just looking at, offered as one tap: an account that saves something comes back (2027-01-01).
  const [oneTap, setOneTap] = useState<{ id: string; name: string } | null>(null);
  // Kept around through the toast's own timeout so Toast's exit fade has
  // something to render for its last ~120ms instead of going blank.
  const lastToastRef = useRef<string | null>(null);
  if (toast) lastToastRef.current = toast;

  useEffect(() => {
    const welcome = searchParams?.get("welcome");
    if (!welcome || fired.current) return;
    fired.current = true;
    trackEvent("sign_up", { method: welcome });
    // The rest of this tab's session is the sign-up session: no Premium
    // slide-in until the next visit (lib/signup-session.ts).
    markSignupSession();
    // RETURNED TO THEIR PAGE, NOT THE DASHBOARD (2026-09-29): a new account
    // that signed up from a page goes back to it, which is right, but used to
    // get no sign that anything had changed. One quiet toast says the account
    // is ready and points at the setup checklist, without pulling them off
    // what they were doing. On /dashboard the page itself says it.
    if (pathname !== "/dashboard") {
      welcomed.current = true;
      // P4 (PAB3): both arms send the exposure when the toast shows; B offers the Day Pass.
      const p4 = pabCurrent()?.key === PAB3.key ? pabEnsureArm() : null;
      if (p4) trackEvent("pab_seen", { pk: pabKey() });
      if (p4 === "b") {
        setToast(WELCOME_PASS);
        setToastAction({ href: WELCOME_PASS_HREF, label: "See passes →" });
      } else {
        setToast(WELCOME_FREE);
        setToastAction({ href: "/dashboard", label: "Get set up →" });
        const seen = pathname?.startsWith("/premium") ? undefined : readRecentCards()[0];
        if (seen?.id && seen.name) setOneTap({ id: seen.id, name: seen.name });
      }
      setTimeout(() => {
        setToast((t) => (t === WELCOME_FREE || t === WELCOME_FREE_WEEK || t === WELCOME_PASS ? null : t));
      }, 12000);
    }
    // ?welcome= is set by the OAuth callback for a NEW account only, so this
    // is first-login-only by construction.
    trackSignupComplete(welcome);
    // A localStorage stamp, not a server field — /api/me has no createdAt.
    // This is the only code that knows a sign-in just created an account, so
    // it's the natural place to mark it; WelcomeChecklist (P6) reads this to
    // decide whether an account is "new enough" to still show onboarding.
    try {
      localStorage.setItem("rc_welcome_at", String(Date.now()));
    } catch {
      /* private mode — the checklist just never shows for this visitor */
    }
    // Rebuild the URL without the welcome param (keep anything else intact).
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete("welcome");
    const qs = rest.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname ?? "/", { scroll: false });
  }, [searchParams, pathname, router]);

  // A new account in the free Premium week test (lib/premium-free-week.ts, 2-16 Dec 2026) is Premium the moment it
  // exists: the same toast says so, once, and points at what Premium does instead of the checklist. /api/me answers
  // after the welcome effect, so the toast is swapped in place rather than shown twice.
  useEffect(() => {
    if (!welcomed.current || !loaded || !premium || !freeWeekOpen()) return;
    welcomed.current = false;
    setToast((t) => (t === WELCOME_FREE ? WELCOME_FREE_WEEK : t));
    setToastAction((a) => (a?.href === "/dashboard" ? { href: "/premium", label: "See what's in it →" } : a));
  }, [loaded, premium]);

  // Complete a watch that was mid-flight when the visitor chose the account
  // path in PriceAlertModal — the stash survives the OAuth round trip in
  // localStorage. Runs for NEW and RETURNING sign-ins alike (a returning
  // member who clicked the account option had the same pending watch), which
  // is why it keys off the signed-in state, not the welcome param.
  useEffect(() => {
    if (!loaded || !user || claimed.current) return;
    let pending: { cardId?: string; cardIds?: string[]; market?: string; label?: string } | null = null;
    try {
      const raw = localStorage.getItem(PENDING_WATCH_KEY);
      if (raw) pending = JSON.parse(raw);
      localStorage.removeItem(PENDING_WATCH_KEY);
    } catch {
      /* private mode / corrupt stash — nothing to complete */
    }
    if (!pending?.market) return;
    // One card (the card page's alert) or several (ChaseWatchCta's "follow the
    // chase cards", 2026-10-16). Capped: a stash is client-written.
    const ids = (Array.isArray(pending.cardIds) ? pending.cardIds : pending.cardId ? [pending.cardId] : [])
      .filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64)
      .slice(0, 12);
    if (!ids.length) return;
    claimed.current = true;
    const market = pending.market as Country;
    const label = typeof pending.label === "string" ? pending.label.slice(0, 60) : null;
    // At the free watchlist limit the card is not added, and the toast says
    // so plainly (no upsell here: the upgrade panel belongs to the heart the
    // member taps next, lib/free-limits.ts).
    void (async () => {
      let added = 0;
      let limitHit: number | null = null;
      setOneTap(null);
      for (const id of ids) {
        const ok = await watch(id, market, { onLimit: (l: { limit: number }) => (limitHit = l.limit) });
        if (ok) added++;
        if (limitHit !== null) break;
      }
      setToastAction(null);
      if (ids.length === 1) {
        setToast(added ? "Watching that card ✓ — it's on your watchlist" : limitHit !== null ? `That card wasn't added — your watchlist is at the free limit of ${limitHit} cards.` : null);
      } else if (added) {
        setToast(`Following ${added} ${label ?? "cards"} ✓ — we'll email you when their prices move`);
        setToastAction({ href: "/watching", label: "See them →" });
      } else if (limitHit !== null) {
        setToast(`Those cards weren't added — your watchlist is at the free limit of ${limitHit} cards.`);
      }
      setTimeout(() => setToast(null), 6000);
    })();
  }, [loaded, user, watch]);

  async function watchSeen(card: { id: string; name: string }) {
    setOneTap(null);
    setToastAction(null);
    let limit: number | null = null;
    const ok = await watch(card.id, country, { onLimit: (l: { limit: number }) => (limit = l.limit) });
    if (ok) trackEvent("welcome_pick_watch", { card_id: card.id });
    setToast(ok ? `Watching ${card.name} ✓ We'll email you when it hits a new low.` : limit !== null ? `Not added: your watchlist is at the free limit of ${limit} cards.` : "That didn't work. Try the heart on the card.");
    if (ok) setToastAction({ href: "/watching", label: "See it →" });
    setTimeout(() => setToast(null), 6000);
  }
  const offer = oneTap && toast === WELCOME_FREE ? oneTap : null;

  return (
    <Toast
      open={!!toast}
      message={offer ? `Your free account is ready. Get an email when ${offer.name} hits a new low?` : lastToastRef.current}
      action={
        offer ? (
          <button type="button" onClick={() => void watchSeen(offer)} className="btn-ghost shrink-0 whitespace-nowrap text-sm">
            Watch this price
          </button>
        ) : toastAction ? (
          <Link
            href={toastAction.href}
            onClick={() => setToast(null)}
            className="shrink-0 whitespace-nowrap text-sm font-semibold text-brand-300 underline-offset-2 hover:underline"
          >
            {toastAction.label}
          </Link>
        ) : undefined
      }
    />
  );
}

export function SignupWelcome() {
  return (
    <Suspense fallback={null}>
      <SignupWelcomeInner />
    </Suspense>
  );
}
