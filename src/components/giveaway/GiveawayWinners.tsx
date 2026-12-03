"use client";

import { useEffect, useState } from "react";

// The Winners spotlight (owner, 2026-12-03: "a really nice area to announce the winners ... put them in the spotlight"). One big card
// per closed round with a winner, newest first, then the rounds still waiting for their draw. Reads the CDN-held /api/giveaway/winners
// (RiftCompare holds every entry, so the sister sites read it too: a copy of this file lives in each repo). Public name, country,
// winning ticket and drand round only; the winner chose the name.
type WinnerCard = {
  giveaway: string;
  site: string;
  title: string;
  prizeShort: string;
  imageUrl: string;
  name: string;
  country: string | null;
  ticket: number;
  totalTickets: number;
  entrants: number;
  drandRound: number;
  randomness: string;
  attempt: number;
  status: string;
  drawnAt: string;
  claimBy: string | null;
};
type Pending = { giveaway: string; title: string; prizeShort: string; imageUrl: string; closesAt: string; drawOn: string };
type Data = { winners: WinnerCard[]; pending: Pending[] };

const fmt = (n: number) => n.toLocaleString("en-AU");
const day = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

function statusLine(w: WinnerCard): string {
  if (w.status === "shipped") return "✓ Posted to the winner";
  if (w.status === "claimed") return "✓ Claimed, on its way soon";
  return w.claimBy ? `Emailed to the winner, who has until ${day(w.claimBy)} to claim` : "Emailed to the winner";
}

export function GiveawayWinners({ url, className = "" }: { url: string; className?: string }) {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    fetch(url)
      .then((r) => r.json())
      .then(setD)
      .catch(() => setD({ winners: [], pending: [] }));
  }, [url]);
  if (!d) return <div className={`min-h-[120px] ${className}`} aria-busy="true" />;
  if (d.winners.length === 0 && d.pending.length === 0) {
    return (
      <p className={`rounded-2xl border border-white/10 p-4 text-sm opacity-80 ${className}`}>
        The first winner will be announced here the day after the current giveaway closes.
      </p>
    );
  }
  return (
    <div className={`space-y-4 ${className}`}>
      {d.pending.map((p) => (
        <article key={p.giveaway} className="gw-trophy flex items-center gap-4 rounded-2xl border border-gold/40 p-4 sm:p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.imageUrl} alt="" aria-hidden="true" width={64} height={89} loading="lazy" className="h-[89px] w-16 flex-none rounded-md" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Drawing {p.drawOn}</p>
            <p className="mt-1 text-lg font-bold leading-snug">Entries closed for {p.prizeShort}</p>
            <p className="text-sm opacity-80">The winner is announced here within hours of the draw, drawn from a public random number anyone can check.</p>
          </div>
        </article>
      ))}
      {d.winners.map((w) => (
        <article key={w.giveaway} className="gw-trophy relative overflow-hidden rounded-2xl border border-gold/40 p-5 sm:p-7" aria-label={`Winner: ${w.title}`}>
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.imageUrl} alt="" aria-hidden="true" width={120} height={168} loading="lazy" className="h-[168px] w-[120px] flex-none rounded-lg shadow-2xl" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">🏆 Winner{w.attempt > 0 ? " (redraw)" : ""} · {day(w.drawnAt)}</p>
              <p className="mt-1 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{w.name}</p>
              {w.country && <p className="text-sm opacity-80">{w.country}</p>}
              <p className="mt-2 text-base">
                won <b>{w.prizeShort}</b>
              </p>
              <p className="mt-2 text-sm opacity-90">
                Winning ticket <b className="text-gold">#{fmt(w.ticket)}</b> of {fmt(w.totalTickets)} · {fmt(w.entrants)} entrants
              </p>
              <p className="mt-1 text-sm opacity-80">{statusLine(w)}</p>
            </div>
          </div>
          <details className="mx-auto mt-4 max-w-xl text-left text-xs opacity-80">
            <summary className="cursor-pointer text-center underline">Check the draw yourself</summary>
            <p className="mt-2 leading-relaxed">
              Every point was one numbered ticket, in the order people entered. The random number is drand round{" "}
              <a className="underline" href={`https://api.drand.sh/public/${w.drandRound}`} rel="nofollow noopener" target="_blank">
                {w.drandRound}
              </a>{" "}
              (the League of Entropy&apos;s public beacon, published after entries closed, so nobody could know it in advance). Its randomness{" "}
              <code className="break-all">{w.randomness}</code>
              {w.attempt === 0 ? (
                <>, read as a number, modulo {fmt(w.totalTickets)}, plus 1, is {fmt(w.ticket)}.</>
              ) : (
                <>: for redraw {w.attempt}, SHA-256 of &quot;randomness:{w.attempt}&quot;, read as a number, modulo the {fmt(w.totalTickets)} tickets left, plus 1.</>
              )}
            </p>
          </details>
        </article>
      ))}
    </div>
  );
}
