"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- one file on every site; a plain <a> also never prefetches (cost rules) */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { isGoldFile, money, pctText, viewOf, type GoldFile, type GoldRow, type ToolId } from "@/lib/gold-tools";
import { featureId, GOLD_TOOLS, TIER_NAME, toolById, type IconName, type Tier } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { FeatureIcon } from "./FeatureIcon";
import { planClick } from "./plan-adapter";
import "./show.css";

// THE PREMIUM DASHBOARD ANYONE CAN OPEN (owner, 2026-12-30: "a premium dashboard that even non-premium users can see ... all the cool
// features. Really nice logos or icons ... a really cool scroll animation ... just depicting all of the premium features").
// The scroll has one order (owner, 2026-12-30: "the scroll organisation is messy"): offer, show, plans, ways in without a plan, every
// feature by plan, questions. Show: six features under one heading, their list always in view, and one card that holds still while the
// scroll draws them in it. Board: every feature in its plan's group and, for the market tools, how many products it holds today. Every price and count is today's, from the same
// prepared file the tools read. No script or reduced motion: the same scenes, one under the other, already drawn.

const isHistory = (name: string) => /full price history/i.test(name);

/** The market's prepared file, asked for once the page has settled, so it never slows the first paint. */
export function useGoldFile(region: string | undefined, on: boolean): GoldFile | null {
  const [file, setFile] = useState<GoldFile | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const market = (region ?? document.documentElement.dataset.mk ?? "US").toUpperCase();
    const read = (m: string) => fetch(PLAN_SITE.dataUrl(m)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const go = () =>
      void read(market)
        .then((j) => (isGoldFile(j) || market === "US" ? j : read("US")))
        .then((j) => live && isGoldFile(j) && setFile(j));
    const t = setTimeout(go, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [region, on]);
  return file;
}

export function PremiumBoard({ file, region }: { file: GoldFile | null; region?: string }) {
  const counts = useMemo(() => new Map(file ? GOLD_TOOLS.filter((t) => t.tier === "gold" && t.id !== "store-match-up").map((t) => [t.id, viewOf(t.id, file, { limit: 1 }).total] as const) : []), [file]);
  const row = (key: string, name: string, line: string, icon: IconName, href: string, n?: number) => (
    <li key={key}>
      <a id={featureId(name)} className="pv-item" href={href} onClick={() => planClick(`premium-board:${key}`.slice(0, 40))}>
        <FeatureIcon name={icon} />
        <span className="pv-item-text"><b>{name}</b><span>{line}</span></span>
        {n ? <em>{n.toLocaleString("en-US")} today</em> : null}
      </a>
    </li>
  );
  const tools = (tier: Tier) => GOLD_TOOLS.filter((t) => t.tier === tier).map((t) => row(t.id, t.name, t.line, t.icon, PLAN_SITE.toolHref(t.id, region), counts.get(t.id as ToolId)));
  const group = (tier: Tier, note: string, rows: ReactNode) => (
    <div className={`pv-group is-${tier}`}>
      <h3>{TIER_NAME[tier]}</h3>
      <p>{note}</p>
      <ul>{rows}</ul>
    </div>
  );
  return (
    <section className="pv-board pv-part" id="features" aria-labelledby="pv-board-h">
      <h2 id="pv-board-h">Every feature, by plan</h2>
      <div className="pv-groups">
        {group("silver", "The everyday tools.", PLAN_SITE.silver.map((f) => row(f.name.toLowerCase(), f.name, f.line, f.icon, "#top-pricing")))}
        {group("gold", "Everything in Silver, plus these lists. Open any of them: the top 5 are free.", tools("gold"))}
        {group("diamond", "Everything in Gold, plus these for stores.", tools("diamond"))}
      </div>
    </section>
  );
}

/* ---- the scenes ---- */

const at = (i: number) => ({ "--i": i }) as CSSProperties;
function Pic({ r }: { r: GoldRow }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="pv-pic">{r.img && <img src={r.img} alt={r.name} width={36} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} />}</span>;
}
const Ghost = ({ n = 4 }: { n?: number }) => <div className="pv-ghosts">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;
const most = (rows: readonly GoldRow[], ok: (r: GoldRow) => boolean) => rows.filter((r) => ok(r) && r.stores >= 3).sort((a, b) => Number(!!b.img) - Number(!!a.img) || b.stores - a.stores);
function Rows({ rows, children }: { rows: GoldRow[]; children: (r: GoldRow) => ReactNode }) {
  return <ul className="pv-rows">{rows.map((r, i) => <li key={r.id} style={at(i)}><Pic r={r} /><span className="pv-name">{r.name}</span>{children(r)}</li>)}</ul>;
}

