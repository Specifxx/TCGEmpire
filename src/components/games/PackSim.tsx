"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { RARITIES } from "@/lib/constants";
import { currencyOf } from "@/lib/country";
import { trackEvent } from "@/lib/analytics";
import { useCountry } from "@/components/CountryProvider";
import { GameShell, RunRecap, cardUrl, useShare, type GameCard } from "./shared";

// Pack Opening Simulator — rip a virtual Riftbound pack built from the real card
// pool (so, like a real pack, most of it is bulk and a good hit is the payoff).
// Cards reveal one at a time, commons first and the best card last (the order
// lib/pack-deal.ts deals them in), then the pack's total live value lands. It's a
// toy, not a contest — no leaderboard — but it funnels hard into the shop: every
// card is real, priced and wishlist-able.
//
// THE WHOLE PACK FITS ON ONE SCREEN (2026-12-22): on a phone the bulk is six
// across and the three hits get a row of their own, twice the size; from sm up it
// is two rows of seven. Opening a pack brings the picker to the top. At three
// across the best card used to turn over 500 px below the fold.
type PackCard = {
  id: string;
  slug: string | null;
  name: string;
  setCode: string;
  collectorNumber: string;
  img: string;
  rarity: string;
  priceCents: number | null;
};

export type PackSimSet = {
  code: string;
  name: string;
  /** /games/pack-sim#<slug> opens the picker on this set (the link on its set page). */
  slug: string;
  /** A set that is not out yet: when it is ("29 January"), and its pre-order prices. */
  outOn?: string | null;
  preordersHref?: string | null;
};

const rarityColor = (r: string) => RARITIES[r]?.color ?? "#9aa0aa";
/** One best per currency: a US$ record is not an A$ one. The bare key is the old single record, read until a new one is set. */
const BEST_KEY = "rc_game_pack_best";
const bestKeyFor = (currency: string) => `${BEST_KEY}_${currency}`;
/** The hits (two rare-or-better cards and the foil) come last in the deal, turn over slowly and are drawn larger on a phone. */
const HITS = 3;

