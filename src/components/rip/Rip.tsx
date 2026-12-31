"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applied, chances, cleanEdits, deal, rng, tierOf, worth, type Edits, type Pull, type RipCard, type RipSource, type Tier } from "./kit";
import { useEdits } from "./use-edits";
import { EditValues } from "./EditValues";
import { CardBack, HoloCard } from "./Card";
import { PackStage, type PackStageApi } from "./PackStage";
import { Stack, type StackCard } from "./Stack";
import * as sfx from "./sfx";
import "./rip.css";

// The pack opening on every card site: a display box to take a pack from, a foil wrapper that tears where you pull it, the
// cards in your hand with any hit face down until you turn it over, and your best pulls laid out underneath. THE SAME FILES
// (this folder) on every site; a site only supplies its data (`src`), its money format and its links.

type Phase = "idle" | "pack" | "emerge" | "cards" | "spread";
interface Prefs { anim: boolean; quick: boolean; sound: boolean }
type Attrs = React.AnchorHTMLAttributes<HTMLAnchorElement> & { [k: `data-${string}`]: string | undefined };
const RANK: Record<Tier, number> = { base: 0, foil: 1, holo: 2, ultra: 3 };

function readPrefs(): Prefs {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  try {
    const get = (k: string, d: boolean) => {
      const v = localStorage.getItem(`rtb:${k}`);
      return v == null ? d : v === "1";
    };
    return { anim: get("anim", !reduce), quick: get("quick", false), sound: get("sound", true) };
  } catch {
    return { anim: !reduce, quick: false, sound: true };
  }
}

