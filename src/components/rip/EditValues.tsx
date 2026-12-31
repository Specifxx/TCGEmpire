"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { applied, change, copies, edited, editable, mostCopies, packValue, poolMean, rateText, trim, type Edits, type RipSource } from "./kit";
import "./rip.css";

const SPAN = Math.log(20); // the slider runs from 20 times rarer to 20 times more common
const MANY = 14, FEW = 8;
const FLOORS = [0, 100, 200, 500];

/** A number box that lets you finish typing before it is read. */
function Num({ value, onValue, label, min = 0, max = 1e9, prefix, suffix }: { value: string; onValue: (n: number) => void; label: string; min?: number; max?: number; prefix?: string; suffix?: string }) {
  const [t, setT] = useState(value);
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) setT(value); }, [value, on]);
  return (
    <span className="rp-num">
      {prefix && <i>{prefix}</i>}
      <input
        inputMode="decimal"
        aria-label={label}
        value={on ? t : value}
        size={Math.max(3, (on ? t : value).length)}
        onFocus={(e) => { setT(value); setOn(true); e.currentTarget.select(); }}
        onBlur={() => setOn(false)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
        onChange={(e) => {
          const s = e.target.value.replace(",", ".").replace(/[^\d.]/g, "");
          setT(s);
          const n = parseFloat(s);
          if (Number.isFinite(n) && n >= min && n <= max) onValue(n);
        }}
      />
      {suffix && <i>{suffix}</i>}
    </span>
  );
}

/** One rarity: a slider (left = rarer) and the number itself, in the way ours is written. */
function Rate({ label, base, now, most, perBox, unit, onChange }: { label: string; base: number; now: number; most: number; perBox: number; unit: string; onChange: (n: number | null) => void }) {
  const id = useId();
  const many = base >= 1; // "2 a pack" rather than "1 in 0.5"
  const changed = Math.abs(now - base) > base * 1e-4;
  const top = Math.min(1, Math.log(most / base) / SPAN);
  const pos = now > 0 ? Math.max(-1, Math.min(top, Math.log(now / base) / SPAN)) : -1;
  const set = (n: number) => onChange(Math.min(most, n));
  return (
    <li className={changed ? "rp-rate on" : "rp-rate"}>
      <label htmlFor={id}>{label}</label>
      <Num
        label={many ? `${label}: cards per pack` : `${label}: one in how many packs`}
        prefix={many ? undefined : "1 in"}
        suffix={many ? "a pack" : "packs"}
        value={many ? trim(now) : now > 0 ? trim(1 / now) : "0"}
        min={many ? 0 : 0.01}
        max={many ? most : 1e6}
        onValue={(n) => set(many ? n : 1 / n)}
      />
      <input
        id={id}
        type="range"
        min={-100}
        max={Math.round(top * 100)}
        value={Math.round(pos * 100)}
        aria-valuetext={rateText(now)}
        style={{ ["--at" as string]: `${((pos + 1) / (top + 1)) * 100}%`, ["--us" as string]: `${(1 / (top + 1)) * 100}%` }}
        onChange={(e) => {
          const v = Number(e.target.value);
          // A little pull towards our own number, so it is easy to land back on it.
          if (Math.abs(v) <= 2) onChange(null);
          else set(base * Math.exp((v / 100) * SPAN));
        }}
      />
      <small>
        {trim(now * perBox)} per {unit}
        {changed && <button type="button" onClick={() => onChange(null)}>Ours: {rateText(base)}</button>}
      </small>
    </li>
  );
}

/** The "Edit values" button and its panel. The numbers start at ours; whatever is changed is this visitor's own and every
 *  figure that reads the same `edits` follows. */
