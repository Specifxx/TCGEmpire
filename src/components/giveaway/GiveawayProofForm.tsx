"use client";

import { useEffect, useState, type FormEvent } from "react";

// The winner's optional proof (lib/giveaway-proof.ts). Every field is optional except the consent box, and nothing here changes the prize.
type State = {
  ok: boolean;
  prize?: string;
  title?: string;
  imageUrl?: string;
  proof?: { status: string; review: string | null; rating: number | null; showName: boolean; hasPhoto: boolean } | null;
};

const PHOTO_MAX = 90_000;

/** Shrinks the chosen photo in the browser until its data URL fits the cap (a JPEG, a few hundred KB at most, never the original). */
async function photoToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("That file isn't a photo we can read. Try a JPEG or PNG.");
  for (const max of [900, 700, 560]) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.8, 0.7, 0.6, 0.5]) {
      const url = canvas.toDataURL("image/jpeg", q);
      if (url.length <= PHOTO_MAX) return url;
    }
  }
  bitmap.close?.();
  throw new Error("That photo is too big even when smaller. Try a different one.");
}

export function GiveawayProofForm() {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [rating, setRating] = useState<number>(0);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    setToken(t);
    if (!t) return setState({ ok: false });
    fetch(`/api/giveaway/proof?t=${encodeURIComponent(t)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: State) => {
        setState(j);
        if (j.proof?.rating) setRating(j.proof.rating);
      })
      .catch(() => setState({ ok: false }));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData(e.currentTarget);
      const file = fd.get("photo");
      let photoImage: string | undefined;
      if (file instanceof File && file.size > 0) photoImage = await photoToDataUrl(file);
      const review = String(fd.get("review") ?? "").trim();
      const r = await fetch("/api/giveaway/proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          photoImage,
          review: review || undefined,
          rating: rating || undefined,
          showName: fd.get("showName") === "on",
          consent: fd.get("consent") === "on",
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (r.ok) setDone(true);
      else setError(j.error ?? "Couldn't save that. Please try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <div className="min-h-[200px]" aria-busy="true" />;
  if (!state.ok)
    return (
      <div className="rounded-2xl border border-white/10 p-5">
        <h1 className="text-2xl font-bold">This link isn&apos;t valid</h1>
        <p className="mt-2 opacity-80">It may have expired, or been copied without its end. Nothing is needed from you, and your prize isn&apos;t affected.</p>
      </div>
    );

  return (
    <div className="gw-trophy rounded-2xl border border-gold/40 p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Thank you for winning</p>
      <div className="mt-2 flex items-center gap-4">
        {state.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={state.imageUrl} alt="" aria-hidden="true" width={72} height={100} className="rounded-md" />
        )}
        <h1 className="text-2xl font-bold">{state.prize}</h1>
      </div>
      <p className="mt-3 text-sm opacity-85">
        Totally optional. Only if you&apos;re happy to: a photo of your prize, and a few honest words about the site. It changes nothing about your prize or any
        entry, and we post honest reviews, good or bad, as they are. We check each one by hand before it shows.
      </p>
      {done || state.proof ? (
        <p className="mt-4 rounded-lg border border-white/15 px-3 py-2 text-sm">
          {done ? "Thank you! We've got it." : "We've got yours."} We check it by hand before it shows on the giveaway page. You can send a new photo or words
          here any time.
        </p>
      ) : null}
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="opacity-85">A photo of your prize (optional)</span>
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm" />
          <span className="mt-1 block text-xs opacity-70">Please leave out your address, any label or post with your name, and any other personal detail.</span>
        </label>
        <label className="block text-sm">
          <span className="opacity-85">What you think of the site (optional, up to 600 characters)</span>
          <textarea name="review" maxLength={600} rows={4} className="mt-1 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" />
        </label>
        <fieldset className="text-sm">
          <legend className="opacity-85">Your rating (optional)</legend>
          <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Rating out of five">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} out of 5`}
                onClick={() => setRating(rating === n ? 0 : n)}
                className="text-2xl leading-none"
                style={{ opacity: n <= rating ? 1 : 0.35 }}
              >
                ★
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2 rounded-xl border border-white/10 p-3">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="consent" required className="mt-1" />
            <span>I&apos;m happy for you to show my photo and words on the giveaway page and the winners page.</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="showName" className="mt-1" />
            <span>Show my first name with it (only if you said yes to being a named winner at the claim).</span>
          </label>
        </fieldset>
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? "Sending…" : state.proof ? "Send an update" : "Send it"}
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
