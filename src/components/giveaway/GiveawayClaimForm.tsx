"use client";

import { useEffect, useState, type FormEvent } from "react";

type Info = { ok: boolean; prize?: string; imageUrl?: string; title?: string; claimByText?: string; emailHint?: string | null; publicName?: string; status?: string };
const FIELDS: { name: string; label: string; required?: boolean; auto: string; max: number }[] = [
  { name: "fullName", label: "Full name", required: true, auto: "name", max: 120 },
  { name: "line1", label: "Street address", required: true, auto: "address-line1", max: 200 },
  { name: "line2", label: "Apartment, unit (optional)", auto: "address-line2", max: 200 },
  { name: "city", label: "City or suburb", required: true, auto: "address-level2", max: 120 },
  { name: "region", label: "State, province or region (optional)", auto: "address-level1", max: 120 },
  { name: "postcode", label: "Postcode", required: true, auto: "postal-code", max: 32 },
  { name: "country", label: "Country", required: true, auto: "country-name", max: 80 },
  { name: "phone", label: "Phone, for the courier (optional)", auto: "tel", max: 40 },
];

export function GiveawayClaimForm() {
  const [token, setToken] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    setToken(t);
    if (!t) return setInfo({ ok: false });
    fetch(`/api/giveaway/claim?t=${encodeURIComponent(t)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ ok: false }));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const data: Record<string, unknown> = Object.fromEntries(fd.entries());
    data.confirmEmail = fd.get("confirmEmail") === "on";
    data.showName = fd.get("showName") === "on";
    try {
      const r = await fetch("/api/giveaway/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...data }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (r.ok) setDone(true);
      else setError(j.error ?? "Couldn't save that. Please try again.");
    } catch {
      setError("Couldn't save that. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!info) return <div className="min-h-[200px]" aria-busy="true" />;
  if (!info.ok)
    return (
      <div className="rounded-2xl border border-white/10 p-5">
        <h1 className="text-2xl font-bold">This claim link isn&apos;t valid</h1>
        <p className="mt-2 opacity-80">It may have expired, or been copied without its end. Open the link from your winner email again, or reply to that email and we&apos;ll sort it out.</p>
      </div>
    );
  if (done)
    return (
      <div className="gw-trophy rounded-2xl border border-gold/40 p-6 text-center">
        <div className="text-5xl" aria-hidden="true">
          🎉
        </div>
        <h1 className="mt-2 text-2xl font-bold">Got it, thank you!</h1>
        <p className="mt-2 opacity-90">We&apos;ll post {info.prize} to you soon and email you when it&apos;s on its way. Your address stays private: only we see it, to post the prize.</p>
      </div>
    );
  return (
    <div className="gw-trophy rounded-2xl border border-gold/40 p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">You won</p>
      <div className="mt-2 flex items-center gap-4">
        {info.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.imageUrl} alt="" aria-hidden="true" width={72} height={100} className="rounded-md" />
        )}
        <h1 className="text-2xl font-bold">{info.prize}</h1>
      </div>
      {info.claimByText && (
        <p className="mt-3 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm">
          <b>Please claim by {info.claimByText} Sydney time.</b> If we haven&apos;t heard from you by then, the prize passes to a new winner, drawn the same public
          way. We&apos;ll email a reminder first.
        </p>
      )}
      <p className="mt-3 text-sm opacity-85">Three quick steps: confirm your email, choose how your name shows, and tell us where to post it. Postage is on us.</p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <fieldset className="space-y-2 rounded-xl border border-white/10 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide opacity-70">1 · Your email</legend>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="confirmEmail" required className="mt-1" />
            <span>We&apos;ll write to {info.emailHint ?? "your account email"} about this prize, and I confirm it&apos;s right.</span>
          </label>
          <label className="block text-sm">
            <span className="opacity-85">Prefer another email for this prize? (optional)</span>
            <input name="contactEmail" type="email" maxLength={200} autoComplete="email" className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" />
          </label>
        </fieldset>
        <fieldset className="space-y-2 rounded-xl border border-white/10 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide opacity-70">2 · Your name in the Winners spotlight</legend>
          <p className="text-sm opacity-80">
            Happy for us to say you won? We&apos;d show <b>{info.publicName ?? "your first name and initial"}</b> (or a nickname you pick) with the prize on our
            winners page and in our winners post on Instagram. Never your address or email. Leave it unticked and you&apos;re &quot;Anonymous winner&quot;.
          </p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="showName" className="mt-1" />
            <span>Yes, show my first name (or nickname) as a winner</span>
          </label>
          <label className="block text-sm">
            <span className="opacity-85">Nickname instead (optional, up to 40 characters)</span>
            <input name="spotlightName" maxLength={40} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" />
          </label>
          <p className="text-xs opacity-70">When it arrives, a photo on your socials tagging @tcgprices.app makes our day (never required).</p>
        </fieldset>
        <p className="pt-1 text-xs font-semibold uppercase tracking-wide opacity-70">3 · Where to post it</p>
        {FIELDS.map((f) => (
          <label key={f.name} className="block text-sm">
            <span className="opacity-85">{f.label}</span>
            <input
              name={f.name}
              required={f.required}
              autoComplete={f.auto}
              maxLength={f.max}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2"
            />
          </label>
        ))}
        <label className="block text-sm">
          <span className="opacity-85">Anything we should know (optional)</span>
          <textarea name="note" maxLength={500} rows={2} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" />
        </label>
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? "Sending…" : "Send my address"}
        </button>
        {error && (
          <p className="text-sm text-red-400" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
