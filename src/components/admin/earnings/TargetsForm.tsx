"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// /admin/earnings, Setup: the checkpoints the overview measures against (/api/admin/earnings/targets).
export function TargetsForm({ initial, adminKey }: { initial: string; adminKey: string | null }) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setNote(null);
    try {
      const r = await fetch("/api/admin/earnings/targets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(adminKey ? { targets: text, key: adminKey } : { targets: text }),
      });
      const d = await r.json().catch(() => ({}));
      setNote(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: d.error ?? "Couldn't save." });
      if (r.ok) router.refresh();
    } catch {
      setNote({ ok: false, text: "Network error." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <textarea
        aria-label="Checkpoints"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        spellCheck={false}
        placeholder={"2030-01-31 1200\n2030-02-28 1500"}
        className="w-full rounded-lg border border-ink-700 bg-ink-900 px-2 py-1.5 font-mono text-base text-white sm:text-sm"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary min-h-10 px-4 text-sm disabled:opacity-60">
          {busy ? "Saving…" : "Save checkpoints"}
        </button>
        {note && (
          <p role={note.ok ? "status" : "alert"} className={`text-sm ${note.ok ? "text-up" : "text-rose-400"}`}>
            {note.text}
          </p>
        )}
      </div>
    </form>
  );
}