/** A count that rolls up to its value. */
function Roll({ cents, money }: { cents: number; money: (c: number) => string }) {
  const [v, setV] = useState(cents);
  const from = useRef(cents);
  useEffect(() => {
    const a = from.current, t0 = performance.now(), ms = 650;
    if (a === cents) return;
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      setV(Math.round(a + (cents - a) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = cents;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = cents; };
  }, [cents]);
  return <b>{money(v)}</b>;
}

const SHOWN = 36;
/** The display box on the counter, its packs standing in it. Taking one out opens it. */
function DisplayBox({ set, unit, total, gone, onPick, disabled }: { set: string; unit: string; total: number; gone: Set<number>; onPick: (i: number) => void; disabled: boolean }) {
  const n = Math.min(total, SHOWN);
  const rows = n > 18 ? 3 : n > 8 ? 2 : 1;
  const per = Math.ceil(n / rows);
  return (
    <div className={`rp-box r${rows}`} role="group" aria-label={`The ${unit}: take out any pack`}>
      {Array.from({ length: rows }, (_, r) => (
        <div className="rp-row" key={r} style={{ ["--r" as string]: r }}>
          {Array.from({ length: Math.min(per, n - r * per) }, (_, c) => {
            const i = r * per + c, here = Math.min(per, n - r * per);
            return (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                className={`rp-stand${gone.has(i) ? " out" : ""}`}
                disabled={disabled || gone.has(i)}
                aria-label={`Pack ${i + 1}`}
                style={{ ["--at" as string]: here > 1 ? c / (here - 1) : 0.5, ["--lean" as string]: `${((i * 37) % 7) - 3}deg` }}
                onClick={() => onPick(i)}
              >
                <span className="rp-mini" aria-hidden><i /><b>{set}</b></span>
              </button>
            );
          })}
        </div>
      ))}
      <div className="rp-lip" aria-hidden><b>{set}</b></div>
    </div>
  );
}

export interface RipProps {
  src: RipSource;
  /** "$12.34". */
  money: (cents: number) => string;
  /** The currency sign in front of a typed price. */
  sign: string;
  /** Where our own odds come from, in a sentence (shown in "Edit values"). */
  source?: string;
  /** Which product opens first. */
  product?: string;
  /** Our buy link for a pulled card, or null for none. */
  cardLink?: (c: RipCard) => Attrs | null;
  /** Our buy link for the real product. */
  boxLink?: (product: string) => Attrs | null;
  onEvent?: (name: "rip" | "share" | "edit", props: Record<string, string>) => void;
  /** More words for a shared link's address (a preview picture with the total). The page's own #part always stays on it. */
  shareWith?: (cents: number) => Record<string, string>;
  /** Open this one pack and nothing else (a daily pack): our odds, no box, no totals. */
  fixed?: { pack: Pull[]; onDone: () => void };
}

export function Rip({ src, money, sign, source, product, cardLink, boxLink, onEvent, shareWith, fixed }: RipProps) {
  const [mineEdits, setEdits] = useEdits(src);
  const [shared, setShared] = useState<Edits | null>(null);
  const [replay, setReplay] = useState(false);
  const edits = fixed ? null : replay ? shared : mineEdits;
  const now = useMemo(() => applied(src, edits), [src, edits]);
  const odds = useMemo(() => chances(src.slots), [src]);
  const [a, b] = src.look;
  const spec = useMemo(() => ({ game: src.game, set: src.set, cards: src.slots.length, a, b, back: src.brand.back.join(" ").toUpperCase(), site: src.brand.site }), [src, a, b]);
  const [pk, setPk] = useState(() => Math.max(0, src.products.findIndex((p) => p.key === product)));
  const P = now.products[pk] ?? now.products[0];
  const { price, unit } = P;

  const [prefs, setPrefs] = useState<Prefs>({ anim: true, quick: false, sound: true });
  const [ready, setReady] = useState(false);
  const [packs, setPacks] = useState<Pull[][]>([]);
  const [cur, setCur] = useState<Pull[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [turned, setTurned] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [gone, setGone] = useState<Set<number>>(() => new Set());
  const [seed, setSeed] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [burst, setBurst] = useState<{ n: number; tier: Tier } | null>(null);
  const [packKey, setPackKey] = useState(0);
  const [edgeTip, setEdgeTip] = useState(true);
  const [stageOn, setStageOn] = useState(false);
  const rRef = useRef<(() => number) | null>(null);
  const stage = useRef<PackStageApi>(null);
  const root = useRef<HTMLElement>(null);

  const say = useCallback((name: "rip" | "share" | "edit", props: Record<string, string> = {}) => {
    try { onEvent?.(name, props); } catch { /* counting never breaks the game */ }
  }, [onEvent]);

  useEffect(() => {
    const p = readPrefs();
    setPrefs(p);
    sfx.setSound(p.sound);
    setReady(true);
    const qs = new URLSearchParams(window.location.search);
    const q = qs.get("r");
    if (q && !fixed && /^\d{1,10}$/.test(q)) {
      let own: Edits | null = null;
      try { own = cleanEdits(src, { odds: JSON.parse(qs.get("o") ?? "null") }); } catch { /* our odds */ }
      const with_ = applied(src, own);
      const bi = Math.min(src.products.length - 1, Math.max(0, Number(qs.get("b") ?? 0) || 0));
      const r = rng(Number(q));
      setPk(bi);
      setSeed(Number(q));
      setShared(own);
      setReplay(true);
      setPacks(Array.from({ length: with_.products[bi].packs }, () => deal(src, with_.slots, r)));
      setPhase("spread");
    }
    // A fixed pack never replays a shared box, so `fixed` is not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const pref = (k: keyof Prefs) => {
    const n = { ...prefs, [k]: !prefs[k] };
    setPrefs(n);
    try { localStorage.setItem(`rtb:${k}`, n[k] ? "1" : "0"); } catch {}
    if (k === "sound") sfx.setSound(n.sound);
  };

  const tierFor = useCallback((x: Pull) => tierOf(x.card.cents, src.pools[x.pool]?.plain ? 1 : odds[x.pool] ?? 1, src.pools[x.pool]?.foil), [src, odds]);
  /** The order the cards sit in the hand: the pack's own slot order, rarer cards moved to the back. */
  const hand = useCallback(
    (p: Pull[]) => p.map((x, i) => ({ x, i, r: RANK[tierFor(x)] })).sort((u, v) => u.r - v.r || u.i - v.i).map((o) => o.x),
    [tierFor],
  );
  const val = (x: Pull) => worth(x.card.cents, now.floor, now.sell);

  const all = packs.flat();
  const real = all.reduce((s, x) => s + val(x), 0);
  const done = packs.length >= P.packs;
  const opened = packs.length;
  const busy = phase === "pack" || phase === "emerge" || phase === "cards";

  function nextRng(fresh: boolean): () => number {
    if (fresh || !rRef.current) {
      const s = Math.floor(Math.random() * 4294967295);
      setSeed(s);
      rRef.current = rng(s);
    }
    return rRef.current;
  }
  /** Start over: a new box, or other numbers in it. */
  function clear() {
    rRef.current = null;
    setPacks([]); setCur(null); setGone(new Set()); setReplay(false); setShared(null); setPhase("idle"); setCopied(false);
  }

  /** Take pack `at` out of the box (or the next one standing). Quick open (or motion off) skips the tear and the hand. */
  function openNext(at?: number) {
    const fresh = done || replay || !rRef.current;
    if (fresh) { setPacks([]); setReplay(false); setShared(null); }
    // Leaving somebody's shared box: the next one is dealt with this visitor's own numbers.
    const slots = replay ? applied(src, mineEdits).slots : now.slots;
    setGone((g) => {
      const n = new Set(fresh ? [] : g);
      let i = at ?? -1;
      if (i < 0) for (i = Math.min(P.packs, SHOWN) - 1; i > 0 && n.has(i); i--);
      return n.add(i);
    });
    const pack = hand(fixed ? fixed.pack : deal(src, slots, nextRng(fresh)));
    setCopied(false);
    say("rip", { kind: fixed ? "daily" : "pack", product: P.key, mode: prefs.anim && !prefs.quick ? "real" : "quick", ...(edits?.odds ? { odds: "own" } : {}) });
    if (!prefs.anim || prefs.quick) {
      setPacks((p) => (fresh ? [] : p).concat([pack]));
      setCur(pack);
      setPackKey((k) => k + 1);
      setPhase("spread");
      if (prefs.anim) { sfx.prime(); sfx.rip(); }
      return;
    }
    sfx.prime();
    setStageOn(true);
    setCur(pack);
    setIdx(0);
    setTurned(false);
    setPackKey((k) => k + 1);
    setPhase("pack");
    // Warm the card images while the pack is torn.
    for (const x of pack) { const u = x.card.imgLg ?? x.card.img; if (u) { const im = new Image(); im.src = u; } }
    requestAnimationFrame(() => root.current?.querySelector(".rp-theatre")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  /** Open every pack left in the box at once. */
  function quickRest() {
    const fresh = done || replay || !rRef.current;
    const slots = replay ? applied(src, mineEdits).slots : now.slots;
    const r = nextRng(fresh);
    const base = fresh ? [] : packs;
    setPacks(base.concat(Array.from({ length: P.packs - base.length }, () => hand(deal(src, slots, r)))));
    setGone(new Set(Array.from({ length: SHOWN }, (_, i) => i)));
    setReplay(false);
    setCur(null);
    setPhase("spread");
    setCopied(false);
    say("rip", { kind: P.key, ...(edits?.odds ? { odds: "own" } : {}) });
  }

  async function onTorn() {
    setPhase("emerge");
    await new Promise((r) => setTimeout(r, 120));
    await stage.current?.pullDown();
    setPhase("cards");
  }

  const cards: StackCard[] = useMemo(
    () => (cur ?? []).map((x, i) => {
      const tier = tierFor(x);
      return { key: `${packKey}-${i}`, src: x.card.imgLg ?? x.card.img, name: x.card.name, tier, slot: x.slot, secret: RANK[tier] >= 2 };
    }),
    [cur, packKey, tierFor],
  );
  const front = cur?.[idx];
  const secret = !!cards[idx]?.secret && !turned;

  /** A hit is turned over: light, sound, sparks. */
  function turn() {
    if (!front) return;
    const t = tierFor(front);
    setTurned(true);
    setBurst({ n: Date.now(), tier: t });
    sfx.chime(t === "ultra" ? 2 : 1);
    try { navigator.vibrate?.(t === "ultra" ? [20, 40, 30] : 15); } catch {}
  }

  function next() {
    if (!cur) return;
    const n = idx + 1;
    setEdgeTip(false);
    setTurned(false);
    setIdx(n);
    if (n >= cur.length) {
      setPacks((p) => p.concat([cur]));
      setTimeout(() => setPhase("spread"), 260);
    }
  }
  function skip() {
    // After the last card the pack is already counted (next()); counting it again would double it.
    if (!cur || idx >= cur.length) return;
    setPacks((p) => p.concat([cur]));
    setIdx(cur.length);
    setPhase("spread");
  }

  async function share() {
    const own = edits?.odds;
    const q = new URLSearchParams({ ...shareWith?.(Math.round(real)), r: String(seed), ...(pk > 0 ? { b: String(pk) } : {}), ...(own ? { o: JSON.stringify(own) } : {}), utm_source: "share", utm_medium: "replay" });
    const url = `${window.location.origin}${window.location.pathname}?${q}${window.location.hash}`;
    const text = `I pulled ${money(Math.round(real))} from a virtual ${src.set} ${unit}${own ? " with my own pull odds" : ""}${price != null ? `. A real one costs ${money(price)}` : ""}. Your turn:`;
    try {
      if (navigator.share) { await navigator.share({ text, url }); say("share"); return; }
    } catch (e) { if ((e as Error)?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); say("share"); } catch {}
  }

  // Picking the daily pack was the "open" tap: go straight to the tear.
  const begun = useRef(false);
  useEffect(() => {
    if (!fixed || !ready || begun.current) return;
    begun.current = true;
    openNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixed, ready]);
  // The daily pack is finished once its cards are on the table.
  const told = useRef(false);
  useEffect(() => {
    if (!fixed || phase !== "spread" || told.current) return;
    told.current = true;
    fixed.onDone();
  }, [fixed, phase]);

  // The cards of the pack in hand seen so far. Once the last card is flicked the pack is in `packs` (next()), so it
  // must not be counted here as well.
  const seen = phase === "cards" && cur && idx < cur.length ? cur.slice(0, idx + (secret ? 0 : 1)) : [];
  const shown = all.concat(seen);
  const shownReal = shown.reduce((s, x) => s + val(x), 0);
  const shownTotal = shown.reduce((s, x) => s + x.card.cents, 0);
  const best = shown.filter((x) => x.card.name && x.card.cents >= BEST_MIN).sort((x, y) => y.card.cents - x.card.cents).slice(0, 12);
  const lastPack = phase === "spread" && cur ? cur : null;
  const floorText = now.floor > 0 ? `${money(now.floor).replace(/\.00$/, "")}+ cards` : "every card";
  const left = P.packs - opened;
  const hits = lastPack ? lastPack.filter((x) => RANK[tierFor(x)] >= 2).length : 0;

  return (
    <CardBack.Provider value={src.brand.back}>
      <section ref={root} className={`rip rp-opener ${prefs.anim ? "anim" : "still"}`} aria-label={`Open a virtual ${src.set} pack`} style={{ ["--pa" as string]: a, ["--pb" as string]: b, ["--len" as string]: Math.max(6, ...src.set.split(/\s+/).map((w) => w.length)) }}>
        {!fixed && (
          <div className="rp-bar">
            {src.products.length > 1 && (
              <div className="rp-seg rp-prod" role="group" aria-label="What to open">
                {now.products.map((p, i) => (
                  <button key={p.key} type="button" aria-pressed={i === pk} disabled={busy} onClick={() => { if (i !== pk) { setPk(i); clear(); } }}>
                    {p.name}<small>{p.packs} packs</small>
                  </button>
                ))}
              </div>
            )}
            <EditValues src={src} product={P.key} edits={mineEdits} money={money} sign={sign} source={source} disabled={busy} onOpen={() => say("edit")}
              onChange={(e) => {
                // Other odds or another pack count is another box: the packs already opened do not belong to it.
                const was = JSON.stringify([mineEdits?.odds, mineEdits?.packs]), is = JSON.stringify([e?.odds, e?.packs]);
                setEdits(e);
                if (replay || (was !== is && (opened > 0 || cur))) clear();
              }} />
            <div className="rp-prefs" role="group" aria-label="Opening settings">
              <button type="button" aria-pressed={prefs.sound} onClick={() => pref("sound")}>Sound</button>
              <button type="button" aria-pressed={prefs.quick} onClick={() => pref("quick")}>Fast</button>
              <button type="button" aria-pressed={prefs.anim} onClick={() => pref("anim")}>Motion</button>
            </div>
          </div>
        )}

        <div className={`rp-theatre ph-${phase}`}>
          {!fixed && (
            <div className="rp-hud">
              <div><span>Packs</span><b>{Math.min(opened + (seen.length || (phase === "cards" && idx < (cur?.length ?? 0)) ? 1 : 0), P.packs)}<small>/{P.packs}</small></b></div>
              <div className="rp-hud-v"><span>Your pulls, {floorText}</span><Roll cents={Math.round(shownReal)} money={money} /><small>{now.sell < 1 ? `at ${Math.round(now.sell * 100)}% of market` : now.floor > 0 ? `${money(shownTotal)} with bulk` : "\u00a0"}</small></div>
              <div className="rp-hud-p"><span>{edits?.price?.[P.key] != null ? "You pay" : `Real ${unit}`}</span><b>{price != null ? money(price) : "no price yet"}</b></div>
              {price ? <div className="rp-meter" aria-hidden><i className={shownReal >= price ? "up" : ""} style={{ transform: `scaleX(${Math.min(1, shownReal / price)})` }} /></div> : null}
            </div>
          )}
          <div className="rp-scene">
            {phase === "idle" && !fixed && (
              <div className="rp-counter">
                <DisplayBox set={src.set} unit={unit} total={P.packs} gone={gone} disabled={!ready} onPick={openNext} />
                <button type="button" className="rp-btn rp-main rp-big" onClick={() => openNext()}>Open a pack</button>
                <p>or take any pack from the {unit}</p>
              </div>
            )}

            {/* Kept in the page once a pack has been opened, hidden between packs (see PackStage). */}
            {stageOn && prefs.anim && (
              <PackStage ref={stage} spec={spec} pack={packKey} show={phase === "pack" || phase === "emerge"} live={busy} onTorn={onTorn} />
            )}
            {busy && cur && (
              <div className="rp-table">
                <div className={`rp-handwrap ${phase}${secret && phase === "cards" ? ` secret t-${cards[idx].tier}` : ""}`}>
                  <Stack cards={cards} index={idx} turned={turned} onTurn={turn} onNext={next} onEdge={() => setEdgeTip(false)} />
                </div>
                {burst && phase === "cards" && (
                  <div key={burst.n} className={`rp-burst ${burst.tier}`} aria-hidden>
                    {Array.from({ length: burst.tier === "ultra" ? 28 : 16 }, (_, i) => (
                      <i key={i} style={{ ["--a" as string]: `${(i * 360) / (burst.tier === "ultra" ? 28 : 16)}deg`, ["--d" as string]: `${90 + ((i * 37) % 70)}px`, ["--s" as string]: `${0.6 + ((i * 13) % 7) / 10}` }} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {phase === "cards" && front && (
              <div className="rp-info" aria-live="polite">
                {secret ? (
                  <><span className="rp-slotname">Card {idx + 1} of {cur!.length}</span><span className="rp-pr">Something good</span><span className="rp-nm">Tap to turn it over</span></>
                ) : (
                  <>
                    <span className="rp-slotname">Card {idx + 1} of {cur!.length} · {src.pools[front.pool]?.label ?? front.slot}</span>
                    <span className="rp-nm">{front.card.name || "Bulk card"}</span>
                    <span className={`rp-pr t-${tierFor(front)}`}>{money(front.card.cents)}{front.card.cents < now.floor && <small> bulk</small>}</span>
                    {edgeTip && idx === 0 && <span className="rp-tip">Swipe the card away, or drag it down slowly to peek at the next one</span>}
                  </>
                )}
              </div>
            )}
            {phase === "pack" && (
              <div className="rp-info"><button type="button" className="rp-btn rp-main" onClick={() => stage.current?.tear()}>Tear it open</button></div>
            )}
            {phase === "cards" && <button type="button" className="rp-link rp-skip" onClick={skip}>Show all cards</button>}

            {phase === "spread" && lastPack && (
              <div className="rp-spread">
                <p className="rp-sum">{fixed ? "Your pack" : `Pack ${opened}`}: <b>{money(lastPack.reduce((s, x) => s + x.card.cents, 0))}</b>{hits > 0 && <em>{hits === 1 ? "1 hit" : `${hits} hits`}</em>}</p>
                <ul className="rp-fan" key={packKey}>
                  {[...lastPack].sort((x, y) => RANK[tierFor(y)] - RANK[tierFor(x)] || y.card.cents - x.card.cents).map((x, i) => {
                    const t = tierFor(x);
                    return (
                      <li key={i} style={{ ["--k" as string]: i }} className={RANK[t] >= 2 ? "hit" : ""}>
                        <HoloCard src={x.card.img} alt={x.card.name} tier={t} />
                        <span className="rp-nm">{x.card.name || "Bulk card"}</span>
                        <span className="rp-pr">{money(x.card.cents)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {phase === "spread" && !fixed && (done || replay) && (
              <div className={`rp-verdict ${price == null ? "" : real >= price ? "up" : "down"}`}>
                {replay && <p>A shared {unit}, replayed with today&apos;s prices{shared ? " and the sender's own pull odds" : ""}.</p>}
                <p className="rp-bigline">
                  {price == null ? `${money(Math.round(real))} from the ${unit}.` : real >= price ? `Up ${money(Math.round(real - price))} on the ${unit}.` : `Down ${money(Math.round(price - real))} on the ${unit}.`}
                </p>
                <p>
                  {money(Math.round(real))} in pulls ({floorText}{now.sell < 1 ? `, at ${Math.round(now.sell * 100)}% of market` : ""}){price != null && `, against ${money(price)} for the ${unit}`}.
                  {now.sell === 1 && " Market prices are before selling fees and postage."}
                </p>
                <div className="rp-acts">
                  <button type="button" className="rp-btn" onClick={share}>{copied ? "Link copied" : `Share this ${unit}`}</button>
                  {boxLink?.(P.key) && <a className="rp-btn" target="_blank" rel="sponsored nofollow noopener" {...boxLink(P.key)}>Buy the real {unit}</a>}
                </div>
              </div>
            )}

            {phase === "spread" && !fixed && (
              <div className="rp-again">
                <button type="button" className="rp-btn rp-main rp-big" onClick={() => openNext()}>{done || replay ? `Open another ${unit}` : `Open pack ${opened + 1} of ${P.packs}`}</button>
                {!done && !replay && <button type="button" className="rp-btn" onClick={quickRest}>Open the other {left}</button>}
              </div>
            )}
          </div>
          {phase === "idle" && !fixed && <button type="button" className="rp-link rp-rest" onClick={quickRest}>Open all {P.packs} at once</button>}
        </div>

        {!fixed && best.length > 0 && (
          <div className="rp-pulls">
            <h3>Your best pulls</h3>
            <ul>
              {best.map((x, i) => {
                const link = x.card.cents >= 500 ? cardLink?.(x.card) : null;
                return (
                  <li key={`${x.pool}-${x.card.id}-${i}`}>
                    <HoloCard src={x.card.img} alt={x.card.name} tier={tierFor(x)} />
                    <span className="rp-pr">{money(x.card.cents)}</span>
                    <span className="rp-nm">{x.card.name}</span>
                    {link && <a target="_blank" rel="sponsored nofollow noopener" {...link}>Buy it</a>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {opened > 0 && !fixed && (
          <details className="rp-history">
            <summary>Every card so far ({all.length})</summary>
            <ul>
              {[...all].sort((x, y) => y.card.cents - x.card.cents).map((x, i) => (
                <li key={i}><span>{x.card.name || "Bulk card"}</span><span>{src.pools[x.pool]?.label ?? x.slot}</span><b>{money(x.card.cents)}</b></li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </CardBack.Provider>
  );
}
/** A pull goes on the shelf from here up. */
const BEST_MIN = 100;
