"use client";

import Link from "next/link";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { DEAL_ALERT_DEFAULT_PCT } from "@/lib/deal-alerts";

/**
 * Turns on the member's daily deals email with the Deal Finder's own default filter, in one tap. Opt-in: nothing is on until
 * the button is pressed, and "Turn off" is right there after. The full form (gap, price ceiling) stays on the Deal Finder.
 */
export function DealAlertOneTap({ market, place }: { market: string; place: "dashboard" | "welcome" }) {
  const [state, setState] = useState<"off" | "busy" | "on" | "error">("off");

  async function send(on: boolean) {
    setState("busy");
    const res = await fetch("/api/deal-alert", {
      method: on ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      ...(on ? { body: JSON.stringify({ market, minPct: DEAL_ALERT_DEFAULT_PCT, maxCents: null }) } : {}),
    }).catch(() => null);
    if (!res?.ok) return setState("error");
    setState(on ? "on" : "off");
    trackEvent("deal_alert_tap", { k: `${place}:${on ? "on" : "off"}` });
  }

  if (state === "on") {
    return (
      <p className="text-sm text-slate-300" role="status">
        <strong className="text-white">On.</strong> At most one email a day, only when there is a new deal.{" "}
        <button type="button" onClick={() => send(false)} className="min-h-11 font-semibold text-brand-400 hover:underline">
          Turn off
        </button>{" "}
        ·{" "}
        <Link href="/tools/deal-finder" prefetch={false} className="font-semibold text-brand-400 hover:underline">
          Change it
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-300">
      <span>Email me cards {DEAL_ALERT_DEFAULT_PCT}% or more under TCGplayer market</span>
      <button type="button" onClick={() => send(true)} disabled={state === "busy"} className="btn-primary min-h-11 text-sm">
        {state === "busy" ? "Saving…" : "Turn on"}
      </button>
      {state === "error" && <span className="text-down" role="alert">Couldn&apos;t save that. Try again in a minute.</span>}
    </div>
  );
}
