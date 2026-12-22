"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { FREE_ALERT_IN_USE } from "@/lib/alert-limits";
import { currencyOf, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { ENTRY_TIER_NAME } from "@/lib/site";
import { BULK_TARGET_PCTS } from "@/lib/target-percent";
import { PremiumButton } from "./PremiumButton";

/**
 * Straight after a signed-in visitor turns a card's alert on: "Only care about a bigger drop?", one tap for a target 5 to 20%
 * under today's price (lib/target-bulk.ts applyOneTarget). A free account has one target; when it is on another card the
 * answer is the upgrade, the same wall as the typed field. Drawn only after the visitor's own tap, so nothing moves uninvited.
 */
export function TargetAsk({ cardId, market }: { cardId: string; market: string }) {
  const [state, setState] = useState<"ask" | "busy" | "full">("ask");
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(pct: number) {
    setState("busy");
    setError(null);
    const res = await fetch("/api/alerts/watchlist/targets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId, market, pct }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { targetCents?: number; error?: string } | null;
    trackEvent("target_ask", { k: res?.ok ? "set" : res?.status === 402 ? "full" : "error" });
    if (res?.ok && typeof data?.targetCents === "number") return setSaved(data.targetCents);
    setState(res?.status === 402 ? "full" : "ask");
    if (res?.status !== 402) setError(data?.error ?? "Couldn't save that. Try again.");
  }

  if (saved != null) {
    return (
      <p className="mt-2 text-sm text-slate-300" role="status">
        We&apos;ll also email you when a store has it at <strong className="text-white">{formatMoney(saved, currencyOf(market as Country))}</strong> or less.
      </p>
    );
  }
  if (state === "full") {
    return (
      <p className="mt-2 text-sm text-slate-300" role="status">
        {FREE_ALERT_IN_USE}{" "}
        <PremiumButton surface="gate:target-limit" className="font-semibold text-gold underline-offset-2 hover:underline">
          See {ENTRY_TIER_NAME}
        </PremiumButton>
      </p>
    );
  }
  return (
    <div className="mt-2" data-target-ask>
      <div role="group" aria-label="Email me when it drops this much" className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
        <span>Also email me when it drops</span>
        {BULK_TARGET_PCTS.map((p) => (
          <button key={p} type="button" disabled={state === "busy"} onClick={() => pick(p)} className="btn-ghost min-h-11 px-3 text-sm">
            {p}%
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-sm text-down" role="alert">{error}</p>}
    </div>
  );
}
