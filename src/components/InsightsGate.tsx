"use client";

import { useState, type ReactNode } from "react";
import { LockIcon, useFeatureGate } from "@/components/useFeatureGate";
import { trackEvent } from "@/lib/analytics";

// Market Insights' lists (app/market/insights): every visitor sees the first FREE_ROWS of a signal, members every row and the
// screen (a set or product-type filter). The lock is useFeatureGate's: never hidden, pressing it opens the upgrade dialog with
// surface gate:market-insights (lib/upgrade-intent.ts). The rows are all in the HTML either way: Premium sells the full
// list and the screen, never a price; the cheapest price stays free on every product page.
export const FREE_ROWS = 3;

export function InsightsGate({ rows, groups, noun }: { rows: ReactNode[]; groups: (string | null)[]; noun: string }) {
  const gate = useFeatureGate("gate:market-insights");
  const [screen, setScreen] = useState("");
  const options = [...new Set(groups.filter((g): g is string => !!g))].sort();
  const member = gate.ready && !gate.locked;
  const shown = member ? rows.filter((_, i) => !screen || groups[i] === screen) : rows.slice(0, FREE_ROWS);
  const hidden = rows.length - FREE_ROWS;
  return (
    <div>
      {member && options.length > 1 && (
        <label className="mb-2 flex items-center gap-2 text-xs text-slate-400">
          Screen
          <select
            value={screen}
            onChange={(e) => {
              setScreen(e.target.value);
              trackEvent("market_insights", { k: "screen" });
            }}
            className="rounded-md border border-ink-700 bg-ink-900 px-2 py-1 text-xs text-slate-200"
          >
            <option value="">All</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      )}
      <ul className="divide-y divide-ink-800 rounded-xl border border-ink-800" onClick={() => trackEvent("market_insights", { k: "row" })}>
        {shown}
      </ul>
      {!member && hidden > 0 && (
        <button
          type="button"
          onClick={() => {
            trackEvent("market_insights", { k: "lock" });
            gate.press(() => undefined);
          }}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-400/20"
        >
          <LockIcon />
          {hidden} more {noun} and the screen are in Premium
        </button>
      )}
    </div>
  );
}
