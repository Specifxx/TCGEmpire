"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { gbpCentsToEur } from "@/lib/fx";
import { trackEvent } from "@/lib/analytics";
import type { SetBoxRows } from "@/lib/radiance-cta";
import { poolsOf, RIFT_ODDS_SOURCE, riftSource, type PoolCardOut } from "@/lib/rip-source";
import { BoxRows } from "@/components/BoxRows";
import { useCountry } from "@/components/CountryProvider";
import { Rip } from "@/components/rip/Rip";
import { cardUrl, GameShell } from "./shared";

// Pack Opening Simulator. The opening itself (the box on the counter, the pack you tear, the cards you turn, the Edit values
// sheet) is components/rip, the same files on every card site; this fetches the set and turns it into what it reads.
// One read per set (/api/games/pack-pool, held by the CDN), then every pack is dealt in the browser: at Riot's rates
// (lib/rip-source.ts), or at the visitor's own once they edit them. It is a toy, not a contest: no leaderboard.

export type PackSimSet = {
  code: string;
  name: string;
  /** /games/pack-sim#<slug> opens the picker on this set (the link on its set page). */
  slug: string;
  /** A set that is not out yet: when it is ("29 January"), and its pre-order prices. */
  outOn?: string | null;
  preordersHref?: string | null;
};

interface Loaded {
  code: string;
  name: string;
  cards: PoolCardOut[];
  /** Lowest open booster box price per market, in that market's currency. */
  box: Record<string, number>;
  /** The box's first price rows per market, drawn under the opener. */
  boxRows?: SetBoxRows;
}

export function PackSim({ sets }: { sets: PackSimSet[] }) {
  const { country, currency, isEurDisplay } = useCountry();
  // Null until the browser has read the address: a link names its set, and the pool is asked for once.
  const [code, setCode] = useState<string | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [tries, setTries] = useState(0);

  // Once per page view, never on a set change: take the set a link asked for, and count the visit.
  useEffect(() => {
    const asked = sets.find((s) => `#${s.slug}` === window.location.hash);
    const first = asked ?? sets[0];
    setCode(first?.code ?? null);
    trackEvent("pack_sim_open", { set_id: first?.code ?? "" });
    // The set stays in the address, so a shared box opens on it when a newer set is the default.
    if (!asked && first) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}#${first.slug}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!code) return;
    const stop = new AbortController();
    setData(null);
    setError(false);
    fetch(`/api/games/pack-pool?set=${encodeURIComponent(code)}`, { signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Loaded>) : Promise.reject(new Error(String(r.status)))))
      .then(setData)
      .catch((e: Error) => { if (e.name !== "AbortError") setError(true); });
    return () => stop.abort();
  }, [code, tries]);

  const src = useMemo(() => {
    if (!data) return null;
    const box = data.box[country] ?? null;
    return riftSource({
      code: data.code, name: data.name, pools: poolsOf(data.cards), currency,
      priceCents: box != null && isEurDisplay ? gbpCentsToEur(box) : box,
    });
  }, [data, country, currency, isEurDisplay]);
  const byId = useMemo(() => new Map((data?.cards ?? []).map((c) => [c.id, c])), [data]);

  function pick(next: string) {
    const s = sets.find((x) => x.code === next);
    if (!s) return;
    // Another set is another box: a shared box's replay leaves the address with the old one.
    window.history.replaceState(window.history.state, "", `${window.location.pathname}#${s.slug}`);
    setCode(next);
  }

  const set = sets.find((s) => s.code === code) ?? sets[0];
  if (!set) return null;
  const outOn = set.outOn ?? null;
  const money = (cents: number) => formatMoney(Math.round(cents), currency);
  const hasRunes = !data || data.cards.some((c) => c.pool === "Rune");
  const sealedHref = outOn && set.preordersHref ? set.preordersHref : `/sealed?set=${encodeURIComponent(set.code)}`;
  const priced = data ? data.cards.filter((c) => c.usd > 0).length : 0;

  const early = outOn ? `${set.name} is out ${outOn}.${data ? ` ${priced} of its ${data.cards.length} cards have a price so far, and early prices fall fast.` : ""}` : null;
  const boxRows = data?.boxRows?.[country];
  const onSealed = () => trackEvent("pack_sim_sealed_compare", { set_id: set.code });

  return (
    <GameShell
      emoji="🎁"
      title="Pack Opening Simulator"
      tagline="Rip virtual Riftbound packs built from real cards and live prices."
      // The page owns the <h1> and breadcrumb here. See GameShell's `chrome`.
      chrome={false}
    >
      <label className="mx-auto mb-4 block max-w-md">
        <span className="mb-1 block text-xs font-medium text-slate-400">Set</span>
        <select value={set.code} onChange={(e) => pick(e.target.value)} className="input">
          {sets.map((s) => (
            <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
          ))}
        </select>
      </label>

      {src ? (
        <Rip
          key={src.id}
          src={src}
          money={money}
          sign={money(0).replace(/[\d.,]+/, "").trim()}
          source={RIFT_ODDS_SOURCE}
          cardLink={(c) => ({ href: cardUrl(byId.get(c.id) ?? { slug: null, id: c.id }) })}
          boxLink={() => ({ href: sealedHref })}
          // The link's preview picture says what the box was worth (?v=, generateMetadata on the page).
          shareWith={(cents): Record<string, string> => (cents > 0 ? { v: money(cents) } : {})}
          onEvent={(name, props) => trackEvent(name === "rip" ? "pack_sim_pack_opened" : `pack_sim_${name}`, { set_id: src.id.split(":")[1]!, ...props })}
        />
      ) : (
        // The opener's own height, so nothing below moves when it arrives.
        <div className="grid min-h-[680px] place-items-center rounded-2xl border border-ink-700 bg-ink-900 text-sm text-slate-400" aria-busy={!error}>
          {error ? (
            <div className="text-center" role="alert">
              <p>Couldn&apos;t load {set.name}&apos;s cards.</p>
              <button type="button" onClick={() => setTries((n) => n + 1)} className="btn-ghost mt-3 text-sm">Try again</button>
            </div>
          ) : (
            <p>Getting {set.name}&apos;s cards…</p>
          )}
        </div>
      )}

      {boxRows ? (
        <div className="mx-auto mt-4 max-w-2xl">
          {early && <p className="mb-2 text-sm text-slate-300">{early}</p>}
          <BoxRows
            box={boxRows}
            setName={set.name}
            outOn={outOn}
            surface="pack_sim_box_rows"
            pageType="pack_sim"
            moreHref={sealedHref}
            onMore={onSealed}
          />
        </div>
      ) : (
        <div className="card-surface mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="min-w-0 flex-1 basis-60 text-sm text-slate-300">
            {early ?? `Want to open a real one? Compare every store's ${set.name} box and pack prices.`}
          </p>
          <Link
            href={sealedHref}
            prefetch={false}
            onClick={onSealed}
            className="btn-primary min-h-11 text-sm"
          >
            {outOn ? "Compare pre-order prices" : "Compare sealed prices"}
          </Link>
        </div>
      )}
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
        Dealt to Riot&apos;s published pack structure and rates; the tables below cite the source.
        {!hasRunes && ` These packs are a card short: ${set.name}'s basic runes aren't in our list yet.`}{" "}
        <Link href={`/tools/box-ev?set=${set.code}`} className="text-brand-400 hover:underline">Is a whole box worth opening? →</Link>
      </p>
    </GameShell>
  );
}
