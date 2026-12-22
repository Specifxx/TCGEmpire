"use client";

// Shared plumbing for the arcade games (/games/*): the deal-me-cards hook, a
// per-game best-score store, and the common header/footer chrome so every game
// feels like part of one arcade.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { PriceWatchButton } from "../PriceWatchButton";
import { NavIcon } from "../NavIcon";

export type GameCard = {
  id: string;
  slug: string | null;
  name: string;
  setCode: string;
  collectorNumber: string;
  img: string;
  priceCents: number;
};

// Only needs slug/id, so accept any card-like object (GameCard, PackCard, …).
export function cardUrl(c: { slug: string | null; id: string }): string {
  return `/card/${c.slug ?? c.id}`;
}

// Fetch a fresh random hand of priced cards. `reload()` deals again (new game).
export function useGameCards(n: number) {
  const [cards, setCards] = useState<GameCard[] | null>(null);
  const [currency, setCurrency] = useState("AUD");
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setCards(null);
    setError(null);
    fetch(`/api/games/cards?n=${n}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (!d.cards?.length) throw new Error();
        setCards(d.cards);
        setCurrency(d.currency ?? "AUD");
      })
      .catch(() => alive && setError("Couldn't deal the cards — check your connection and try again."));
    return () => {
      alive = false;
    };
  }, [n, nonce]);

  const reload = useCallback(() => setNonce((x) => x + 1), []);
  return { cards, currency, error, reload };
}

// localStorage best score (higher is better).
export function useBestScore(key: string) {
  const [best, setBest] = useState(0);
  useEffect(() => {
    try { setBest(parseInt(localStorage.getItem(key) || "0", 10) || 0); } catch { /* fresh */ }
  }, [key]);
  const record = useCallback(
    (score: number) => {
      setBest((b) => {
        const next = Math.max(b, score);
        try { localStorage.setItem(key, String(next)); } catch { /* full */ }
        return next;
      });
    },
    [key]
  );
  return { best, record };
}

/**
 * Ref for a game's result panel: on mount it scrolls the panel's top into view,
 * so "Play again" is on screen the moment a run ends. On a phone the board is
 * two tall cards, and the result used to appear above or below wherever the
 * player had scrolled to reach the guess buttons (2026-10-02, Reddit feedback).
 */
export function useResultInView<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const top = el.getBoundingClientRect().top;
    // Only when the top is off screen or low enough that the buttons may be below the fold.
    if (top < 0 || top > window.innerHeight * 0.35) el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }, []);
  return ref;
}

/** A game's end-of-run panel: a div that brings itself into view when it mounts. */
export function ResultPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useResultInView();
  return (
    <div ref={ref} data-game-result className={`scroll-mt-20 ${className ?? ""}`}>
      {children}
    </div>
  );
}

export function GameShell({
  emoji,
  title,
  tagline,
  bestLabel,
  /**
   * Render the shell's own <h1> + tagline. Default true, which is every game.
   *
   * The pack simulator sets it false because its PAGE owns that chrome: it is
   * the one game with real editorial around the toy (pack structure, pull rates,
   * FAQ), so the page needs an <h1> carrying the search query. Leaving this on
   * gave that page two <h1>s — a crawler reading "🎁 Pack Opening Simulator" as
   * a second top-level heading, competing with the one that actually says
   * "Riftbound".
   *
   * THE BREADCRUMB IS NOT PART OF THIS ANY MORE. GameShell used to render its
   * own "🎮 Games / <title>" nav here, but every game PAGE also renders
   * <Breadcrumbs> — so all eight showed two visible trails stacked on each
   * other, and only the page's one carried the BreadcrumbList JSON-LD that
   * scripts/adsense-guard.ts budgets for. The shell's copy was the redundant
   * one, so it's gone; tests/card-rain.test.ts pins that every game page still
   * renders the real one.
   */
  chrome = true,
  children,
}: {
  emoji: string;
  title: string;
  tagline: string;
  bestLabel?: string;
  chrome?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      {chrome ? (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold text-white">
                <span aria-hidden>{emoji}</span> {title}
              </h1>
              <p className="mt-1 text-sm text-slate-400">{tagline}</p>
            </div>
            {bestLabel && <div className="text-right text-xs text-slate-400">{bestLabel}</div>}
          </div>
        </>
      ) : (
        bestLabel && <div className="mb-3 text-right text-xs text-slate-400">{bestLabel}</div>
      )}
      {children}
      {/* No ad slot here any more (2026-10-02, community feedback): the games
          are ad-free for everyone, not only Plus members. */}
      {/* Was "Prices are live from the stores RiftCompare tracks": the figure is
          Card.lowestPriceCents* for the visitor's market (api/games/cards,
          api/games/pack), the cheapest IN-STOCK listing as of the latest
          import, and an eBay listing counts. */}
      <p className="mt-6 text-center text-xs text-slate-600">
        Every price in the arcade is the cheapest in-stock listing we track for that card in your market.{" "}
        <Link href="/games" className="text-brand-400 hover:underline">More games →</Link>
      </p>
    </div>
  );
}

export function GameLoading({ error, retry, skeleton }: { error: string | null; retry: () => void; skeleton?: React.ReactNode }) {
  // A game can pass a placeholder with its board's own geometry (2026-09-23).
  // The generic 280px box stood in for boards of 372-926px, so the deal shifted
  // everything under the game (CLS 0.38 on /games/pairs at 1440). The error
  // state keeps the box: it needs the room for its message and retry button.
  if (skeleton && !error) {
    return (
      <div aria-busy="true">
        <p className="sr-only" role="status">Dealing the cards…</p>
        {skeleton}
      </div>
    );
  }
  return (
    <div className="card-surface grid min-h-[280px] place-items-center p-8 text-center">
      {error ? (
        <div>
          <p className="text-sm text-rose-400">{error}</p>
          <button onClick={retry} className="btn-primary mt-3 text-sm">Try again</button>
        </div>
      ) : (
        <div className="animate-pulse text-sm text-slate-500">Dealing the cards…</div>
      )}
    </div>
  );
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
type LeaderRow = { rank: number; name: string; score: number; isYou: boolean };
type Board = { unit: string; rows: LeaderRow[]; you: { rank: number; score: number } | null; total: number; signedIn: boolean };

// Drop into a game's result screen: submits this run's score (once), tells the
// player where they landed, prompts a sign-up if they're logged out, and shows the
// live top 10. `seconds` is an optional tiebreak (Pairs).
export function GameResultExtras({
  game,
  score,
  seconds,
  href,
}: {
  game: string;
  score: number;
  seconds?: number;
  // Where "Sign in" and the leaderboard's implicit "keep playing" link back to.
  // Defaults to /games/<game> (every game under games/*), but Riftle lives at
  // /riftle, not /games/riftle.
  href?: string;
}) {
  const [board, setBoard] = useState<Board | null>(null);
  const [status, setStatus] = useState<"saving" | "saved" | "signin" | "error">("saving");
  const [myRank, setMyRank] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/games/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ game, score, ...(seconds != null ? { seconds } : {}) }),
        });
        if (!alive) return;
        if (res.status === 401) setStatus("signin");
        else if (res.ok) { const d = await res.json(); setMyRank(d.rank ?? null); setStatus("saved"); }
        else setStatus("error");
      } catch { if (alive) setStatus("error"); }
      // Always show the board, signed in or not.
      try {
        const b = await fetch(`/api/games/leaderboard?game=${encodeURIComponent(game)}`).then((r) => r.json());
        if (alive && b?.rows) setBoard(b);
      } catch { /* leave board null */ }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = href ?? `/games/${game}`;
  return (
    <div className="mt-5 text-left">
      {status === "signin" ? (
        <div className="rounded-xl border border-brand-500/40 bg-brand-500/10 p-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-white">
            <NavIcon name="trophy" className="h-4 w-4 text-gold" />
            Want on the leaderboard?
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Create a free account to save your scores and climb the global rankings — it takes a few seconds.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Link rel="nofollow" href={`/login?next=${encodeURIComponent(next)}&src=games`} className="btn-primary text-sm">Create free account</Link>
            <Link rel="nofollow" href={`/login?next=${encodeURIComponent(next)}&src=games`} className="btn-ghost text-sm">Sign in</Link>
          </div>
        </div>
      ) : status === "saved" && myRank != null ? (
        <p className="text-center text-sm font-semibold text-brand-300">
          ✓ Score saved — you&apos;re <span className="text-white">#{myRank}</span> on the leaderboard!
        </p>
      ) : null}

      {board && board.rows.length > 0 && (
        <div className="card-surface mt-4 overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink-700 px-4 py-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <NavIcon name="trophy" className="h-4 w-4 text-gold" />
              Leaderboard
            </h3>
            <span className="text-[11px] text-slate-500">{board.total} {board.total === 1 ? "player" : "players"}</span>
          </div>
          <ul className="divide-y divide-ink-800">
            {board.rows.map((r) => (
              <li key={r.rank} className={`flex items-center gap-3 px-4 py-2 text-sm ${r.isYou ? "bg-brand-500/10" : ""}`}>
                <span className={`w-6 text-center font-bold ${r.rank === 1 ? "text-gold" : r.rank <= 3 ? "text-slate-300" : "text-slate-500"}`}>
                  {r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank}
                </span>
                <span className={`flex-1 truncate ${r.isYou ? "font-bold text-white" : "text-slate-300"}`}>
                  {r.name}{r.isYou ? " (you)" : ""}
                </span>
                <span className="font-bold text-white">{r.score} <span className="text-[11px] font-normal text-slate-500">{board.unit}</span></span>
              </li>
            ))}
          </ul>
          {board.signedIn && board.you && !board.rows.some((r) => r.isYou) && (
            <div className="flex items-center gap-3 border-t border-ink-700 bg-brand-500/10 px-4 py-2 text-sm">
              <span className="w-6 text-center font-bold text-slate-400">#{board.you.rank}</span>
              <span className="flex-1 truncate font-bold text-white">You</span>
              <span className="font-bold text-white">{board.you.score} <span className="text-[11px] font-normal text-slate-500">{board.unit}</span></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Run recap: the bridge from playing to shopping ────────────────────────────
// The game-over screen is the moment of highest attention, and the player has
// just *seen* these cards — so show them again with live prices, a wishlist heart
// (which feeds the price-alert email loop via the global PriceAlertModal), and a
// one-tap jump into the price comparison. Sorted dearest-first: chase cards are
// what people actually want to track.
export function RunRecap({ cards, currency, title = "💸 The cards from this run" }: { cards: GameCard[]; currency: string; title?: string }) {
  const seen = new Set<string>();
  const rows = cards
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .sort((a, b) => b.priceCents - a.priceCents)
    .slice(0, 8);
  if (rows.length === 0) return null;

  return (
    <div className="card-surface mt-4 overflow-hidden text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700 px-4 py-2.5">
        <h3 className="text-sm font-bold text-white">{title}</h3>
        <span className="text-[11px] text-slate-500">live prices · ♡ = email me when it drops</span>
      </div>
      <ul className="divide-y divide-ink-800">
        {rows.map((c) => (
          <li key={c.id} className="flex items-center gap-2 px-3 py-2 hover:bg-ink-900/50 sm:gap-3 sm:px-4">
            <Link href={cardUrl(c)} className="flex min-w-0 flex-1 items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt={c.name} aria-hidden="true" width={28} height={39} loading="lazy" decoding="async" className="h-10 w-7 shrink-0 rounded-sm object-cover" />
              <span className="min-w-0">
                {/* Whole names: cut to one line, a phone showed about seven letters of each. */}
                <span className="block text-sm font-semibold leading-snug text-white">{c.name}</span>
                <span className="block text-[11px] text-slate-500">{c.setCode} · {c.collectorNumber}</span>
              </span>
            </Link>
            <span className="shrink-0 text-sm font-bold text-accent">{formatMoney(c.priceCents, currency)}</span>
            <PriceWatchButton cardId={c.id} />
            {/* On a phone the card and its name are the link; this button left the name no room. */}
            <Link href={cardUrl(c)} className="btn-ghost hidden shrink-0 px-2.5 py-1.5 text-xs sm:inline-flex">
              Compare →
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-ink-800 px-4 py-2.5 text-center text-xs text-slate-500">
        Prices are before postage. Each card opens its full store comparison.{" "}
        <Link href="/movers" className="font-semibold text-brand-400 hover:underline">See this week&apos;s biggest price moves →</Link>
      </div>
    </div>
  );
}

// Copy a Wordle-style share blurb.
export function useShare() {
  const [copied, setCopied] = useState(false);
  const share = useCallback((text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }, []);
  return { copied, share };
}
