"use client";

import { useEffect, useState } from "react";

// The two email switches on /profile (lib/email-preferences.ts). Saves on click; nothing is sent.
type Prefs = { alerts: boolean; news: boolean };

export function EmailPreferences() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    fetch("/api/account/email-prefs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setPrefs)
      .catch(() => setErr(true));
  }, []);

  async function save(patch: Partial<Prefs>) {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, ...patch });
    setErr(false);
    try {
      const r = await fetch("/api/account/email-prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!r.ok) throw new Error();
      setPrefs(await r.json());
    } catch {
      setPrefs(before);
      setErr(true);
    }
  }

  const rows: { key: keyof Prefs; label: string; sub: string }[] = [
    { key: "alerts", label: "Price alerts", sub: "Emails when a card you watch drops. Your watchlist stays." },
    { key: "news", label: "News and offers", sub: "Newsletter, release alerts and Premium offers." },
  ];

  return (
    <div className="card-surface mt-5 p-5" id="email">
      <h2 className="font-bold text-white">Email preferences</h2>
      <p className="mt-1 text-xs text-slate-500">Turn off what you don&apos;t want. Account and billing emails (sign-in, receipts) always arrive.</p>
      {rows.map((r) => (
        <label key={r.key} className="mt-3 flex cursor-pointer items-start justify-between gap-3 border-t border-ink-800 pt-3 text-sm">
          <span>
            <span className="block text-slate-200">{r.label}</span>
            <span className="block text-xs text-slate-500">{r.sub}</span>
          </span>
          <input type="checkbox" className="mt-1 h-5 w-5 accent-red-500" disabled={!prefs} checked={prefs ? prefs[r.key] : false} onChange={(e) => save({ [r.key]: e.target.checked })} />
        </label>
      ))}
      <button type="button" className="btn-ghost mt-4 text-sm" disabled={!prefs || (!prefs.alerts && !prefs.news)} onClick={() => save({ alerts: false, news: false })}>
        Unsubscribe from everything
      </button>
      {err && <p className="mt-2 text-xs text-red-400">Couldn&apos;t save. Try again, or reply to any of our emails and we&apos;ll do it by hand.</p>}
    </div>
  );
}