export function PackSim({ sets }: { sets: PackSimSet[] }) {
  // The market's own currency, as the cards are priced: never a guess before the first pack (it used to say A$ to everyone).
  const { country } = useCountry();
  const home = currencyOf(country);
  const [setCode, setSetCode] = useState(sets[0]?.code ?? "");
  const [pack, setPack] = useState<PackCard[] | null>(null);
  const [opened, setOpened] = useState<{ code: string; name: string; runeSlotDealt: boolean } | null>(null);
  const [packCurrency, setPackCurrency] = useState<string | null>(null);
  const currency = packCurrency ?? home;
  const [revealed, setRevealed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [best, setBest] = useState(0);
  const { copied, share } = useShare();
  const controls = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    try { setBest(parseInt(localStorage.getItem(bestKeyFor(currency)) ?? localStorage.getItem(BEST_KEY) ?? "0", 10) || 0); } catch { /* fresh */ }
  }, [currency]);

  // Once per mount (i.e. once per page view of the simulator), never on a set
  // change: take the set a link asked for, and count the visit.
  useEffect(() => {
    const asked = sets.find((s) => `#${s.slug}` === window.location.hash);
    if (asked) setSetCode(asked.code);
    trackEvent("pack_sim_open", { set_id: asked?.code ?? setCode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bring the picker to the top, so the whole pack opens on screen, best card included. After the render that starts a pack,
  // never before it: Chrome drops a smooth scroll when that render takes the focus from the pressed button, so there the
  // pack opened half behind the bottom bar. For the same reason the button below is aria-disabled, not disabled.
  useEffect(() => {
    const box = controls.current;
    if (!loading || !box || box.getBoundingClientRect().bottom <= window.innerHeight * 0.35) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    box.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, [loading]);

  const openPack = useCallback(async () => {
    if (loading) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setLoading(true);
    setError(null);
    setPack(null);
    setRevealed(0);
    try {
      const d = await fetch(`/api/games/pack?set=${encodeURIComponent(setCode)}`).then((r) => r.json());
      if (!d.cards?.length) throw new Error();
      const cards = d.cards as PackCard[];
      setPack(cards);
      setOpened({ code: d.setCode ?? setCode, name: d.setName ?? "", runeSlotDealt: d.runeSlotDealt !== false });
      const paidIn: string = d.currency ?? home;
      setPackCurrency(paidIn);
      trackEvent("pack_sim_pack_opened", { set_id: d.setCode ?? setCode });

      // Sequential reveal: brisk through the bulk, slower on the hits, a beat
      // before the last and best card for suspense.
      let t = 0;
      cards.forEach((_, i) => {
        const last = i === cards.length - 1;
        t += last ? 650 : i < cards.length - HITS ? 120 : 280;
        timers.current.push(setTimeout(() => setRevealed(i + 1), t));
      });

      const total = cards.reduce((s, c) => s + (c.priceCents ?? 0), 0);
      timers.current.push(
        setTimeout(() => {
          setBest((b) => {
            const next = Math.max(b, total);
            try { localStorage.setItem(bestKeyFor(paidIn), String(next)); } catch { /* full */ }
            return next;
          });
        }, t + 50)
      );
    } catch {
      setError("Couldn't open a pack for this set yet — try another set.");
    } finally {
      setLoading(false);
    }
  }, [setCode, home, loading]);

  const priced = (pack ?? []).filter((c) => c.priceCents != null);
  const total = priced.reduce((s, c) => s + (c.priceCents ?? 0), 0);
  const allRevealed = pack != null && revealed >= pack.length;
  const openedSet = sets.find((s) => s.code === opened?.code);
  const outOn = openedSet?.outOn ?? null;
  // The dearest card. While a set is not out, few of its cards have a price, so an unpriced last card (the rarest of the
  // deal) beats a priced common.
  const rarest = pack?.[pack.length - 1] ?? null;
  const dearest = priced.length ? priced.reduce((a, b) => ((b.priceCents ?? 0) > (a.priceCents ?? 0) ? b : a)) : rarest;
  const bestPull = outOn && rarest?.priceCents == null ? rarest : dearest;
  const setName = opened?.name || "Riftbound";

  /** What a card without a listing says: bulk is bulk, but a Rare nobody lists is not. */
  const noPrice = (c: PackCard) => (!outOn && (c.rarity === "Common" || c.rarity === "Uncommon") ? "bulk" : "no price yet");

  // Map to the shared RunRecap shape (it wants a non-null price).
  const recapCards: GameCard[] = priced.map((c) => ({
    id: c.id, slug: c.slug, name: c.name, setCode: c.setCode, collectorNumber: c.collectorNumber, img: c.img, priceCents: c.priceCents ?? 0,
  }));

  const shareText = () =>
    total > 0
      ? `🎁 I opened a ${setName} pack on RiftCompare and pulled ${formatMoney(total, currency)} of cards${
          bestPull ? ` — best card: ${bestPull.name}${bestPull.priceCents != null ? ` (${formatMoney(bestPull.priceCents, currency)})` : ""}` : ""
        }!\nRip your own → riftcompare.com/games/pack-sim?v=${encodeURIComponent(formatMoney(total, currency))}`
      : `🎁 I opened a ${setName} pack on RiftCompare${bestPull ? ` and pulled ${bestPull.name}` : ""}!\nRip your own → riftcompare.com/games/pack-sim`;

  return (
    <GameShell
      emoji="🎁"
      title="Pack Opening Simulator"
      tagline="Rip virtual Riftbound packs built from real cards and live prices."
      // The page owns the <h1> and breadcrumb here — see GameShell's `chrome`.
      // No bestLabel: a line that appears above the picker after the first pack pushed the cards down as they turned over.
      chrome={false}
    >
      {/* Controls. scroll-mt clears the sticky header (two rows under lg) when a pack is opened. */}
      <div ref={controls} className="card-surface flex scroll-mt-[8.25rem] flex-wrap items-end gap-3 p-4 lg:scroll-mt-20">
        <label className="block min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-400">Set</span>
          <select value={setCode} onChange={(e) => setSetCode(e.target.value)} className="input" disabled={loading}>
            {sets.map((s) => (
              <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
            ))}
          </select>
        </label>
        <button onClick={openPack} aria-disabled={loading} className="btn-primary min-w-[150px] aria-disabled:opacity-50">
          {loading ? "Opening…" : pack ? "🎁 Open another" : "🎁 Open a pack"}
        </button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}

      {!pack && !loading && !error && (
        <div className="card-surface mt-4 grid place-items-center p-10 text-center text-sm text-slate-400">
          <p className="text-4xl" aria-hidden>🎴</p>
          <p className="mt-2">Pick a set and rip a pack. The cards and prices are real, so most packs are bulk. That is the point.</p>
        </div>
      )}

      {pack && (
        <div className="mt-4">
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-7 sm:gap-2 lg:-mx-36 lg:gap-2.5">
            {pack.map((c, i) => {
              const isRevealed = i < revealed;
              const color = rarityColor(c.rarity);
              const hit = i - (pack.length - HITS);
              return (
                <div
                  key={i}
                  className={`[perspective:800px] ${hit >= 0 ? "col-span-2 sm:col-span-1" : ""} ${hit === 0 ? "col-start-1 sm:col-start-auto" : ""}`}
                >
                  <div
                    className={`relative aspect-[5/7] w-full transition-transform duration-500 [transform-style:preserve-3d] ${isRevealed ? "[transform:rotateY(180deg)]" : ""}`}
                  >
                    {/* Back */}
                    <div className="absolute inset-0 grid place-items-center rounded-lg border border-ink-700 bg-gradient-to-br from-ink-800 to-ink-900 text-2xl [backface-visibility:hidden]" aria-hidden>
                      🃏
                    </div>
                    {/* Front */}
                    <Link
                      href={cardUrl(c)}
                      className="absolute inset-0 overflow-hidden rounded-lg border-2 [backface-visibility:hidden] [transform:rotateY(180deg)]"
                      style={{ borderColor: color }}
                      title={`${c.name} — ${c.rarity}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.img} alt={c.name} className="h-full w-full object-cover" loading="lazy" decoding="async" />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950 to-transparent px-0.5 pb-1 pt-4 text-center">
                        {/* No name where it would be cut to a few letters: it is on the card itself and in the list below. */}
                        <span className={`truncate px-1 text-[11px] font-bold text-white lg:block ${hit >= 0 ? "block sm:hidden" : "hidden"}`}>{c.name}</span>
                        <span className={`block font-bold leading-tight lg:text-[11px] ${hit >= 0 ? "text-xs" : "text-[10px]"}`} style={{ color }}>
                          {c.priceCents != null ? formatMoney(c.priceCents, currency) : noPrice(c)}
                        </span>
                      </span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tally */}
          {allRevealed && (
            <div className="animate-fade-up mt-4">
              <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  {/* A set that is not out: no total until a store prices one of these cards, never a zero. */}
                  {total > 0 ? (
                    <>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">This pack&apos;s live value</div>
                      <div className="font-display text-3xl font-extrabold text-white">{formatMoney(total, currency)}</div>
                    </>
                  ) : (
                    <div className="font-display text-xl font-extrabold text-white">
                      {outOn ? `${setName} is out ${outOn}` : "No store lists these cards today"}
                    </div>
                  )}
                  {bestPull && (
                    <div className="mt-0.5 text-xs text-slate-400">
                      Best pull: <Link href={cardUrl(bestPull)} className="font-semibold text-brand-400 hover:underline">{bestPull.name}</Link>
                      {bestPull.priceCents != null ? ` (${formatMoney(bestPull.priceCents, currency)})` : ""}
                    </div>
                  )}
                  {total > 0 && best > 0 && (
                    <div className="mt-0.5 text-xs text-slate-400">
                      {best > total ? `Your best pack so far: ${formatMoney(best, currency)}` : "Your best pack so far."}
                    </div>
                  )}
                  {outOn && total > 0 && (
                    <div className="mt-0.5 text-xs text-slate-400">
                      {priced.length} of {pack.length} cards priced so far. {setName} is out {outOn}.
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={openPack} className="btn-primary text-sm">🎁 Open another</button>
                  <button onClick={() => share(shareText())} className="btn-ghost text-sm">{copied ? "✓ Copied!" : "Share pull"}</button>
                </div>
              </div>
              <p className="mt-2 text-center text-xs text-slate-500">
                Dealt to Riot&apos;s published pack structure and rates; the tables below cite the source.
                {opened && !opened.runeSlotDealt && ` This pack is a card short: ${setName}'s basic runes aren't in our list yet.`}{" "}
                <Link href="/tools/box-ev" className="text-brand-400 hover:underline">Is a whole box worth opening? →</Link>
              </p>
              {opened && (
                <Link
                  href={outOn && openedSet?.preordersHref ? openedSet.preordersHref : `/sealed?set=${encodeURIComponent(opened.code)}`}
                  prefetch={false}
                  onClick={() => trackEvent("pack_sim_sealed_compare", { set_id: opened.code })}
                  className="btn-ghost mt-4 flex min-h-11 w-full justify-center text-center text-sm"
                >
                  {outOn ? `Compare ${setName} pre-order prices →` : `Compare ${setName} sealed prices →`}
                </Link>
              )}
              <RunRecap cards={recapCards} currency={currency} title="🛒 The cards you pulled" />
            </div>
          )}
        </div>
      )}
    </GameShell>
  );
}
