"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePremiumDialog } from "@/components/PremiumDialog";
import { DEAL_ALERT_DEFAULT_PCT, DEAL_ALERT_PCTS, DEAL_ALERT_SURFACE } from "@/lib/deal-alerts";

// "Email me new deals" on the Deal Finder (lib/deal-alerts.ts; owner, 2026-12-16, Pricempire's Smart Alerts).
// Everyone sees the form. A Premium member saves it; a free member's Save opens the upgrade dialog with the
// surface "gate:deal-alert"; a signed-out visitor is sent to sign in first. Reads its state after mount from
// /api/deal-alert, so the server page stays the same for every visitor (no cookie read in the page).

type Saved = { market: string; minPct: number; maxCents: number | null } | null;

function symbolFor(currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? "$";
  } catch {
    return "$";
  }
}

export function DealAlertBox({ market, currency }: { market: string; currency: string }) {
  const currencySymbol = symbolFor(currency);
  const { open } = usePremiumDialog();
  const [me, setMe] = useState<{ signedIn: boolean; premium: boolean } | null>(null);
  const [saved, setSaved] = useState<Saved>(null);
  const [pct, setPct] = useState<number>(DEAL_ALERT_DEFAULT_PCT);
  const [max, setMax] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/deal-alert", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live || !j) return;
        setMe({ signedIn: !!j.signedIn, premium: !!j.premium });
        if (j.alert) {
          setSaved(j.alert);
          setPct(j.alert.minPct);
          setMax(j.alert.maxCents != null ? String(j.alert.maxCents / 100) : "");
        }
      })
      .catch(() => null);
    return () => {
      live = false;
    };
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (me && !me.premium && me.signedIn) {
      open(DEAL_ALERT_SURFACE);
      return;
    }
    setState("busy");
    setError("");
    const maxCents = max.trim() ? Math.round(Number(max) * 100) : null;
    const res = await fetch("/api/deal-alert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ market, minPct: pct, maxCents }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (res?.status === 401) {
      window.location.href = `/login?src=deal_alert&next=${encodeURIComponent("/tools/deal-finder")}`;
      return;
    }
    if (res?.status === 402) {
      setState("idle");
      open(DEAL_ALERT_SURFACE);
      return;
    }
    if (!res?.ok) {
      setState("error");
      setError(j?.error ?? "Couldn't save that. Try again in a minute.");
      return;
    }
    setSaved(j.alert);
    setState("saved");
  }

  async function stop() {
    setState("busy");
    const res = await fetch("/api/deal-alert", { method: "DELETE" }).catch(() => null);
    if (res?.ok) setSaved(null);
    setState("idle");
  }

  const isMember = !!me?.premium;
  return (
    <section aria-labelledby="deal-alert-h" className="card-surface mb-4 p-4" data-deal-alert>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="deal-alert-h" className="text-base font-extrabold text-white">
          Email me new deals
        </h2>
        {!isMember && <span className="text-xs font-semibold text-amber-300">Premium</span>}
      </div>
      <p className="mt-1 text-sm text-slate-400">
        One email a day when a store in your market lists a card this far under TCGplayer&apos;s market price. Only deals
        you haven&apos;t been sent before.
      </p>
      {saved && (
        <p className="mt-2 text-sm text-emerald-300">
          On: {saved.minPct}%+ under market{saved.maxCents != null ? `, under ${currencySymbol}${(saved.maxCents / 100).toFixed(2)}` : ""}.{" "}
          <button type="button" onClick={stop} className="underline hover:text-white">
            Turn off
          </button>
        </p>
      )}
      <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-slate-400">
          At least
          <select
            value={pct}
            onChange={(e) => setPct(Number(e.target.value))}
            className="mt-1 block h-11 rounded-lg border border-white/10 bg-slate-900 px-3 text-base text-white"
          >
            {DEAL_ALERT_PCTS.map((p) => (
              <option key={p} value={p}>
                {p}% under market
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          Under (optional)
          <span className="mt-1 flex h-11 items-center rounded-lg border border-white/10 bg-slate-900 px-3">
            <span className="text-slate-500">{currencySymbol}</span>
            <input
              inputMode="decimal"
              value={max}
              onChange={(e) => setMax(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="any price"
              className="ml-1 w-24 bg-transparent text-base text-white rounded outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            />
          </span>
        </label>
        <button type="submit" disabled={state === "busy"} className="btn-primary h-11">
          {state === "busy" ? "Saving…" : saved ? "Update alert" : isMember ? "Save alert" : "Get deal alerts"}
        </button>
      </form>
      {state === "saved" && <p className="mt-2 text-sm text-emerald-300">Saved. The first email comes after the next price update with a match.</p>}
      {state === "error" && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {me && !me.signedIn && (
        <p className="mt-2 text-xs text-slate-500">
          <Link href={`/login?src=deal_alert&next=${encodeURIComponent("/tools/deal-finder")}`} className="underline">
            Sign in
          </Link>{" "}
          to save one. Deal alerts come with Premium.
        </p>
      )}
    </section>
  );
}

export function DealAlertStop({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  async function stop() {
    setState("busy");
    const res = await fetch(`/api/deal-alert/stop`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token }),
    }).catch(() => null);
    setState(res?.ok ? "done" : "error");
  }
  return (
    <div className="card-surface p-6 text-center">
      <h1 className="text-xl font-bold text-white">Stop deal alerts</h1>
      {state === "done" ? (
        <p className="mt-3 text-sm text-slate-300">Done. You won&apos;t get any more deal alert emails. Price alerts are separate.</p>
      ) : (
        <>
          <p className="mt-3 text-sm text-slate-300">This turns off your Deal Finder email. You can turn it back on from the Deal Finder.</p>
          <button onClick={stop} disabled={!token || state === "busy"} className="btn-primary mt-5">
            {state === "busy" ? "Stopping…" : "Stop deal alerts"}
          </button>
          {state === "error" && <p className="mt-3 text-sm text-red-400">Couldn&apos;t do that. The link may be incomplete.</p>}
        </>
      )}
    </div>
  );
}
