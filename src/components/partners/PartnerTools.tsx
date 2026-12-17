"use client";

import { useState } from "react";

// Client pieces of the partner dashboard: the link maker, the payout button and the details form.
const BTN = "min-h-10 rounded-xl bg-gradient-to-r from-brand-500 to-emerald-400 px-4 text-sm font-extrabold text-ink-950 disabled:opacity-60";
const HOSTS = /^(www\.)?(riftcompare\.com|dexcompare\.io|dexcompare\.app|mtgcompare\.app|opcompare\.app|tcgprices\.app)$/i;

export function makePartnerLink(raw: string, code: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    if (!HOSTS.test(u.host)) return null;
    u.protocol = "https:";
    u.searchParams.set("via", code);
    return u.toString();
  } catch {
    return null;
  }
}

export function LinkMaker({ code }: { code: string }) {
  const [url, setUrl] = useState("https://riftcompare.com/sealed");
  const [copied, setCopied] = useState(false);
  const link = makePartnerLink(url, code);
  return (
    <div>
      <label className="block text-sm font-semibold text-slate-200" htmlFor="pl-url">
        Paste any page from our sites
      </label>
      <input id="pl-url" value={url} onChange={(e) => { setUrl(e.target.value); setCopied(false); }} className="input mt-1 w-full text-base sm:text-sm" />
      {link ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-ink-800 px-2 py-1 text-xs text-brand-200">{link}</code>
          <button
            type="button"
            className="rounded-lg border border-ink-600 px-3 py-1 text-xs font-semibold text-slate-200"
            onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-amber-300">That isn&apos;t one of our sites: RiftCompare, DexCompare, MTG Compare, OP Compare or TCG Prices.</p>
      )}
    </div>
  );
}

export function PayoutButton({ token, can, label }: { token: string; can: boolean; label: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | string>("idle");
  if (state === "done") return <p className="text-sm text-brand-200">Requested. We&apos;ll pay it within about 7 days and email you.</p>;
  return (
    <div>
      <button
        type="button"
        disabled={!can || state === "busy"}
        className={BTN}
        onClick={async () => {
          setState("busy");
          const r = await fetch("/api/partners/payout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => null);
          const d = (await r?.json().catch(() => null)) as { error?: string } | null;
          setState(r?.ok ? "done" : d?.error ?? "Something went wrong.");
        }}
      >
        {label}
      </button>
      {state !== "idle" && state !== "busy" && <p className="mt-1 text-xs text-red-300">{state}</p>}
    </div>
  );
}

export function DetailsForm({ token, payoutMethod, payoutEmail, siteUrl }: { token: string; payoutMethod: string; payoutEmail: string; siteUrl: string }) {
  const [f, setF] = useState({ payoutMethod, payoutEmail, siteUrl });
  const [msg, setMsg] = useState("");
  return (
    <form
      className="grid gap-2 sm:grid-cols-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await fetch("/api/partners/details", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, ...f }) }).catch(() => null);
        setMsg(r?.ok ? "Saved." : "Please check the details.");
      }}
    >
      <select value={f.payoutMethod} onChange={(e) => setF({ ...f, payoutMethod: e.target.value })} className="input text-base sm:text-sm">
        <option value="paypal">PayPal</option>
        <option value="wise">Wise</option>
      </select>
      <input type="email" required value={f.payoutEmail} onChange={(e) => setF({ ...f, payoutEmail: e.target.value })} className="input text-base sm:text-sm" />
      <input type="url" required value={f.siteUrl} onChange={(e) => setF({ ...f, siteUrl: e.target.value })} className="input text-base sm:text-sm" />
      <div className="sm:col-span-3">
        <button className="rounded-xl border border-ink-600 px-4 py-2 text-sm font-semibold text-slate-200">Save details</button>
        {msg && <span className="ml-3 text-xs text-slate-400">{msg}</span>}
      </div>
    </form>
  );
}
