"use client";

import { useState } from "react";

// STORE SPOTLIGHT SIGN-UP (owner, 2026-12-09; DECISIONS.md "Store spotlight"). The /advertise page's offer to stores: a labelled
// box with the store's name and one line under the price table, on every product page in its market where it has the item in
// stock, across all eight card price sites (owner, 2026-12-11: free listing + paid Spotlight). New stores get four weeks free; then US$49 per four weeks, paid by card
// through a Stripe link we email; nothing renews by itself. Both forms post to RiftCompare's shared service, which acknowledges
// by email and tells the owner. Self-contained; the same file in every repo that offers it (Dex, MTG, OP, Rift, TCG Prices,
// Lorcana, Gundam, Cyberpunk). Sits inside the page's `.adv` block.

type Kind = "apply" | "feedback";
const REGIONS: { key: string; name: string }[] = [
  { key: "US", name: "United States" },
  { key: "UK", name: "United Kingdom" },
  { key: "CA", name: "Canada" },
  { key: "AU", name: "Australia" },
  { key: "NZ", name: "New Zealand" },
  { key: "EU", name: "Europe" },
  { key: "SG", name: "Singapore" },
];

export const SPOTLIGHT_PRICE_USD = 49;

export function SpotlightSignup({ contactEmail, api = "https://riftcompare.com" }: { contactEmail: string; api?: string }) {
  const [kind, setKind] = useState<Kind>("apply");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError(null);
    const f = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    try {
      const res = await fetch(`${api}/api/sister-ads/spotlight/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, kind }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(data?.error || "That didn't work. Please try again.");
      setNote(
        kind === "apply"
          ? "Thank you. We have your application and have emailed you a copy. We check your store and reply within two working days with your start date."
          : "Thank you for the feedback. We have emailed you to say it arrived, and we read every message.",
      );
      form.reset();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : `We couldn't reach the service. Email ${contactEmail} instead.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="store-spotlight" aria-labelledby="store-spotlight-h" style={{ marginTop: "3rem" }}>
      <h2 id="store-spotlight-h">For card shops: the Store spotlight</h2>
      <p>
        Your shop&apos;s name and one line of your own, in a box labelled Ad right under the price table, on every product page
        where you have the item in stock, for visitors in your market. It links straight to your listing. It runs on all eight of
        our card price sites together: DexCompare, MTG Compare, RiftCompare, OP Compare, TCG Prices, Lorcana Compare, Gundam
        Compare and Cyberpunk Compare.
      </p>
      <ul>
        <li><strong>US${SPOTLIGHT_PRICE_USD} per four weeks</strong> for all eight sites. New stores get their first four weeks free.</li>
        <li>Before each paid period we email you how many times your box was shown and clicked, with a card link through Stripe. Your card is held, and charged only when the weeks are booked.</li>
        <li>Nothing renews by itself. Stop any time by not paying the next link.</li>
        <li>The box never changes the order of stores. Every table stays sorted by price for everyone.</li>
        <li>Your listing itself stays free, and paying never skips our store checks: only stores we already list can run a spotlight.</li>
      </ul>
      <div className="adv-form">
        {note && <p className="adv-note" role="status">{note}</p>}
        <div className="adv-tabs" role="tablist" aria-label="What would you like to do?">
          <button type="button" role="tab" aria-selected={kind === "apply"} onClick={() => setKind("apply")}>Apply for the spotlight</button>
          <button type="button" role="tab" aria-selected={kind === "feedback"} onClick={() => setKind("feedback")}>Send us feedback</button>
        </div>
        <form onSubmit={submit}>
          <label>Store name<input name="storeName" required minLength={2} maxLength={60} autoComplete="organization" /></label>
          <label>
            Store web address{kind === "feedback" ? " (optional)" : ""}
            <input name="storeHost" required={kind === "apply"} maxLength={200} placeholder="yourstore.co.uk" />
          </label>
          {kind === "apply" && (
            <>
              <label>
                Market you sell to
                <select name="region" required defaultValue="">
                  <option value="" disabled>Choose one</option>
                  {REGIONS.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                </select>
              </label>
              <label>Your one line (optional, up to 120 characters)<input name="line" maxLength={120} placeholder="Sealed product shipped same day from Manchester" /></label>
            </>
          )}
          <label>Your email<input name="email" type="email" required autoComplete="email" /></label>
          <label>
            {kind === "apply" ? "Anything we should know? (optional)" : "Your feedback"}
            <textarea name="message" rows={4} maxLength={1500} required={kind === "feedback"} />
          </label>
          <input name="fax" tabIndex={-1} autoComplete="off" aria-hidden="true" className="adv-hp" />
          {error && <p className="adv-error" role="alert">{error}</p>}
          <button type="submit" className="adv-btn" disabled={busy}>
            {busy ? "One moment…" : kind === "apply" ? "Apply" : "Send feedback"}
          </button>
          {kind === "apply" && <p className="adv-small">No card is needed to apply. We only list stores that sell genuine product.</p>}
        </form>
      </div>
    </section>
  );
}
