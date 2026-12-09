"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// /admin/sister-ads: record what a spotlight store says our visitors bought in a month (owner, 2026-12-09), so /admin/earnings
// can set what it pays against what a commission would have paid. Saving a month again replaces it.
export function StoreSalesForm({ adminKey, hosts }: { adminKey: string; hosts: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy(true);
    const res = await fetch("/api/admin/sister-ads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "record_sales", host: f.host, month: f.month, salesUsd: Number(f.salesUsd), orders: Number(f.orders || 0), key: adminKey || undefined }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setMsg(res?.ok ? "Saved." : (data?.error ?? "Failed"));
    setBusy(false);
    router.refresh();
  }
  if (!hosts.length) return null;
  return (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2 rounded-xl border border-ink-700 bg-ink-850 p-3 text-xs text-slate-300">
      <p className="w-full font-bold text-white">Store-reported sales from our visitors</p>
      <label className="flex flex-col">
        Store
        <select name="host" className="mt-1 rounded bg-ink-800 px-2 py-1 text-white">
          {hosts.map((h) => <option key={h}>{h}</option>)}
        </select>
      </label>
      <label className="flex flex-col">
        Month
        <input name="month" required defaultValue={new Date().toISOString().slice(0, 7)} pattern="\d{4}-\d{2}" className="mt-1 w-24 rounded bg-ink-800 px-2 py-1 text-white" />
      </label>
      <label className="flex flex-col">
        Sales (US$, convert if they report £)
        <input name="salesUsd" type="number" min="0" step="0.01" required className="mt-1 w-28 rounded bg-ink-800 px-2 py-1 text-white" />
      </label>
      <label className="flex flex-col">
        Orders
        <input name="orders" type="number" min="0" step="1" className="mt-1 w-20 rounded bg-ink-800 px-2 py-1 text-white" />
      </label>
      <button type="submit" disabled={busy} className="rounded bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-500">Save</button>
      {msg && <span>{msg}</span>}
    </form>
  );
}
