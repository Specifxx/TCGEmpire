"use client";

import { useEffect, useState } from "react";
import type { PassOffer } from "@/lib/premium-pass";

// The one-off passes on /premium (owner, 2026-12-11; lib/premium-pass.ts): Day, Week and Month, charged once, never renewed.
// The server decides what is offered (none for a subscriber) and passes it in; a signed-out visitor signs in first and
// comes back here. Buying opens Stripe's one-off Checkout from /api/premium/pass; the webhook grants the time.
export function PremiumPasses({ offers, signedIn, heading = "Rather not subscribe? Buy a pass" }: { offers: PassOffer[]; signedIn: boolean; heading?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  if (!offers.length) return null;

  async function buy(kind: string) {
    if (!signedIn) {
      location.href = `/login?src=premium_pass&next=${encodeURIComponent("/premium#passes")}`;
      return;
    }
    setBusy(kind);
    setNote("");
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

  return (
    <section id="passes" aria-label="One-off Premium passes" className="scroll-mt-header mx-auto mt-8 max-w-3xl" data-premium-passes>
      <h2 className="text-center text-lg font-bold text-white">{heading}</h2>
      <p className="mt-1 text-center text-sm text-slate-400">Every Premium feature for a set time. Charged once, never renews, nothing to cancel.</p>
      <div className={`mt-4 grid gap-3 ${offers.length > 3 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {offers.map((p) => (
          <div key={p.kind} className="rounded-xl border border-ink-700 bg-ink-900 p-4">
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-white">{p.title}</span>
              <span className="text-xl font-extrabold text-white">{p.label}</span>
            </p>
            <p className="mt-1 text-sm text-slate-400">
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
