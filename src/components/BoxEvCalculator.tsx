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
  derivedRates,
  isChasePool,
  oneInPacks,
  poolStatsFromPools,
  verdictFor,
  DEFAULT_BASE_RATES,
  DEFAULT_PACKS,
  DEFAULT_SPECIALS_PER_BOX,
  SPECIAL_POOLS,
  POOL_LABEL,
  ULTIMATE_PER_PACK_BY_SET,
  type PoolKey,
} from "@/lib/box-ev";
import { NEW_SET_LEAD, newSetWarning } from "@/lib/new-set-prices";
import { CARDS_PER_PACK, slotCount } from "@/lib/pack-composition";

const isEstimatedPool = (p: PoolKey) => (SPECIAL_POOLS as readonly string[]).includes(p);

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
  const [packs, setPacks] = useState(DEFAULT_PACKS);
  const [specialsPerBox, setSpecialsPerBox] = useState(DEFAULT_SPECIALS_PER_BOX);
  // null = "use the cheapest box we track" (see `offer` below); a string is what
  // the visitor typed, which wins until they switch set.
  const [typedPrice, setTypedPrice] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Partial<Record<PoolKey, number>>>({});
  const [showRates, setShowRates] = useState(false);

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
  const boxPrice = typedPrice ?? (offerDisplayCents != null ? (offerDisplayCents / 100).toFixed(2) : "");
  const usingOffer = typedPrice == null && offer != null;

  // Local display helpers. `fx` is the multiplier actually applied, printed in
  // the disclosure so the conversion is auditable rather than a black box.
  const fx = USD_TO[currency] ?? 1;
  const money = (usdCents: number) => formatMoney(convertUsdCents(usdCents, currency), currency);
  const usd = (usdCents: number) => formatMoney(usdCents, "USD");

  const calc = useMemo(() => {
    if (!set) return null;
    const stats = poolStatsFromPools(set.pools);
    const counts = new Map<PoolKey, number>(set.pools.map((p) => [p.pool, p.total]));
    const base = derivedRates({
      counts,
      packs,
      specialsPerBox,
      ultimatePerPack: ULTIMATE_PER_PACK_BY_SET[set.setCode],
      setCode: set.setCode,
    });
    const rates = { ...base, ...overrides };
    const priceCents = Math.round((parseFloat(boxPrice) || 0) * 100);
    // The box price is typed in the DISPLAY currency; the model works in USD, so
    // convert back rather than comparing two different currencies.
    const priceUsdCents = fx > 0 ? Math.round(priceCents / fx) : 0;
    return { ...computeEv({ stats, rates, packs, boxPriceCents: priceUsdCents }), rates, base };
  }, [set, packs, specialsPerBox, overrides, boxPrice, fx]);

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
              onChange={(e) => { setSetCode(e.target.value); setTypedPrice(null); }}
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
              onChange={(e) => setTypedPrice(e.target.value)}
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
              {fmt(offer.priceCents)} at {offer.retailerName} →
            </OutboundLink>{" "}
            · <Link href={`/sealed?type=Booster%20Box&set=${set.setCode}`} className="text-slate-400 hover:underline">compare boxes</Link>
            {usingOffer ? (
              " · type your own price to override it."
            ) : (
              <>
                {" · "}
                <button type="button" onClick={() => setTypedPrice(null)} className="text-slate-400 hover:underline">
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

      {/* ── Pull rates ──────────────────────────────────────────────────────
          Collapsed by default: Riot's published odds, the pack count, and the one
          estimate (Showcase), all of which a visitor can change. */}
      <div className="card-surface p-5">
        <button
          type="button"
          onClick={() => setShowRates((v) => !v)}
          aria-expanded={showRates}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span>
            <span className="block font-bold text-white">Pull rates</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              {packs} packs a box at Riot&apos;s published odds. Open to change them.
            </span>
          </span>
          <span className={`shrink-0 text-slate-500 transition-transform ${showRates ? "rotate-180" : ""}`} aria-hidden>▾</span>
        </button>

        {showRates && (
          <div className="mt-4 border-t border-ink-800 pt-4">
            <p className="text-xs leading-relaxed text-slate-400">
              The base rarity rates are Riot&apos;s published pack contents: {slotCount("common", set.setCode)} common,{" "}
              {slotCount("uncommon", set.setCode)} uncommon
              {legendSlots > 0 && <>, {legendSlots} Legend or Battlefield (about half and half)</>} and{" "}
              {slotCount("rare", set.setCode)} rare-or-better cards a pack, where an Epic replaces a rare about one pack
              in {EPIC_ONE_IN_PACKS}. That is {DEFAULT_BASE_RATES.Rare} Rare and {DEFAULT_BASE_RATES.Epic} Epic a pack.
              Alt art, Over-numbered and Signature are Riot&apos;s published rates too, and{" "}
              {ownUltimate
                ? `${set.setName}'s Ultimate is reported at about 1 pack in ${Math.round(1 / ownUltimate).toLocaleString("en-US")}`
                : "an Ultimate comes up as often as a Signature"}
              . The <Link href="/games/pack-sim" className="text-brand-400 hover:underline">pack simulator</Link> deals
              from the same table. Only Showcase has no published rate, so that one is our estimate.
            </p>

            <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Packs per box</span>
                <input
                  type="number" min={1} max={100} value={packs}
                  onChange={(e) => setPacks(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                  className="input"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Showcase cards per box</span>
                <input
                  type="number" min="0" step="0.01" value={specialsPerBox}
                  onChange={(e) => { setSpecialsPerBox(Math.max(0, Number(e.target.value) || 0)); setOverrides({}); }}
                  className="input"
                />
                <span className="mt-1 block text-[11px] text-slate-500">Our estimate: one every three boxes.</span>
              </label>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {calc.lines.map((l) => (
                <label key={l.pool} className="block">
                  <span className="mb-1 block text-[11px] font-medium text-slate-400">
                    {POOL_LABEL[l.pool]}
                    {isEstimatedPool(l.pool) && <span className="ml-1 text-brand-400">*</span>}
                  </span>
                  <input
                    type="number" min="0" step="0.0001"
                    value={Number((calc.rates[l.pool] ?? 0).toFixed(5))}
                    onChange={(e) =>
                      setOverrides((cur) => ({ ...cur, [l.pool]: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="input py-1.5 text-sm"
                  />
                  <span className="mt-0.5 block text-[10px] text-slate-600">
                    {oneInPacks(calc.rates[l.pool] ?? 0) ?? "per pack"}
                  </span>
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => { setOverrides({}); setSpecialsPerBox(DEFAULT_SPECIALS_PER_BOX); setPacks(DEFAULT_PACKS); }}
              className="mt-3 text-[11px] text-brand-400 hover:underline"
            >
              reset to defaults
            </button>
            <p className="mt-2 text-[11px] text-slate-500">
              <span className="text-brand-400">*</span> Our estimate: Riot has not published a Showcase rate.
            </p>
          </div>
        )}
      </div>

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
