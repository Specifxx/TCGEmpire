"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { convertUsdCents, gbpCentsToEur, USD_TO } from "@/lib/fx";
import { useCountry } from "@/components/CountryProvider";
import { CardImage } from "@/components/CardImage";
import { OutboundLink } from "@/components/OutboundLink";
import {
  computeEv,
  isChasePool,
  oneInPacks,
  poolStatsFromPools,
  verdictFor,
  DEFAULT_BASE_RATES,
  POOL_LABEL,
  ULTIMATE_PER_PACK_BY_SET,
  type PoolKey,
} from "@/lib/box-ev";
import { NEW_SET_LEAD, newSetWarning } from "@/lib/new-set-prices";
import { CARDS_PER_PACK, slotCount } from "@/lib/pack-composition";
import { setByCode } from "@/lib/constants";
import { trackEvent } from "@/lib/analytics";
import { RIFT_ODDS_SOURCE, riftSource } from "@/lib/rip-source";
import { EditValues } from "@/components/rip/EditValues";
import { applied, change, copies, worth } from "@/components/rip/kit";
import { useEdits } from "@/components/rip/use-edits";

/** Stands in until there is a set to read. */
const EMPTY = riftSource({ code: "none", name: "", pools: {}, priceCents: null, currency: "USD" });

// The provenance note quotes the numbers the defaults are built from, never a
// typed copy of them (lib/box-ev.ts DEFAULT_BASE_RATES). Rare and Epic are the
// same in every set; what a pack holds of the rest is asked per set (slotCount).
const EPIC_ONE_IN_PACKS = Math.round(1 / DEFAULT_BASE_RATES.Epic);

// Box EV explorer. RiftCompare supplies the half nobody else has — a real market
// price for every card in the set, including the chase prints — and the player
// can tune the pack structure, which comes from Riot's published pack contents
// and pull-rate table (lib/pack-composition.ts) except for Showcase.
//
// EVERYTHING ARRIVES IN USD and is converted once, here, for display. The server
// render is country-agnostic (that is what lets the page be ISR-cached), and
// useCountry() reconciles to the visitor's currency after mount.

export interface PullCard {
  id: string;
  slug: string;
  name: string;
  rarity: string;
  collectorNumber: string;
  usdCents: number | null;
  /** Priced off a foil-only TCGplayer row — a different product from a base pull. */
  foil: boolean;
  imageThumbUrl: string | null;
  orientation: string | null;
  /** Real domain/type so the generated fallback art matches the card. */
  domain: string;
  type: string;
}

export interface BoxEvPool {
  pool: PoolKey;
  avgUsdCents: number;
  topUsdCents: number;
  priced: number;
  total: number;
  /** Every card's US price in cents (0 when unpriced), so a visitor's own bulk rule can be applied. */
  cents: number[];
  top: PullCard[];
}

export interface BoxEvSet {
  setCode: string;
  setName: string;
  /** In its first month, when card prices fall fast (lib/new-set-prices.ts): the value carries a warning, not a verdict. */
  isNew: boolean;
  pools: BoxEvPool[];
}

/** The cheapest in-stock Booster Box a tracked store has, in that market's own currency. */
export interface BoxEvOffer {
  priceCents: number;
  retailer: string;
  retailerName: string;
  /** Affiliate-tagged on the server. */
  href: string;
}

/** setCode → market → offer. Only sets and markets with an open box offer appear. */
export type BoxEvOffers = Record<string, Partial<Record<string, BoxEvOffer>>>;

