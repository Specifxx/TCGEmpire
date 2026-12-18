"use client";

import { useEffect, useState } from "react";
import type { PassOffer } from "@/lib/premium-pass";
import { trackEvent } from "@/lib/analytics";
import { pabKey } from "@/lib/premium-ab";

// The one-off passes on /premium (owner, 2026-12-11; lib/premium-pass.ts): Day, Week and Month, charged once, never renewed.
// The server decides what is offered (none for a subscriber) and passes it in; a signed-out visitor signs in first and
// comes back here. Buying opens Stripe's one-off Checkout from /api/premium/pass; the webhook grants the time.
/** Opens a pass's one-off Checkout (signed out: sign in first, then back to the passes). Shared by the section and the plan card's tab. */
function usePassBuy(signedIn: boolean, back: string) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  async function buy(kind: string) {
    if (!signedIn) {
      location.href = `/login?src=premium_pass&next=${encodeURIComponent(back)}`;
      return;
    }
    setBusy(kind);
    setNote("");
    // A pass checkout is a Premium checkout start too (2026-12-18): it sent no event before, so the funnel never saw it.
    trackEvent("premium_checkout_started", { plan: `pass-${kind}`, source: "pass", pk: pabKey() });
    try {
      const r = await fetch("/api/premium/pass", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pass: kind }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (j.url) {
        location.href = j.url;
        return;
      }
      setNote(j.error ?? "Couldn't open checkout. Try again.");
    } catch {
      setNote("Network error. Try again.");
    }
    setBusy(null);
  }
  return { busy, note, buy };
}

/** How long a pass lasts, in two words, for the plan card's rows. */
export function passSpan(p: Pick<PassOffer, "kind" | "days">): string {
  if (p.days === null) return "Premium for good";
  return p.days === 1 ? "24 hours" : `${p.days} days`;
}

/**
 * The passes as stacked rows inside the plan card's "One-off passes" tab (owner, 2026-12-11: "another tab here that says
 * one off passes"): name and length on the left, one button carrying the price on the right, so nothing collides at phone width.
 */
export function PassRows({ offers, signedIn, readOnly = false }: { offers: PassOffer[]; signedIn: boolean; readOnly?: boolean }) {
  const { busy, note, buy } = usePassBuy(signedIn, "/premium?tab=passes#pro-plan");
  return (
    <div data-pass-rows>
      <ul className="space-y-2">
        {offers.map((p) => (
          <li key={p.kind} className="flex items-center justify-between gap-3 rounded-md border border-ink-700 bg-ink-950 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">{p.title}</p>
              <p className="text-xs text-slate-400">
                {passSpan(p)}
                {p.kind === "founder" && p.left !== null ? ` · ${p.left} of 100 left` : ""}
              </p>
            </div>
            {readOnly ? (
              <span className="shrink-0 text-sm font-semibold tabular-nums text-white">{p.label}</span>
            ) : (
            <button
              type="button"
              className="btn-primary shrink-0 px-4 py-2 text-sm tabular-nums"
              disabled={busy !== null}
              onClick={() => buy(p.kind)}
              aria-label={`${p.cta}, ${p.label}`}
            >
              {busy === p.kind ? "Opening…" : p.label}
            </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-400">
        Charged once, never renews, nothing to cancel.{signedIn ? "" : " You sign in first, then pay with Stripe."}
      </p>
      {note && (
        <p className="mt-2 text-sm text-rose-400" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}

export function PremiumPasses({ offers, signedIn, heading = "Rather not subscribe? Buy a pass" }: { offers: PassOffer[]; signedIn: boolean; heading?: string }) {
  const { busy, note, buy } = usePassBuy(signedIn, "/premium#passes");
  if (!offers.length) return null;

  return (
    <section id="passes" aria-label="One-off Premium passes" className="scroll-mt-header mx-auto mt-8 max-w-3xl" data-premium-passes>
      <h2 className="text-center text-lg font-bold text-white">{heading}</h2>
      <p className="mt-1 text-center text-sm text-slate-400">Every Premium feature for a set time. Charged once, never renews, nothing to cancel.</p>
      <div className={`mt-4 grid gap-3 ${offers.length > 3 ? "sm:grid-cols-2" : "md:grid-cols-3"}`}>
        {offers.map((p) => (
          <div key={p.kind} className="flex flex-col rounded-xl border border-ink-700 bg-ink-900 p-4">
            <p className="font-semibold text-white">{p.title}</p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums text-white">{p.label}</p>
            <p className="mt-1 flex-1 text-sm text-slate-400">
              {p.line}
              {p.kind === "founder" && p.left !== null ? ` ${p.left} of 100 places left.` : ""}
            </p>
            <button type="button" className="btn-ghost mt-3 w-full justify-center" disabled={busy !== null} onClick={() => buy(p.kind)}>
              {busy === p.kind ? "Opening secure checkout…" : signedIn ? p.cta : `Sign in to buy`}
            </button>
          </div>
        ))}
      </div>
      {note && (
        <p className="mt-3 text-center text-sm text-rose-400" role="alert">
          {note}
        </p>
      )}
    </section>
  );
}

/** "Ends in 5 h 12 min" for a pass, updated each minute, so a member always sees exactly when it stops. */
export function PassTimeLeft({ until }: { until: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const left = Date.parse(until) - now;
  if (left <= 0) return <span>Ended. Reload the page.</span>;
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return <span>Ends in {d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${Math.max(1, m)} min`}</span>;
}

/** Back from a pass's Checkout (?pass=1): the webhook adds the time within seconds, so wait a moment and show the page again. */
export function PassReturn() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("pass") !== "1") return;
    setShow(true);
    const t = setTimeout(() => location.replace("/premium"), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <p className="mx-auto mt-4 max-w-md rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-center text-sm font-semibold text-emerald-300" role="status">
      Payment received ✓ Adding your Premium time…
    </p>
  );
}
