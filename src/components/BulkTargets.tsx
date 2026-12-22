"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { BULK_TARGET_DEFAULT, BULK_TARGET_PCTS } from "@/lib/target-percent";

type SetRow = { id: string; targetCents: number };

/**
 * "Email me when any of these drops 10%" (Premium): one tap sets a target on every watched card that has none
 * (lib/target-bulk.ts). `count` is how many have none. The result says exactly how many were set and how many had no
 * store price to work from, and Undo clears only those. On /watching, /dashboard and /premium/welcome.
 */
export function BulkTargets({
  count,
  place,
  onChange,
  className = "",
}: {
  count: number;
  /** Where it is drawn, for the usage event. */
  place: "watching" | "dashboard" | "welcome";
  /** The new targets, or the same ids with null after Undo: the watchlist updates its own fields. */
  onChange?: (rows: { id: string; targetCents: number | null }[]) => void;
  className?: string;
}) {
  const [pct, setPct] = useState<number>(BULK_TARGET_DEFAULT);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ set: SetRow[]; skipped: number; pct: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function post(body: unknown): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/alerts/watchlist/targets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as Record<string, unknown> | null;
    setBusy(false);
    if (res?.ok) return data ?? {};
    setError(typeof data?.error === "string" ? data.error : "Couldn't save that. Try again in a minute.");
    return null;
  }

  async function apply() {
    const d = await post({ pct });
    if (!d) return;
    const set = Array.isArray(d.set) ? (d.set as SetRow[]) : [];
    setDone({ set, skipped: Number(d.skipped) || 0, pct });
    onChange?.(set);
    trackEvent("bulk_targets", { k: `${place}:set` });
  }

  async function undo() {
    if (!done?.set.length) return;
    const ids = done.set.map((r) => r.id);
    if (!(await post({ undo: ids }))) return;
    onChange?.(ids.map((id) => ({ id, targetCents: null })));
    setDone(null);
    trackEvent("bulk_targets", { k: `${place}:undo` });
  }

  if (!done && count < 1) return null;
  const cards = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

  return (
    <div className={className} data-bulk-targets={place}>
      {done ? (
        <p className="text-sm text-slate-300" role="status">
          {done.set.length > 0 ? (
            <>
              <strong className="text-white">Done.</strong> We&apos;ll email you when any of {done.set.length === 1 ? "that" : "those"}{" "}
              {cards(done.set.length)} drops {done.pct}% from today&apos;s price.{" "}
              <button type="button" onClick={undo} disabled={busy} className="min-h-11 font-semibold text-brand-400 hover:underline">
                Undo
              </button>
            </>
          ) : (
            <>No store has a price for {done.skipped === 1 ? "that card" : "those cards"} today, so there was nothing to set.</>
          )}
          {done.set.length > 0 && done.skipped > 0 && (
            <span className="block text-xs text-slate-500">
              {cards(done.skipped)} had no store price today and {done.skipped === 1 ? "was" : "were"} left as {done.skipped === 1 ? "it is" : "they are"}.
            </span>
          )}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-300">
          <label className="flex flex-wrap items-center gap-2">
            Email me when a card I watch drops
            <select
              value={pct}
              onChange={(e) => setPct(Number(e.target.value))}
              className="h-11 rounded-lg border border-ink-700 bg-ink-900 px-2 text-base text-white"
            >
              {BULK_TARGET_PCTS.map((p) => (
                <option key={p} value={p}>
                  {p}%
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={apply} disabled={busy} className="btn-primary min-h-11 text-sm">
            {busy ? "Setting…" : `Set on ${cards(count)}`}
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-down" role="alert">{error}</p>}
    </div>
  );
}
