"use client";

import { useState } from "react";

// /admin/partners buttons: change a partner's status, mark a payout paid (books the cost) or reject it.
async function post(body: Record<string, unknown>): Promise<string> {
  const r = await fetch("/api/admin/partners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = (await r?.json().catch(() => null)) as { error?: string } | null;
  return r?.ok ? "Saved. Reload to see it." : d?.error ?? "Failed.";
}

export function PartnerStatusButtons({ id, status }: { id: string; status: string }) {
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {["active", "review", "suspended"]
        .filter((s) => s !== status)
        .map((s) => (
          <button key={s} type="button" className="rounded border border-ink-600 px-2 py-0.5 text-xs text-slate-200" onClick={async () => setMsg(await post({ action: "status", id, status: s }))}>
            {s}
          </button>
        ))}
      {msg && <span className="text-xs text-slate-400">{msg}</span>}
    </span>
  );
}

export function PayoutActions({ payoutId }: { payoutId: string }) {
  const [ref, setRef] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <input placeholder="PayPal/Wise ref" value={ref} onChange={(e) => setRef(e.target.value)} className="input w-40 text-xs" />
      <button type="button" className="rounded bg-brand-500 px-2 py-0.5 text-xs font-bold text-ink-950" onClick={async () => setMsg(await post({ action: "paid", payoutId, reference: ref }))}>
        Mark paid
      </button>
      <button type="button" className="rounded border border-ink-600 px-2 py-0.5 text-xs text-slate-200" onClick={async () => setMsg(await post({ action: "reject", payoutId }))}>
        Reject
      </button>
      {msg && <span className="text-xs text-slate-400">{msg}</span>}
    </span>
  );
}
