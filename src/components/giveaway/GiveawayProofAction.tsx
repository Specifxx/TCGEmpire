"use client";

import { useState } from "react";

// /admin/giveaway's buttons for one winner's proof: approve, hide, or send the optional invite (api/admin/giveaway, lib/giveaway-proof.ts).
export function GiveawayProofAction({ giveaway, userId, action, label }: { giveaway: string; userId: string; action: "proof-approve" | "proof-hide" | "proof-invite"; label: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/admin/giveaway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giveaway, userId, action }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string; did?: string };
      if (!r.ok) setMsg(j.error ?? "Failed.");
      else {
        setMsg(j.did === "invited" ? "Invite sent." : `${j.did ?? "Done"}. Reloading…`);
        if (action !== "proof-invite") setTimeout(() => window.location.reload(), 900);
      }
    } catch {
      setMsg("Failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={go} disabled={busy} className="btn-primary">
        {busy ? "Working…" : label}
      </button>
      {msg && <span className="text-sm">{msg}</span>}
    </span>
  );
}
