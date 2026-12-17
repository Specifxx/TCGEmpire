"use client";

import { useState } from "react";

// The partner programme's sign-up form (/partners). Posts to /api/partners/signup.
const inputCls = "input w-full text-base sm:text-sm";
const PLATFORMS = ["Website or blog", "YouTube", "Newsletter", "TikTok", "Instagram", "Discord", "Twitch", "Podcast", "Other"] as const;
const BTN = "min-h-11 rounded-xl bg-gradient-to-r from-brand-500 to-emerald-400 px-5 text-sm font-extrabold text-ink-950 shadow-md shadow-brand-500/20 disabled:opacity-60";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "error"; msg: string } | { kind: "done"; code: string; dashboardUrl: string };

export function PartnerSignup() {
  const [f, setF] = useState({ name: "", email: "", siteUrl: "", platform: "Website or blog", games: "", payoutMethod: "paypal", payoutEmail: "", code: "", agree: false, website: "" });
  const [state, setState] = useState<State>({ kind: "idle" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "loading" });
    const res = await fetch("/api/partners/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, payoutEmail: f.payoutEmail || f.email }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { ok?: boolean; error?: string; code?: string; dashboardUrl?: string } | null;
    if (res?.ok && data?.code && data.dashboardUrl) setState({ kind: "done", code: data.code, dashboardUrl: data.dashboardUrl });
    else setState({ kind: "error", msg: data?.error ?? "Something went wrong. Please try again." });
  }

  if (state.kind === "done")
    return (
      <div role="status" className="rounded-2xl border border-brand-500/40 bg-brand-500/10 p-6">
        <p className="text-lg font-extrabold text-brand-200">You&apos;re in. Your code is {state.code}.</p>
        <p className="mt-2 text-sm text-slate-300">
          Add <code className="rounded bg-ink-800 px-1">?via={state.code}</code> to any link to our sites. We&apos;ve emailed you your private dashboard link; here it is too, so
          bookmark it now.
        </p>
        <a href={state.dashboardUrl} className={`${BTN} mt-4 inline-flex items-center`}>
          Open my dashboard →
        </a>
      </div>
    );

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">Your name or site name</span>
        <input required value={f.name} onChange={set("name")} maxLength={80} autoComplete="name" className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">Email</span>
        <input required type="email" value={f.email} onChange={set("email")} maxLength={200} autoComplete="email" className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">Where you&apos;ll link from</span>
        <input required type="url" placeholder="https://yourblog.com" value={f.siteUrl} onChange={set("siteUrl")} maxLength={300} className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">Platform</span>
        <select value={f.platform} onChange={set("platform")} className={inputCls}>
          {PLATFORMS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">
          Games you cover <span className="font-normal text-slate-500">(optional)</span>
        </span>
        <input placeholder="Riftbound, Pokémon…" value={f.games} onChange={set("games")} maxLength={120} className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">
          Your code <span className="font-normal text-slate-500">(optional, e.g. your site name)</span>
        </span>
        <input pattern="[A-Za-z][A-Za-z0-9-]{2,19}" placeholder="nerdsnack" value={f.code} onChange={set("code")} maxLength={20} className={inputCls} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">Paid by</span>
        <select value={f.payoutMethod} onChange={set("payoutMethod")} className={inputCls}>
          <option value="paypal">PayPal</option>
          <option value="wise">Wise</option>
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-200">
          PayPal or Wise email <span className="font-normal text-slate-500">(if different)</span>
        </span>
        <input type="email" value={f.payoutEmail} onChange={set("payoutEmail")} maxLength={200} className={inputCls} />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} className="hidden" aria-hidden />
      <label className="flex items-start gap-2 text-sm text-slate-300 sm:col-span-2">
        <input type="checkbox" required checked={f.agree} onChange={set("agree")} className="mt-1" />
        <span>
          I agree to the{" "}
          <a href="/partners/terms" className="underline">
            partner terms
          </a>{" "}
          (disclose the link, no paid search on our names, no paying people to click).
        </span>
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={state.kind === "loading"} className={`${BTN} w-full sm:w-auto`}>
          {state.kind === "loading" ? "Joining…" : "Get my partner link →"}
        </button>
        {state.kind === "error" && (
          <p role="alert" className="mt-2 text-sm text-red-300">
            {state.msg}
          </p>
        )}
      </div>
    </form>
  );
}

export function PartnerLostLink() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  return sent ? (
    <p className="text-sm text-slate-300">If that address has a partner account, a new dashboard link is on its way.</p>
  ) : (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        await fetch("/api/partners/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
        setSent(true);
      }}
    >
      <input required type="email" placeholder="Your partner email" value={email} onChange={(e) => setEmail(e.target.value)} className="input min-w-0 flex-1 text-base sm:text-sm" />
      <button className="rounded-xl border border-ink-600 px-4 text-sm font-semibold text-slate-200">Email me my link</button>
    </form>
  );
}