export function BoxEvCalculator({
  sets,
  offers = {},
  next,
}: {
  sets: BoxEvSet[];
  offers?: BoxEvOffers;
  /** The next set, which joins on its street date: listed in the picker so nobody hunts for it, and not selectable. */
  next?: { name: string; outOn: string };
}) {
  const { country, currency, isEurDisplay, fmt } = useCountry();
  const [setCode, setSetCode] = useState(sets[0]?.setCode ?? "");
  // What the visitor is typing in the price box; null shows their saved price, else the lowest box price we track.
  const [typed, setTyped] = useState<string | null>(null);

  // A link from a sealed box page's "Is this box worth it?" card names its set (?set=RAD). Read after mount, so the
  // ISR page needs no searchParams and no Suspense boundary.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("set");
    if (want && sets.some((s) => s.setCode === want)) setSetCode(want);
  }, [sets]);

  const set = sets.find((s) => s.setCode === setCode) ?? sets[0];

  // The price field starts at the cheapest in-stock Booster Box for this set in
  // the visitor's market, from /sealed's own data. Offers are in the market's
  // native currency; `fmt` and the EUR display follow the rest of the site (a UK
  // market shown in EUR converts GBP to EUR for display, as /sealed does).
  const offer = set ? offers[set.setCode]?.[country] ?? null : null;
  const offerDisplayCents = offer ? (isEurDisplay ? gbpCentsToEur(offer.priceCents) : offer.priceCents) : null;
  // The simulator's own source for this set (lib/rip-source.ts), so "Edit values" here and there are the same numbers.
  const src = useMemo(
    () => (set ? riftSource({ code: set.setCode, name: set.setName, pools: Object.fromEntries(set.pools.map((p) => [p.pool, p.cents.map((usd) => ({ usd }))])), priceCents: offerDisplayCents, currency }) : null),
    [set, offerDisplayCents, currency],
  );
  const [edits, setEdits] = useEdits(src ?? EMPTY);
  const now = applied(src ?? EMPTY, edits);
  const { packs, price } = now.products[0]!;
  const mine = edits?.price?.box;
  const boxPrice = typed ?? (price != null ? (price / 100).toFixed(2) : "");
  const usingOffer = typed == null && mine == null && offer != null;
  const save = (e: typeof edits) => { setTyped(null); setEdits(e); };

  // Local display helpers. `fx` is the multiplier actually applied, printed in
  // the disclosure so the conversion is auditable rather than a black box.
  const fx = USD_TO[currency] ?? 1;
  const money = (usdCents: number) => formatMoney(convertUsdCents(usdCents, currency), currency);
  const usd = (usdCents: number) => formatMoney(usdCents, "USD");
  const display = (cents: number) => formatMoney(Math.round(cents), currency);

  const calc = useMemo(() => {
    if (!set) return null;
    const a = applied(src ?? EMPTY, edits);
    // Our numbers unless the visitor changed what counts: a smallest card, or the share of market they would sell for.
    const stats = poolStatsFromPools(
      a.floor > 0 || a.sell !== 1
        ? set.pools.map((p) => ({ ...p, avgUsdCents: p.total > 0 ? p.cents.reduce((t, c) => t + worth(c * fx, a.floor, a.sell), 0) / fx / p.total : 0 }))
        : set.pools,
    );
    const rates = copies(a.slots) as Record<PoolKey, number>;
    const priceCents = Math.round((parseFloat(boxPrice) || 0) * 100);
    // The box price is typed in the DISPLAY currency; the model works in USD, so
    // convert back rather than comparing two different currencies.
    const priceUsdCents = fx > 0 ? Math.round(priceCents / fx) : 0;
    return { ...computeEv({ stats, rates, packs, boxPriceCents: priceUsdCents }), rates };
  }, [set, src, edits, packs, boxPrice, fx]);

  if (!set || !calc) return null;

  // A new set's cards look worth more than the box for a few days only, so "opening beats buying singles" would send
  // someone after a value that is gone by the time their box arrives. A price that is already too high stays too high.
  const verdict = verdictFor(calc.ratio);
  const showVerdict = verdict && !(set.isNew && verdict.tone !== "down");
  const legendSlots = slotCount("legend", set.setCode);
  const ownUltimate = ULTIMATE_PER_PACK_BY_SET[set.setCode];
  const chaseLines = calc.lines.filter((l) => isChasePool(l.pool));
  const chaseShare = chaseLines.reduce((a, l) => a + l.share, 0);
  const poolByKey = new Map(set.pools.map((p) => [p.pool, p]));

  return (
    <div className="space-y-4">
      {/* ── Headline: the number, and how it lands against a real box price ── */}
      <div className="card-surface overflow-hidden">
        <div className="border-b border-ink-800 bg-ink-900/60 p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-1 text-xs font-semibold text-slate-400">Expected value of a {set.setName} box</div>
              <div className="num font-display text-4xl font-extrabold leading-none text-white sm:text-5xl">
                {money(calc.evBoxCents)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {currency !== "USD" && <>≈ {usd(calc.evBoxCents)} · </>}
                {money(calc.evPackCents)} per pack · {packs} packs
              </div>
              <div className="rip mt-3 flex flex-wrap items-center gap-3">
                <EditValues src={src!} edits={edits} onChange={save} money={display} sign={display(0).replace(/[\d.,]+/, "").trim()} source={RIFT_ODDS_SOURCE} onOpen={() => trackEvent("box_ev_edit", { set_id: set.setCode })} />
                <span className="text-xs text-slate-400">{now.mine ? "Using your values" : "Set your own odds, price and bulk rule"}</span>
              </div>
            </div>

            {calc.ratio != null && (
              <div className="text-right">
                <div className="mb-1 text-xs font-semibold text-slate-400">Of the box price</div>
                <div
                  className={`num text-3xl font-extrabold leading-none sm:text-4xl ${
                    calc.ratio >= 1 ? "text-up" : calc.ratio >= 0.85 ? "text-gold" : "text-down"
                  }`}
                >
                  {(calc.ratio * 100).toFixed(0)}%
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {calc.ratio >= 1 ? "+" : ""}
                  {money(calc.evBoxCents - calc.priceCents)} vs price
                </div>
              </div>
            )}
          </div>

          {/* EV-vs-price bar. The visual question this page exists to answer is
              "does the bar clear the line", so draw exactly that. */}
          {calc.ratio != null && (
            <div className="mt-4">
              <div className="relative h-3 overflow-hidden rounded-full bg-ink-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    calc.ratio >= 1 ? "bg-up" : calc.ratio >= 0.85 ? "bg-gold" : "bg-down"
                  }`}
                  style={{ width: `${Math.min(100, (calc.ratio / 1.5) * 100)}%` }}
                />
                {/* Break-even marker at 100% of a 150%-wide track. */}
                <div className="absolute inset-y-0 left-[66.67%] w-px bg-slate-400/70" aria-hidden />
              </div>
              <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wide text-slate-600">
                <span>0%</span>
                <span className="text-slate-400">break even</span>
                <span>150%</span>
              </div>
            </div>
          )}

          {showVerdict && (
            <p
              className={`mt-3 text-sm font-semibold ${
                verdict.tone === "up" ? "text-up" : verdict.tone === "flat" ? "text-gold" : "text-down"
              }`}
            >
              {verdict.text}
            </p>
          )}
          {set.isNew && (
            <p className="mt-3 text-sm leading-6 text-slate-300">
              <strong className="font-semibold text-gold">{NEW_SET_LEAD}</strong> {newSetWarning(set.setName, currency)}{" "}
              <a href="#new-set-prices" className="text-brand-400 hover:underline">See every week</a>
            </p>
          )}
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-2 gap-3 p-5">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-400">Set</span>
            <select
              value={setCode}
              // A price typed for one set's box is not a price for another's:
              // switching set goes back to that set's cheapest tracked box.
              onChange={(e) => { setSetCode(e.target.value); setTyped(null); }}
              className="input"
            >
              {next && <option disabled value="">{next.name} (from {next.outOn})</option>}
              {sets.map((s) => (
                <option key={s.setCode} value={s.setCode}>{s.setName}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-400">Box price ({currency})</span>
            <input
              type="number" min="0" step="0.01" value={boxPrice}
              onChange={(e) => {
                setTyped(e.target.value);
                const n = parseFloat(e.target.value);
                setEdits(change(edits, "price", "box", n >= 0 ? Math.round(n * 100) : null));
              }}
              onBlur={() => setTyped(null)}
              placeholder="what you'd pay"
              className="input"
            />
          </label>
        </div>
        {offer && (
          <p className="-mt-2 px-5 pb-5 text-xs text-slate-500">
            {usingOffer ? "Filled in with the" : "The"} cheapest in-stock {set.setName} booster box we track:{" "}
            <OutboundLink
              href={offer.href}
              retailer={offer.retailer}
              country={country}
              kind="sealed"
              pageType="box_ev"
              inStock
              className="font-semibold text-brand-400 hover:underline"
            >
              {fmt(offer.priceCents)} →
            </OutboundLink>{" "}
            · <Link href={`/sealed?type=Booster%20Box&set=${set.setCode}`} className="text-slate-400 hover:underline">compare boxes</Link>
            {usingOffer ? (
              " · type your own price to override it."
            ) : (
              <>
                {" · "}
                <button type="button" onClick={() => save(change(edits, "price", "box", null))} className="text-slate-400 hover:underline">
                  use this price
                </button>
              </>
            )}
          </p>
        )}
      </div>

      {/* ── Where the value sits ─────────────────────────────────────────────
          One proportional bar per pool. This is the whole story of a box in a
          single glance: bulk contributes a wide flat band, the chase tiers a
          thin bright one. */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-bold text-white">Where the value sits</h2>
          <span className="text-xs text-slate-500">
            In an average box. Chase cards are{" "}
            <span className="num font-semibold text-brand-300">{Math.round(chaseShare * 100)}%</span> of it.
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          {calc.lines.map((l) => {
            const p = poolByKey.get(l.pool);
            const coverage = l.total > 0 ? l.priced / l.total : 0;
            return (
              <div key={l.pool}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex items-center gap-1.5 font-semibold text-white">
                    {POOL_LABEL[l.pool]}
                    {l.chase && (
                      <span className="chip bg-brand-500/15 px-1.5 py-0 text-[10px] font-bold uppercase tracking-wide text-brand-300">
                        chase
                      </span>
                    )}
                  </span>
                  {/* Per box, like the headline (it was per pack, which nothing on the page said). */}
                  <span className="num shrink-0 text-sm font-bold text-accent">{money(Math.round(l.share * calc.evBoxCents))}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-800">
                  <div
                    className={`h-full rounded-full ${l.chase ? "bg-brand-400" : "bg-slate-600"}`}
                    style={{ width: `${Math.max(l.share * 100, l.contributionCents > 0 ? 1.5 : 0)}%` }}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="num">{money(l.avgCents)} avg</span>
                  <span aria-hidden>·</span>
                  <span>{oneInPacks(l.rate) ?? `${l.rate}× per pack`}</span>
                  <span aria-hidden>·</span>
                  <span className={coverage < 0.5 ? "text-gold" : undefined}>
                    {l.priced}/{l.total} priced
                    {coverage < 0.5 && l.total > 0 && " — understated"}
                  </span>
                  {p && p.topUsdCents > 0 && (
                    <>
                      <span aria-hidden>·</span>
                      <span>top {money(p.topUsdCents)}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          A card with no market price counts as zero, so a group where few cards are priced reads low, never high. These
          rates cover <span className="num">{calc.cardsPerPack.toFixed(2)}</span> of a pack&apos;s {CARDS_PER_PACK} cards:
          an ordinary foil and the token or rune are left out.
        </p>
      </div>

      {/* ── Pull rates: where ours come from. They are changed in Edit values, above. */}
      <details className="card-surface p-5">
        <summary className="cursor-pointer font-bold text-white">Where our pull rates come from</summary>
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          The base rarity rates are Riot&apos;s published pack contents: {slotCount("common", set.setCode)} common,{" "}
          {slotCount("uncommon", set.setCode)} uncommon
          {legendSlots > 0 && <>, {legendSlots} Legend or Battlefield (about half and half)</>} and{" "}
          {slotCount("rare", set.setCode)} rare-or-better cards a pack, where an Epic replaces a rare about one pack in{" "}
          {EPIC_ONE_IN_PACKS}. That is {DEFAULT_BASE_RATES.Rare} Rare and {DEFAULT_BASE_RATES.Epic} Epic a pack. Alt art,
          Over-numbered and Signature are Riot&apos;s published rates too, and{" "}
          {ownUltimate
            ? `${set.setName}'s Ultimate is reported at about 1 pack in ${Math.round(1 / ownUltimate).toLocaleString("en-US")}`
            : "an Ultimate comes up as often as a Signature"}
          . The{" "}
          <Link href={`/games/pack-sim#${setByCode(set.setCode)?.slug ?? ""}`} className="text-brand-400 hover:underline">pack simulator</Link>{" "}
          deals from the same table. Only Showcase has no published rate, so that one is our estimate: one every three boxes.
        </p>
      </details>

      {/* ── What you're actually chasing ────────────────────────────────────
          The point of a box. Real cards, real prices, ordered by value. */}
      {chaseLines.map((l) => {
        const p = poolByKey.get(l.pool);
        if (!p || p.top.length === 0) return null;
        return (
          <div key={l.pool} className="card-surface p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-bold text-white">
                {POOL_LABEL[l.pool]} <span className="text-sm font-normal text-slate-500">· {p.total} in {set.setCode}</span>
              </h2>
              <span className="text-xs text-slate-500">{oneInPacks(l.rate) ?? `${l.rate}× per pack`}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {p.top.map((c) => (
                <Link key={c.id} href={`/card/${c.slug}`} className="group block">
                  <div className="relative aspect-[5/7] w-full overflow-hidden rounded-lg border border-ink-700 transition-colors group-hover:border-brand-500">
                    <CardImage
                      card={{
                        name: c.name,
                        domain: c.domain,
                        type: c.type,
                        rarity: c.rarity,
                        collectorNumber: c.collectorNumber,
                        setCode: set.setCode,
                        imageThumbUrl: c.imageThumbUrl,
                        orientation: c.orientation,
                      }}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="mt-1 truncate text-[11px] font-semibold text-slate-300 group-hover:text-white">
                    {c.name}
                  </div>
                  <div className="num text-[11px] text-brand-300">
                    {c.usdCents != null && c.usdCents > 0 ? money(c.usdCents) : "—"}
                    {c.foil && <span className="ml-1 text-gold" title="priced from a foil-only listing">✦</span>}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      })}

      {/* ── Where the prices come from ─────────────────────────────────────── */}
      <p className="card-surface p-5 text-xs leading-relaxed text-slate-500">
        Every card is valued at its TCGplayer market price: the Near Mint figure TCGplayer works out from recent sales, not
        the cheapest listing, which is often a foreign-language copy.{" "}
        {currency !== "USD" && (
          <>
            Prices are converted from US dollars at about{" "}
            <span className="num">US$1 = {formatMoney(Math.round(100 * fx), currency)}</span>, so read them as a yardstick
            and not as a quote from a shop near you: singles in your market often sell for more.{" "}
          </>
        )}
        A ✦ marks a card priced from a foil-only listing, a different product from the card in a pack.
      </p>
    </div>
  );
}
