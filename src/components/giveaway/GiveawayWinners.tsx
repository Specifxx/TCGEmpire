"use client";

import { useEffect, useState } from "react";

// The Winners spotlight (owner, 2026-12-03: "a really nice area to announce the winners ... put them in the spotlight"). One big card
// per closed round with a winner, newest first, then the rounds still waiting for their draw. Reads the CDN-held /api/giveaway/winners
// (RiftCompare holds every entry, so the sister sites read it too: a copy of this file lives in each repo). Public name, country,
// winning ticket and drand round only; the winner chose the name.
type WinnerCard = {
  giveaway: string;
  site: string;
  siteName?: string;
  giveawayUrl?: string;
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
type Pending = { giveaway: string; title: string; prizeShort: string; imageUrl: string; closesAt: string; drawOn: string; siteName?: string; giveawayUrl?: string };
type Open = { giveaway: string; siteName: string; game: string; giveawayUrl: string; title: string; prizeShort: string; imageUrl: string; closesAt: string };
/** An approved winner proof (lib/giveaway-proof.ts, 2026-12-16): checked by hand; the name only when the winner chose it. */
type Proof = { giveaway: string; site: string; siteName: string; giveawayUrl?: string; prizeShort: string; photo: string | null; review: string | null; rating: number | null; name: string | null };
type Data = { winners: WinnerCard[]; pending: Pending[]; open?: Open[]; proofs?: Proof[] };
/** The draw's placeholder name until the winner claims and says they may be shown (RiftCompare lib/giveaway-server.ts UNNAMED_WINNER). */
const UNNAMED = "Winner drawn";

const fmt = (n: number) => n.toLocaleString("en-AU");
const day = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

function statusLine(w: WinnerCard): string {
  if (w.status === "shipped") return "✓ Posted to the winner";
  if (w.status === "claimed") return "🎁 Prize on its way";
  return w.claimBy ? `Emailed to the winner, who has until ${day(w.claimBy)} to claim` : "Emailed to the winner";
}

/**
 * `network`: the winners hub (owner, 2026-12-15: "a centralized way ... all our giveaway winners, and it has links to all the other
 * websites"): every site's winners with the site's name, and the giveaways open now on every site, each linking to its own page.
 * Links to our other sites are rel="nofollow" (one page, never a block on every page).
 */
export function GiveawayWinners({ url, className = "", network = false, here = "" }: { url: string; className?: string; network?: boolean; here?: string }) {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    fetch(url)
      .then((r) => r.json())
      .then(setD)
      .catch(() => setD({ winners: [], pending: [] }));
  }, [url]);
  if (!d) return <div className={`min-h-[120px] ${className}`} aria-busy="true" />;
  const away = (href?: string) => (href && here && !href.startsWith(here) ? "nofollow noopener" : undefined);
  const siteLink = (name?: string, href?: string) =>
    network && name && href ? (
      <a href={href} rel={away(href)} className="font-semibold underline">
        {name}
      </a>
    ) : null;
  const openNow = network ? (d.open ?? []) : [];
  if (d.winners.length === 0 && d.pending.length === 0 && openNow.length === 0) {
    return (
      <p className={`rounded-2xl border border-white/10 p-4 text-sm opacity-80 ${className}`}>
        The first winner will be announced here the day after the current giveaway closes.
      </p>
    );
  }
  return (
    <div className={`space-y-4 ${className}`}>
      {openNow.length > 0 && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide opacity-70">Open now</p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {openNow.map((o) => (
              <li key={o.giveaway}>
                <a href={o.giveawayUrl} rel={away(o.giveawayUrl)} className="flex items-center gap-3 rounded-2xl border border-gold/30 p-3 hover:bg-white/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.imageUrl} alt="" aria-hidden="true" width={48} height={67} loading="lazy" className="h-[67px] w-12 flex-none rounded" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-gold">
                      {o.siteName} · {o.game}
                    </span>
                    <span className="block font-semibold leading-snug">{o.title}</span>
                    <span className="block text-xs opacity-75">Free · closes {day(o.closesAt)} · Enter →</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {(d.winners.length > 0 || d.pending.length > 0) && <p className="mt-6 text-sm font-semibold uppercase tracking-wide opacity-70">Winners</p>}
        </div>
      )}
      {d.pending.map((p) => (
        <article key={p.giveaway} className="gw-trophy flex items-center gap-4 rounded-2xl border border-gold/40 p-4 sm:p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.imageUrl} alt={p.title} width={64} height={89} loading="lazy" className="h-[89px] w-16 flex-none rounded-md" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Drawing {p.drawOn}</p>
            <p className="mt-1 text-lg font-bold leading-snug">Entries closed for {p.prizeShort}</p>
            <p className="text-sm opacity-80">The winner is announced here within hours of the draw, drawn from a public random number anyone can check.</p>
            {network && p.siteName && <p className="mt-1 text-sm">{siteLink(p.siteName, p.giveawayUrl)}</p>}
          </div>
        </article>
      ))}
      {d.winners.map((w) => (
        <article key={w.giveaway} className="gw-trophy relative overflow-hidden rounded-2xl border border-gold/40 p-5 sm:p-7" aria-label={`Winner: ${w.title}`}>
          <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.imageUrl} alt={w.title} width={120} height={168} loading="lazy" className="h-[168px] w-[120px] flex-none rounded-lg shadow-2xl" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
                🏆 Winner{w.attempt > 0 ? " (redraw)" : ""} · {day(w.drawnAt)}
                {network && w.siteName ? <> · {w.siteName}</> : null}
              </p>
              {w.name === UNNAMED ? (
                <p className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl">Winner drawn</p>
              ) : (
                <p className="mt-1 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{w.name}</p>
              )}
              {w.country && <p className="text-sm opacity-80">{w.country}</p>}
              <p className="mt-2 text-base">
                won <b>{w.prizeShort}</b>
              </p>
              <p className="mt-2 text-sm opacity-90">
                Winning ticket <b className="text-gold">#{fmt(w.ticket)}</b> of {fmt(w.totalTickets)} · {fmt(w.entrants)} entrants
              </p>
              <p className="mt-1 text-sm opacity-80">{statusLine(w)}</p>
              {w.name === UNNAMED && <p className="mt-1 text-xs opacity-70">Their name shows here only if they say yes when they claim.</p>}
              {network && w.siteName && <p className="mt-2 text-sm">{siteLink(`${w.siteName}'s giveaways →`, w.giveawayUrl)}</p>}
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
      {(d.proofs ?? []).length > 0 && (
        <section aria-labelledby="proofs-h" className="pt-2">
          <p id="proofs-h" className="text-sm font-semibold uppercase tracking-wide opacity-70">
            What winners say
          </p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {(d.proofs ?? []).map((p) => (
              <li key={p.giveaway} className="rounded-2xl border border-white/10 p-3">
                {p.photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photo} alt={`A winner's photo of ${p.prizeShort}`} loading="lazy" className="max-h-56 w-full rounded-lg object-contain" />
                )}
                {p.rating ? (
                  <p className="mt-2 text-lg leading-none" aria-label={`${p.rating} out of 5`}>
                    <span aria-hidden="true">{"★".repeat(p.rating)}</span>
                    <span aria-hidden="true" className="opacity-30">{"★".repeat(5 - p.rating)}</span>
                  </p>
                ) : null}
                {p.review && <blockquote className="mt-2 text-sm">&ldquo;{p.review}&rdquo;</blockquote>}
                <p className="mt-2 text-xs opacity-75">
                  {p.name ? `${p.name} · ` : ""}won {p.prizeShort}
                  {network && p.siteName ? ` · ${p.siteName}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