export function EditValues({ src, product, edits, onChange, money, sign, source, className = "rp-btn", label = "Edit values", onOpen, disabled }: {
  src: RipSource;
  /** Which product the averages are written for. */
  product?: string;
  edits: Edits | null;
  onChange: (e: Edits | null) => void;
  money: (cents: number) => string;
  /** The currency sign in front of a typed price. */
  sign: string;
  /** Where our own odds come from, in a sentence. */
  source?: string;
  className?: string;
  label?: string;
  onOpen?: () => void;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const mine = edited(edits);
  const title = useId();
  return (
    <>
      <button type="button" className={`${className}${mine ? " on" : ""}`} disabled={disabled} aria-haspopup="dialog" onClick={() => { setOpen(true); onOpen?.(); requestAnimationFrame(() => box.current?.showModal()); }}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h7M15 6h2M3 14h2M10 14h7" /><circle cx="12.5" cy="6" r="2.2" /><circle cx="7.5" cy="14" r="2.2" /></svg>
        {mine ? "Your values" : label}
      </button>
      {open && (
        <dialog
          ref={box}
          className="rip rp-sheet"
          aria-labelledby={title}
          onClose={() => setOpen(false)}
          onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        >
          <Panel {...{ src, product, edits, onChange, money, sign, source, title }} close={() => box.current?.close()} />
        </dialog>
      )}
    </>
  );
}

function Panel({ src, product, edits, onChange, money, sign, source, title, close }: {
  src: RipSource; product?: string; edits: Edits | null; onChange: (e: Edits | null) => void; money: (c: number) => string; sign: string; source?: string; title: string; close: () => void;
}) {
  const p0 = src.products.find((p) => p.key === product) ?? src.products[0];
  const ours = useMemo(() => applied(src, null), [src]);
  const now = useMemo(() => applied(src, edits), [src, edits]);
  const p = now.products.find((x) => x.key === p0.key)!;
  const base = useMemo(() => copies(src.slots), [src]);
  const keys = useMemo(() => editable(src.slots), [src]);
  // A Collector Booster has forty kinds of card: the ones that carry the value first, the rest a tap away.
  const [every, setEvery] = useState(false);
  const top = useMemo(() => {
    if (keys.length <= MANY) return null;
    const v = (k: string) => base[k] * poolMean(src.pools[k], ours.floor);
    return new Set([...keys].sort((a, b) => v(b) - v(a)).slice(0, FEW));
  }, [keys, base, src, ours]);
  const some = keys.some((k) => edits?.odds?.[k] == null); // "Double" changes them all: no reason to list them all
  const have = useMemo(() => copies(now.slots), [now]);
  const avgOurs = packValue(src, ours.slots, ours.floor, 1) * p0.packs;
  const avg = packValue(src, now.slots, now.floor, now.sell) * p.packs;
  const mine = edited(edits);

  const put = (k: "odds" | "packs" | "price", key: string, v: number | null) => onChange(change(edits, k, key, v));
  const one = (k: "floor" | "sell", v: number | null) => {
    const n: Edits = { ...edits };
    if (v == null) delete n[k];
    else n[k] = v;
    onChange(edited(n) ? n : null);
  };
  /** Every hit at once: half, ours or double. */
  const all = (x: number) => {
    const n: Edits = { ...edits };
    if (x === 1) delete n.odds;
    else n.odds = Object.fromEntries(keys.map((k) => [k, Math.min(mostCopies(src.slots, k), base[k] * x)]));
    onChange(edited(n) ? n : null);
  };
  const isAll = (x: number) => keys.every((k) => Math.abs((edits?.odds?.[k] ?? base[k]) - Math.min(mostCopies(src.slots, k), base[k] * x)) < base[k] * 1e-4);
  const short = keys.some((k) => edits?.odds?.[k] != null && have[k] < edits.odds[k] * 0.995);

  return (
    <div className="rp-panel">
      <header>
        <h2 id={title}>Edit values</h2>
        <button type="button" className="rp-x" aria-label="Close" onClick={close}>×</button>
        <div className="rp-live" aria-live="polite">
          <span>Average {p.unit}, {now.floor > 0 ? `cards ${money(now.floor).replace(/\.00$/, "")}+` : "every card"}</span>
          <b>{money(Math.round(avg))}</b>
          <small>{mine ? `ours: ${money(Math.round(avgOurs))}` : "our values"}{p.price != null && `, ${p.unit} price ${money(p.price)}`}</small>
        </div>
      </header>
      <div className="rp-body">
        <section>
          <div className="rp-h"><h3>Pull odds</h3>
            <div className="rp-seg" role="group" aria-label="Change every hit at once">
              {([[0.5, "Half"], [1, "Ours"], [2, "Double"]] as const).map(([x, t]) => <button key={x} type="button" aria-pressed={isAll(x)} onClick={() => all(x)}>{t}</button>)}
            </div>
          </div>
          <ul className="rp-rates">
            {keys.filter((k) => !top || every || top.has(k) || (some && edits?.odds?.[k] != null)).map((k) => (
              <Rate key={k} label={src.pools[k]?.label ?? k} base={base[k]} now={edits?.odds?.[k] ?? base[k]} most={mostCopies(src.slots, k)} perBox={p.packs} unit={p.unit} onChange={(v) => put("odds", k, v)} />
            ))}
          </ul>
          {top && !every && <button type="button" className="rp-btn rp-all" onClick={() => setEvery(true)}>Show all {keys.length} odds</button>}
          {short && <p className="rp-note">Together these ask for more hits than a pack has room for, so we scaled them down to fit.</p>}
          <p className="rp-note">The card a slot holds most often fills whatever is left.{source ? ` ${source}` : ""}</p>
        </section>
        <section>
          <div className="rp-h"><h3>The {p.unit}</h3></div>
          <div className="rp-two">
            <div><span>Packs inside</span><Num label="Packs inside" min={1} max={400} value={String(p.packs)} onValue={(n) => put("packs", p.key, Math.round(n) === p0.packs ? null : Math.round(n))} /></div>
            <div><span>What you pay</span><Num label="What you pay" prefix={sign} max={1e7} value={p.price == null ? "" : (p.price / 100).toFixed(2).replace(/\.00$/, "")} onValue={(n) => put("price", p.key, Math.round(n * 100) === p0.price ? null : Math.round(n * 100))} /></div>
          </div>
        </section>
        <section>
          <div className="rp-h"><h3>What counts</h3></div>
          <div className="rp-line"><span>Smallest card worth counting</span>
            <div className="rp-seg" role="group" aria-label="Smallest card worth counting">
              {FLOORS.map((f) => <button key={f} type="button" aria-pressed={now.floor === f} onClick={() => one("floor", f === ours.floor ? null : f)}>{f ? `${money(f).replace(/\.00$/, "")}+` : "All"}</button>)}
            </div>
          </div>
          <div className="rp-line"><span>You would sell for</span>
            <div className="rp-seg" role="group" aria-label="Share of the market price you would sell for">
              {[1, 0.85, 0.7, 0.5].map((s) => <button key={s} type="button" aria-pressed={now.sell === s} onClick={() => one("sell", s === 1 ? null : s)}>{s * 100}%</button>)}
            </div>
          </div>
          <p className="rp-note">Of the market price. Selling fees and postage come out of what you get.</p>
        </section>
      </div>
      <footer>
        <button type="button" className="rp-btn" disabled={!mine} onClick={() => onChange(null)}>Back to our values</button>
        <button type="button" className="rp-btn rp-main" onClick={close}>Done</button>
      </footer>
    </div>
  );
}
