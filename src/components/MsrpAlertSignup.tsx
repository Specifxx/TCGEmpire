"use client";

import { useEffect, useState } from "react";
import { useCountry } from "./CountryProvider";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { trackEvent } from "@/lib/analytics";
import type { ReleaseAlertSource } from "@/lib/release-alerts";

// "Tell me when it's in stock under MSRP" (2026-12-21, launch fortnight). One
// email, after the street date, once a real store has the set's sealed product
// in stock at or under its published MSRP in the visitor's market
// (lib/release-alerts.ts, scope "msrp"). Where no MSRP is published for the set,
// the copy says so and the email is the first booster box in stock instead.
// Same remembered address as the release alert (rc_alert_email).
const SAVED_EMAIL_KEY = "rc_alert_email";

export function MsrpAlertSignup({
  setCode,
  setName,
  source,
  boxMsrp,
  released = false,
  slim = false,
  className = "",
}: {
  setCode: string;
  setName: string;
  source: ReleaseAlertSource;
  /** The set's published booster box MSRP per market, in cents (lib/msrp.ts). */
  boxMsrp: Partial<Record<Country, number>>;
  /** After the street date the copy says "back in stock" rather than "at launch". */
  released?: boolean;
  /** One slim row with a one-line promise, for pages whose reader came for something else (2027-01-01). */
  slim?: boolean;
  className?: string;
}) {
  const { country } = useCountry();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" } | { kind: "error"; msg: string }>({ kind: "idle" });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SAVED_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch {
      /* storage blocked */
    }
  }, []);

  const msrp = boxMsrp[country];
  const place = COUNTRIES[country].place;
  const from = released ? "" : " from release day";
  const promise =
    msrp != null
      ? `One email${from}, the moment a store has it in stock at or under MSRP (${formatMoney(msrp, COUNTRIES[country].currency)} a booster box) in ${place}.`
      : `No list price for ${setName} has been published in ${place} yet, so we'll send one email${from}, once a booster box is in stock.`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state.kind === "busy") return;
    setState({ kind: "busy" });
    try {
      const res = await fetch("/api/alerts/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, setCode, market: country, source, website, alert: "msrp" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setState({ kind: "error", msg: data?.error ?? "Something went wrong — please try again." });
      try {
        localStorage.setItem(SAVED_EMAIL_KEY, email.trim().toLowerCase());
      } catch {
        /* ignore */
      }
      trackEvent("msrp_alert_submit", { set: setCode, source, market: country });
      setState({ kind: "ok" });
    } catch {
      setState({ kind: "error", msg: "Network error — please try again." });
    }
  }

  if (slim) {
    const line =
      msrp != null
        ? `One email${from}, when a store in ${place} has a booster box in stock at or under ${formatMoney(msrp, COUNTRIES[country].currency)}.`
        : `One email${from}, when a store in ${place} has a booster box in stock.`;
    return (
      <div data-msrp-alert={source} className={`card-surface border border-brand-500/30 p-4 ${className}`}>
        {state.kind === "ok" ? (
          <p role="status" className="text-sm text-brand-300">
            You&apos;re on the list. {line}
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="min-w-0 flex-[1_1_18rem]">
              <p className="font-bold text-white">Get an email when {setName} {msrp != null ? "is in stock at MSRP" : "boxes are in stock"}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{line} Free, no account. Unsubscribe anytime.</p>
            </div>
            <div className="min-w-0 flex-[1_1_18rem]">
              <div className="flex gap-2">
                <input type="email" required autoComplete="email" aria-label="Email address" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input min-w-0 flex-1" />
                <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
                <button type="submit" disabled={state.kind === "busy"} className="btn-primary shrink-0">
                  {state.kind === "busy" ? "Signing up…" : "Email me"}
                </button>
              </div>
              {state.kind === "error" && (
                <p role="alert" className="mt-2 text-sm text-red-400">
                  {state.msg}
                </p>
              )}
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div data-msrp-alert={source} className={`card-surface border border-brand-500/30 p-4 sm:p-5 ${className}`}>
      <h2 className="text-base font-bold text-white">Tell me when {setName} is in stock under MSRP</h2>
      {state.kind === "ok" ? (
        <p role="status" className="mt-2 text-sm text-brand-300">
          You&apos;re on the list. We check every store after each price run and email you once.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-2">
          <p className="text-sm leading-relaxed text-slate-300">{promise} Unsubscribe anytime.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email address"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input min-w-0 flex-1"
            />
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />
            <button type="submit" disabled={state.kind === "busy"} className="btn-primary shrink-0">
              {state.kind === "busy" ? "Signing up…" : "Email me"}
            </button>
          </div>
          {state.kind === "error" && (
            <p role="alert" className="mt-2 text-sm text-red-400">
              {state.msg}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
