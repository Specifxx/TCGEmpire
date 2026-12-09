"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LINE_MAX } from "@/lib/sister-ads/spotlight";

// /admin/sister-ads: start a Store spotlight (lib/sister-ads/spotlight.ts). "Four free weeks" goes live at once with no card;
// "Offer a paid four weeks (US$49)" makes the store's pay link, to paste into an email.
export function SpotlightForm({ adminKey }: { adminKey: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function go(form: HTMLFormElement, action: "grant_spotlight" | "offer_spotlight") {
    if (!form.reportValidity()) return;
    const f = Object.fromEntries(new FormData(form).entries());
    if (action === "grant_spotlight" && !window.confirm(`Give ${f.name} four free weeks, live within six hours?`)) return;
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/admin/sister-ads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, action, key: adminKey || undefined }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setMsg(data?.error ?? "Failed");
    setMsg(action === "offer_spotlight" ? `Pay link: ${data.payUrl}` : `Live until ${new Date(data.endsAt).toUTCString()}`);
    router.refresh();
  }
  const input = "rounded border border-ink-700 bg-ink-900 px-2 py-1 text-sm text-white";
  return (
    <form className="mt-4 rounded-xl border border-ink-700 bg-ink-850 p-3 text-sm" onSubmit={(e) => e.preventDefault()}>
      <p className="font-semibold text-white">Store spotlight (Dex + MTG + OP, US$49 per four weeks; founding stores their own rate, lib/sister-ads/spotlight.ts FOUNDING_RATES)</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <input name="name" required maxLength={60} placeholder="Store name (Iconic Trading Cards)" className={input} />
        <input name="storeHost" required placeholder="Web address (iconic-tcg.com)" className={input} />
        <input name="line" maxLength={LINE_MAX} placeholder="Their one line (optional)" className={input} />
        <input name="email" type="email" required placeholder="Store email" className={input} />
        <select name="region" required defaultValue="UK" className={input}>
          {["UK", "US", "CA", "AU", "NZ", "EU", "SG"].map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={(e) => go(e.currentTarget.form!, "grant_spotlight")} className="rounded bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Four free weeks</button>
        <button type="button" disabled={busy} onClick={(e) => go(e.currentTarget.form!, "offer_spotlight")} className="rounded bg-ink-700 px-3 py-1 text-xs font-bold text-white">Offer a paid four weeks</button>
      </div>
      {msg && <p className="mt-2 break-all text-xs text-slate-300">{msg}</p>}
    </form>
  );
}
