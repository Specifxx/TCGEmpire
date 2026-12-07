"use client";

import { useEffect, useState } from "react";
import { AD_REGIONS } from "@/lib/sister-ads/core";
import { TIERS, TIER_INFO, usd, type Scope, type Tier } from "@/lib/sister-ads/packages";

// THE /advertise PAGE'S TWO FORMS (owner, 2026-12-07). "Book" sends the ad and opens Stripe
// Checkout (the card is held, charged only when we approve); "Ask" sends a question. Both post
// to the shared service on RiftCompare; nothing is kept in the browser. The same file in every
// card site's repo.

type Mode = "book" | "ask";

export function AdvertiseForms({ api, scopes, priced, contactEmail }: { api: string; scopes: Scope[]; priced: boolean; contactEmail: string }) {
  const [mode, setMode] = useState<Mode>(priced ? "book" : "ask");
  const [tier, setTier] = useState<Tier>("silver");
  const [scopeKey, setScopeKey] = useState(scopes[0]?.key ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Back from Stripe: say what happened. Read in the browser so the page itself stays static.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("ordered")) setNote("Thank you. Your card is held, not charged. We review every ad, usually within two days, and email you the dates.");
    else if (q.get("cancelled")) setNote("Checkout was cancelled and nothing was charged. You can start again below.");
  }, []);

  const chosen = scopes.find((s) => s.key === scopeKey);
  const price = chosen ? chosen.price[tier] : null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    const body = mode === "book" ? { ...f, tier, scope: scopeKey, terms: f.terms === "on" } : { ...f, tier, scope: scopeKey };
    try {
      const res = await fetch(`${api}/api/sister-ads${mode === "ask" ? "/enquiry" : ""}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "That didn't work. Please try again.");
      if (mode === "book" && data?.url) {
        window.location.assign(data.url);
        return;
      }
      setNote("Thanks, we have your message and reply within two working days.");
      e.currentTarget?.reset?.();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : `We couldn't reach the booking service. Email ${contactEmail} instead.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adv-form">
      {note && <p className="adv-note" role="status">{note}</p>}
      {priced && (
        <div className="adv-tabs" role="tablist" aria-label="What would you like to do?">
          <button type="button" role="tab" aria-selected={mode === "book"} onClick={() => setMode("book")}>Book a package</button>
          <button type="button" role="tab" aria-selected={mode === "ask"} onClick={() => setMode("ask")}>Ask a question</button>
        </div>
      )}
      <form onSubmit={submit}>
        <div className="adv-row">
          <label>
            Package
            <select value={tier} onChange={(e) => setTier(e.target.value as Tier)}>
              {TIERS.map((t) => <option key={t} value={t}>{TIER_INFO[t].name}</option>)}
            </select>
          </label>
          <label>
            Where
            <select value={scopeKey} onChange={(e) => setScopeKey(e.target.value as typeof scopeKey)}>
              {scopes.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>
          </label>
        </div>
        {priced && price != null && <p className="adv-price"><strong>{usd(price)}</strong> for four weeks. No automatic renewal.</p>}

        {mode === "book" ? (
          <>
            <label>Ad title (up to 80 characters)<input name="title" required minLength={6} maxLength={80} placeholder="Free shipping on booster boxes this month" /></label>
            <label>Link people land on<input name="destUrl" type="url" required placeholder="https://yourshop.com/sale" /></label>
            <label>Picture link (a square image works best)<input name="imageUrl" type="url" required placeholder="https://yourshop.com/banner.jpg" /></label>
            <label>One line of text (optional)<input name="blurb" maxLength={140} /></label>
            <div className="adv-row">
              <label>Price to show (optional)<input name="priceText" maxLength={30} placeholder="from US$45" /></label>
              <label>
                Show it in
                <select name="region" defaultValue="ALL">
                  {AD_REGIONS.map((r) => <option key={r} value={r}>{r === "ALL" ? "Every region" : r}</option>)}
                </select>
              </label>
            </div>
            <label>Your email<input name="email" type="email" required autoComplete="email" /></label>
            <label className="adv-check"><input name="terms" type="checkbox" required /> <span>This is a genuine, legal offer I am entitled to make, and I accept that every ad is reviewed and labelled as an ad.</span></label>
          </>
        ) : (
          <>
            <label>Company or shop name<input name="company" required minLength={2} maxLength={80} autoComplete="organization" /></label>
            <label>Your email<input name="email" type="email" required autoComplete="email" /></label>
            <label>Website (optional)<input name="website" maxLength={300} placeholder="yourshop.com" /></label>
            <label>What would you like to know?<textarea name="message" rows={4} maxLength={1000} /></label>
            <input name="fax" tabIndex={-1} autoComplete="off" aria-hidden="true" className="adv-hp" />
          </>
        )}
        {error && <p className="adv-error" role="alert">{error}</p>}
        <button type="submit" className="adv-btn" disabled={busy}>
          {busy ? "One moment…" : mode === "book" ? "Continue to Stripe checkout" : "Send"}
        </button>
        {mode === "book" && <p className="adv-small">Your card is only held at checkout. It is charged when we approve the ad, and released if we can&apos;t run it.</p>}
      </form>
    </div>
  );
}
