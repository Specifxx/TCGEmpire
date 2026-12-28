"use client";

import { useState } from "react";

// USE OUR PRICES (owner, 2026-12-28; DECISIONS.md "A box for people who want our prices"). A site or app owner asks for our shop
// prices: a free sample in return for a visible credit link, or a price they name for more. The form posts to RiftCompare's shared
// enquiry service, which stores nothing and tells the owner's inbox; no price is agreed until the owner says yes. Self-contained; the
// same file in every repo that offers it (Rift, Dex, MTG, OP). Sits inside the page's `.adv` block.

type Plan = "free" | "offer";

export function UseOurPrices({ contactEmail, siteName, api = "https://riftcompare.com" }: { contactEmail: string; siteName: string; api?: string }) {
  const [plan, setPlan] = useState<Plan>("free");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError(null);
    setNote(null);
    const f = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    try {
      const res = await fetch(`${api}/api/sister-ads/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, kind: "data", plan }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "That didn't work. Please try again.");
      setNote("Thank you, we have your request. We reply by email within two working days.");
      form.reset();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : `We couldn't reach the service. Email ${contactEmail} instead.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="use-our-prices" aria-labelledby="use-our-prices-h" style={{ marginTop: "3rem", scrollMarginTop: "6rem" }}>
      <h2 id="use-our-prices-h">Use our prices on your site or app</h2>
      <p>
        {siteName} reads independent card shops every day. If you run a site, an app, a channel or a shop and want those prices, tell
        us what you need.
      </p>
      <ul>
        <li><strong>Free:</strong> a sample file, in return for a visible link back to {siteName} where the prices appear.</li>
        <li><strong>Name your price:</strong> for daily files, past prices or one country only, tell us what it is worth to you.</li>
        <li>You get the shop prices we collect ourselves, each in the shop&apos;s own currency. Never eBay, TCGplayer or Amazon prices, and never anything about our visitors.</li>
      </ul>
      <div className="adv-form">
        {note && <p className="adv-note" role="status">{note}</p>}
        <div className="adv-tabs" role="tablist" aria-label="How would you like to use our prices?">
          <button type="button" role="tab" aria-selected={plan === "free"} onClick={() => setPlan("free")}>Free sample</button>
          <button type="button" role="tab" aria-selected={plan === "offer"} onClick={() => setPlan("offer")}>Name your price</button>
        </div>
        <form onSubmit={submit}>
          <label>Your name or company<input name="company" required minLength={2} maxLength={80} autoComplete="organization" /></label>
          <label>Your email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
          <label>Your site or app (optional)<input name="website" maxLength={300} placeholder="yoursite.com" /></label>
          <label>
            Which prices, and what for?
            <textarea name="message" rows={4} required minLength={10} maxLength={1000} placeholder="Booster box prices in Australia, once a day, for my collection app" />
          </label>
          {plan === "offer" && (
            <div className="adv-row">
              <label>Your price in US$<input name="offerUsd" type="number" inputMode="decimal" min={1} max={100000} step="any" required placeholder="20" /></label>
              <label>
                How often
                <select name="offerPer" defaultValue="month">
                  <option value="month">Every month</option>
                  <option value="once">One payment</option>
                </select>
              </label>
            </div>
          )}
          <input name="fax" tabIndex={-1} autoComplete="off" aria-hidden="true" className="adv-hp" />
          {error && <p className="adv-error" role="alert">{error}</p>}
          <button type="submit" className="adv-btn" disabled={busy}>
            {busy ? "One moment…" : plan === "free" ? "Ask for a free sample" : "Send my price"}
          </button>
          <p className="adv-small">Nothing is agreed or charged until we reply and you say yes.</p>
        </form>
      </div>
    </section>
  );
}
