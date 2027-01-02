"use client";

import { useState } from "react";

// /admin/giveaway: one person's follow and like on the Instagram post, looked at by eye (api/admin/giveaway "ig-steps").
const CHOICES = [
  { label: "Follows and liked", follows: true, liked: true },
  { label: "Not following", follows: false, liked: true },
  { label: "No like", follows: true, liked: false },
];

export function GiveawayIgAction({ giveaway, username }: { giveaway: string; username: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  async function go(c: (typeof CHOICES)[number]) {
    setMsg("Saving…");
    const r = await fetch("/api/admin/giveaway", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ giveaway, action: "ig-steps", checks: [{ username, follows: c.follows, liked: c.liked }] }),
    }).catch(() => null);
    setMsg(r?.ok ? `Saved: ${c.label.toLowerCase()}` : "Failed.");
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {CHOICES.map((c) => (
        <button key={c.label} type="button" onClick={() => go(c)} className="rounded-md border border-white/20 px-2 py-0.5 text-xs font-semibold hover:bg-white/10">
          {c.label}
        </button>
      ))}
      {msg && <span aria-live="polite">{msg}</span>}
    </span>
  );
}