/** The product's own price line, `to` kept free under or over it for what the scene adds. */
function points(v: readonly number[]): [number, number][] {
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  return v.map((x, i) => [(i / (v.length - 1)) * 400, 20 + (1 - (x - lo) / span) * 130]);
}
const line = (p: [number, number][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

function Alerts({ f }: { f: GoldFile }) {
  const r = most(f.rows, (x) => x.spark.length >= 6 && Math.max(...x.spark) > x.now * 1.06 && x.spark[x.spark.length - 1] <= Math.min(...x.spark) * 1.03)[0] ?? most(f.rows, (x) => x.spark.length >= 4)[0];
  if (!r) return null;
  const p = points(r.spark);
  return (
    <div className="pv-chart">
      <div className="pv-head"><Pic r={r} /><span className="pv-name">{r.name}</span></div>
      <svg viewBox="0 0 400 170" preserveAspectRatio="none">
        <path className="pv-aim" d="M0 146H400" />
        <path className="pv-draw" d={line(p)} pathLength={1} />
      </svg>
      <div className="pv-mail"><FeatureIcon name="bell" /><span><b>It reached your price</b><small>{money(r.now, f.currency)} at the cheapest store today</small></span></div>
    </div>
  );
}
function History({ f }: { f: GoldFile }) {
  const r = most(f.rows, (x) => x.spark.length >= 8 && x.lo != null && x.hi != null && x.hi > x.lo * 1.1)[0];
  if (!r) return null;
  const p = points(r.spark);
  return (
    <div className="pv-chart is-history">
      <div className="pv-head"><Pic r={r} /><span className="pv-name">{r.name}</span></div>
      <div className="pv-window"><svg viewBox="0 0 400 170" preserveAspectRatio="none"><path className="pv-faint" d={line(p)} /></svg><svg className="pv-open" viewBox="0 0 400 170" preserveAspectRatio="none"><path d={line(p)} /></svg></div>
      <dl><div><dt>Now</dt><dd>{money(r.now, f.currency)}</dd></div><div><dt>Lowest</dt><dd>{money(r.lo!, f.currency)}</dd></div><div><dt>Highest</dt><dd>{money(r.hi!, f.currency)}</dd></div></dl>
    </div>
  );
}
function Movers({ f }: { f: GoldFile }) {
  const by = most(f.rows, (r) => r.p7 != null && Math.abs(r.p7) >= 1).sort((a, b) => Math.abs(b.p7!) - Math.abs(a.p7!));
  const rows = [...by.filter((r) => r.p7! > 0).slice(0, 3), ...by.filter((r) => r.p7! < 0).slice(0, 2)];
  if (rows.length < 3) return null;
  const top = Math.max(...rows.map((r) => Math.abs(r.p7!)));
  return <Rows rows={rows}>{(r) => <><span className="pv-bar"><i className={r.p7! > 0 ? "is-up" : "is-down"} style={{ width: `${Math.max(8, (Math.abs(r.p7!) / top) * 100)}%` }} /></span><b className={r.p7! > 0 ? "is-up" : "is-down"}>{pctText(r.p7)}</b></>}</Rows>;
}
function Selling({ f }: { f: GoldFile }) {
  const rows = f.rows.filter((r) => r.s14 >= 4 && r.s14 - r.stores >= 2 && r.stores <= r.s14 * 0.75).sort((a, b) => b.s14 - b.stores - (a.s14 - a.stores)).slice(0, 4);
  if (rows.length < 2) return null;
  return (
    <Rows rows={rows}>{(r) => {
      const dots = Math.min(12, r.s14);
      const left = Math.max(1, Math.round((r.stores / r.s14) * dots));
      return <><span className="pv-dots">{Array.from({ length: dots }, (_, k) => <i key={k} className={k >= left ? "is-gone" : undefined} />)}</span><b>{r.stores} of {r.s14}</b></>;
    }}</Rows>
  );
}
function Gaps({ f }: { f: GoldFile }) {
  const rows = most(f.rows, (r) => r.med != null && r.stores >= 4 && r.now <= r.med * 0.85 && r.now >= r.med * 0.55).slice(0, 4);
  if (rows.length < 2) return null;
  return <Rows rows={rows}>{(r) => <><span className="pv-slide" style={{ "--to": `${Math.round((r.now / r.med!) * 100)}%` } as CSSProperties}><i className="is-mid" /><i className="is-now" /></span><b>{money(r.now, f.currency)}<small>middle store {money(r.med!, f.currency)}</small></b></>}</Rows>;
}
function Floor({ f }: { f: GoldFile }) {
  const rows = most(f.rows, (r) => r.lo != null && r.hi != null && r.hi > r.lo * 1.08 && r.now <= r.lo * 1.03).slice(0, 4);
  if (rows.length < 2) return null;
  return <Rows rows={rows}>{(r) => <><span className="pv-slide is-floor" style={{ "--to": `${Math.round(Math.max(0, (r.now - r.lo!) / (r.hi! - r.lo!)) * 100)}%` } as CSSProperties}><i className="is-now" /></span><b>{money(r.now, f.currency)}<small>was up to {money(r.hi!, f.currency)}</small></b></>}</Rows>;
}

interface Scene { id: string; icon: IconName; tier: Tier; name: string; title: string; text: string; tool?: ToolId; draw: (p: { f: GoldFile }) => ReactNode }
const ALL: Scene[] = [
  { id: "alerts", icon: "bell", tier: "silver", name: "Price Alerts", title: "Name your price. We watch it.", text: "Set a price on anything. The day a store goes under it, you get one email.", draw: Alerts },
  { id: "history", icon: "chart", tier: "silver", name: "Full Price History", title: "See if it is really cheap.", text: "Free shows the last 7 days. Premium opens every price we have on record.", draw: History },
  { id: "movers", icon: "bars", tier: "gold", name: "Movers Board", title: "Know what moved this week.", text: "Every price that went up or down, over a day, a week or a month.", tool: "movers", draw: Movers },
  { id: "stock", icon: "box", tier: "gold", name: "Vanishing Stock", title: "See it selling out.", text: "How many stores still have it, against two weeks ago. Stock usually goes before the price does.", tool: "vanishing-stock", draw: Selling },
  { id: "gaps", icon: "gap", tier: "gold", name: "Price Gaps", title: "Find the one cheap store.", text: "One store well below all the others, on one list, every day.", tool: "price-gaps", draw: Gaps },
  { id: "floor", icon: "floor", tier: "gold", name: "Floor Finder", title: "Catch the lowest price yet.", text: "Products at or near the lowest price we have recorded.", tool: "floor-finder", draw: Floor },
];
/** Only what this site's plans really have. */
export const scenesHere = (): Scene[] => ALL.filter((s) => s.tool || (s.id === "alerts" ? PLAN_SITE.silver.some((x) => x.icon === "bell") : PLAN_SITE.silver.some((x) => isHistory(x.name))));

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => { const x = clamp(n); return x * x * (3 - 2 * x); };

export function PremiumShow({ file, region }: { file: GoldFile | null; region?: string }) {
  // Once today's rows are in, a feature with nothing to show today is left out. The scroll keeps its length, so nothing under it moves.
  const all = useMemo(scenesHere, []);
  const scenes = useMemo(() => all.filter((s) => !file || s.draw({ f: file }) !== null), [all, file]);
  const track = useRef<HTMLElement>(null);
  const [live, setLive] = useState(false);
  const [on, setOn] = useState(0);

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setLive(!calm.matches && innerHeight >= 620);
    set();
    calm.addEventListener("change", set);
    return () => calm.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const parts = [...el.querySelectorAll<HTMLElement>("[data-scene]")];
    if (!live) {
      parts.forEach((p) => p.removeAttribute("style"));
      return;
    }
    const n = parts.length;
    const stage = el.firstElementChild as HTMLElement;
    let now = -1;
    let frame = 0;
    // A header that stays on screen is taken off the stage's height, and the stage holds in the middle of what is left.
    const bar = document.querySelector<HTMLElement>("header");
    const fit = () => el.style.setProperty("--pv-top", `${bar && /sticky|fixed/.test(getComputedStyle(bar).position) ? Math.round(bar.offsetHeight) : 0}px`);
    const aim = () => {
      const box = el.getBoundingClientRect();
      return clamp((parseFloat(getComputedStyle(stage).top) - box.top) / Math.max(1, box.height - stage.offsetHeight)) * n;
    };
    const paint = () => {
      parts.forEach((p, i) => {
        const inn = i === 0 ? 1 : ease((now - i + 0.03) / 0.17);
        const out = i === n - 1 ? 0 : ease((now - i - 1 + 0.14) / 0.17);
        const seen = inn * (1 - out);
        p.style.setProperty("--o", seen.toFixed(3));
        p.style.setProperty("--y", `${((1 - inn) * 20 - out * 20).toFixed(1)}px`);
        p.style.setProperty("--b", `${((1 - seen) * 8).toFixed(1)}px`);
        p.style.setProperty("--t", ease((now - i + 0.05) / 0.68).toFixed(3));
        p.style.visibility = seen < 0.01 ? "hidden" : "visible";
      });
      setOn(Math.min(n - 1, Math.floor(now + 0.001)));
    };
    // The drawing follows the page a little behind it, so a wheel's jumps read as one movement.
    const step = () => {
      const to = aim();
      now = now < 0 || Math.abs(to - now) < 0.002 ? to : now + (to - now) * 0.16;
      paint();
      frame = now === to ? 0 : requestAnimationFrame(step);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    const size = () => { fit(); wake(); };
    fit();
    step();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", wake);
      removeEventListener("resize", size);
    };
  }, [live, scenes.length]);

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const stage = el.firstElementChild as HTMLElement;
    scrollTo({ top: scrollY + box.top - parseFloat(getComputedStyle(stage).top) + ((i + 0.72) / scenes.length) * (box.height - stage.offsetHeight), behavior: "smooth" });
  };

  if (!scenes.length) return null;
  return (
    <section ref={track} className={`pv-show pv-part${live ? " is-live" : ""}`} style={{ "--n": all.length } as CSSProperties} aria-labelledby="pv-show-h" data-premium-show>
      <div className="pv-stage">
        <h2 id="pv-show-h">What Premium does</h2>
        <div className="pv-body">
          {live && (
            <nav className="pv-steps" aria-label="Features">
              {scenes.map((s, i) => (
                <button key={s.id} type="button" className={i > 0 && scenes[i - 1]!.tier !== s.tier ? "is-first" : undefined} aria-current={i === on || undefined} aria-label={s.name} onClick={() => goTo(i)}>
                  <i /><FeatureIcon name={s.icon} /><span>{s.name}</span><small className={`is-${s.tier}`}>{TIER_NAME[s.tier]}</small>
                </button>
              ))}
            </nav>
          )}
          <div className="pv-scenes">
            {scenes.map((s) => (
              <article key={s.id} data-scene={s.id}>
                <div className="pv-copy">
                  <p className="pv-in"><b>{s.name}</b><span className={`pv-tier is-${s.tier}`}>{TIER_NAME[s.tier]}</span></p>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
                <div className="pv-screen" aria-hidden="true">{file ? s.draw({ f: file }) : <Ghost />}</div>
                {s.tool && <a className="pv-see" href={PLAN_SITE.toolHref(s.tool, region)}>See today&rsquo;s {toolById(s.tool)!.name}</a>}
              </article>
            ))}
          </div>
        </div>
        {live && <a className="pv-skip" href="#top-pricing">Skip to the plans</a>}
      </div>
    </section>
  );
}
