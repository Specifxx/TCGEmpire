"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- one file on every site; a plain <a> also never prefetches (cost rules) */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isGoldFile, viewOf, type GoldFile, type ToolId } from "@/lib/gold-tools";
import { GOLD_TOOLS, TIER_NAME, has, toolById, type PlanLevel } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { HeroArt, Medal, PlanIcon } from "./PlanArt";
import { ToolRows } from "./ToolPage";
import { keepPlan, openBilling, signOut, track, useMemberInfo, useMyWatches, type MemberInfo } from "./plan-adapter";
import "./plans.css";
import "./member.css";

// THE MEMBER'S HOME (owner, 2026-12-25: "when they click premium, they immediately enter the dashboard, and then within the
// dashboard, they have the option to change the plan"). /premium for anyone with a plan: who they are and what they pay, today's
// market from the same prepared file the tools read, their own watches, every tool they have, and the plans to move between.
// Every figure is counted from the file or the member's account; a part with nothing to say is left out.

export interface HomeLink { href: string; label: string }

/** The store a Diamond member picked; the store tools open on it too. */
const STORE_KEY = "pl-my-store";
const ROWS = 5;
const BOARDS: Record<PlanLevel, ToolId[]> = {
  silver: ["movers", "vanishing-stock", "price-gaps"],
  gold: ["movers", "momentum", "vanishing-stock", "price-gaps", "floor-finder"],
  diamond: ["store-report", "stock-gaps", "movers", "vanishing-stock", "price-gaps"],
};

const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

/** One line on where the plan stands. Says "renews" only when the billing answer says so. */
export function planLine(m: MemberInfo): string {
  const until = m.until ? day(m.until) : "";
  if (m.source === "lifetime") return "Yours for life, nothing renews";
  if (m.source === "pass") return m.until ? `Ends ${new Date(m.until).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true })}, never renews` : "Never renews";
  if (m.ending) return until ? `Ends ${until} unless you keep it` : "Set to end unless you keep it";
  const each = m.billing === "year" ? "Billed yearly" : m.billing === "month" ? "Billed monthly" : "";
  return [each, until && (m.billing ? `renews ${until}` : `Active until ${until}`)].filter(Boolean).join(" · ") || "Active";
}

function useGold(market: string): GoldFile | null {
  const [file, setFile] = useState<GoldFile | null>(null);
  useEffect(() => {
    let live = true;
    const read = (m: string) => fetch(PLAN_SITE.dataUrl(m)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    // A market with too few stores has no file: the US one stands in, and its own currency says so.
    void read(market)
      .then((j) => (isGoldFile(j) || market === "US" ? j : read("US")))
      .then((j) => live && isGoldFile(j) && setFile(j));
    return () => {
      live = false;
    };
  }, [market]);
  return file;
}

export function MemberHome({ member: given, photos, region, views, welcome = false, extra, plans }: {
  member?: MemberInfo | null;
  photos: { src: string; name: string }[];
  region?: string;
  /** The member's own pages; the first one holds their watches. */
  views: HomeLink[];
  welcome?: boolean;
  /** What only this site knows about the member. */
  extra?: ReactNode;
  /** The plans, opened by "Change plan". */
  plans: (member: MemberInfo) => ReactNode;
}) {
  const m = useMemberInfo(given);
  const [market, setMarket] = useState<string | null>(region ? region.toUpperCase() : null);
  useEffect(() => setMarket((region ?? document.documentElement.dataset.mk ?? "US").toUpperCase()), [region]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // The visitor's own clock and time zone, so it is written after the first paint.
  const [line, setLine] = useState("");
  useEffect(() => setLine(m ? planLine(m) : ""), [m]);

  const show = (scroll = true) => {
    setOpen(true);
    if (scroll) requestAnimationFrame(() => box.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  };
  // Links that ask for a plan (?plan=gold, #plans, #passes, #top-pricing) open the plans straight away.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("plan") || /^#(plans|passes|top-pricing)$/.test(location.hash)) show();
  }, []);

  if (!m) return null;
  const run = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    setNote(null);
    const e = await fn();
    if (e) setNote(e);
    setBusy(null);
  };

  return (
    <div className={`pl pl-home is-${m.level}`} data-member-home={m.level}>
      <section className="pl-you" aria-labelledby="pl-you-h">
        <HeroArt />
        <div className="pl-you-in">
          <Medal tier={m.level} size={72} uid="you" />
          <div className="pl-you-text">
            <p className="pl-you-kick">{welcome ? "Welcome aboard" : `${PLAN_SITE.name} Premium`}</p>
            <h1 id="pl-you-h">{m.source === "pass" ? `${TIER_NAME[m.level]} pass` : `${TIER_NAME[m.level]} member`}</h1>
            <p className="pl-you-line">{line}</p>
            {m.who && <p className="pl-you-who">{m.who}</p>}
          </div>
          <div className="pl-you-act">
            {m.ending && m.canKeep && <button type="button" className="is-main" disabled={!!busy} onClick={() => run("keep", keepPlan)}>{busy === "keep" ? "Keeping…" : `Keep ${TIER_NAME[m.level]}`}</button>}
            <button type="button" className={m.ending && m.canKeep ? undefined : "is-main"} aria-expanded={open} aria-controls="plans" onClick={() => { track("premium_change_plan", { level: m.level }); show(); }}>Change plan</button>
            {m.canManage && <button type="button" disabled={!!busy} onClick={() => run("billing", openBilling)}>{busy === "billing" ? "Opening…" : "Billing"}</button>}
          </div>
        </div>
        {photos.length > 0 && (
          <div className="pl-you-fan" aria-hidden="true">
            {photos.slice(0, 3).map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.src} src={p.src} alt={p.name} decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            ))}
          </div>
        )}
      </section>
      {note && <p className="pl-error" role="alert">{note}</p>}

      {market && <Today market={market} region={region} level={m.level} watchHref={views[0]?.href} onUpgrade={() => show()} />}
      {extra}
      <Tools level={m.level} region={region} onUpgrade={() => show()} />

      <div id="plans" ref={box} className="pl-change" hidden={!open}>{open && plans(m)}</div>
      <nav className="pl-home-foot" aria-label="Your account">
        {views.map((v) => <a key={v.href} href={v.href}>{v.label}</a>)}
        {!open && <button type="button" onClick={() => show()}>Change plan</button>}
        <button type="button" onClick={signOut}>Sign out</button>
      </nav>
    </div>
  );
}

/** Today's market beside the member's own watches: four counts, one board with a tab per tool. */
function Today({ market, region, level, watchHref, onUpgrade }: { market: string; region?: string; level: PlanLevel; watchHref?: string; onUpgrade: () => void }) {
  const file = useGold(market);
  const watches = useMyWatches();
  const [id, setId] = useState<ToolId>(BOARDS[level][0]);
  const [store, setStore] = useState("");
  useEffect(() => {
    try {
      setStore(localStorage.getItem(STORE_KEY) ?? "");
    } catch {
      /* private mode */
    }
  }, []);
  const boards = useMemo(() => (file ? BOARDS[level].map((t) => ({ id: t, view: viewOf(t, file, { limit: ROWS, a: store || undefined }) })) : []), [file, level, store]);
  const counts = useMemo(() => (file ? (["movers", "vanishing-stock", "floor-finder", "price-gaps"] as const).map((t) => ({ t, n: viewOf(t, file, { limit: 1 }).total })) : []), [file]);
  const LABEL: Partial<Record<ToolId, string>> = { movers: "Prices up this week", "vanishing-stock": "Selling out now", "floor-finder": "At their lowest price", "price-gaps": "Stores well below the rest" };
  const shown = boards.filter((b) => b.view.rows.length > 0);
  const on = shown.find((b) => b.id === id) ?? shown[0];
  const tool = on && toolById(on.id)!;
  const mine = !!tool && has(level, tool.tier);
  const isStore = level === "diamond" && !!on && (on.id === "store-report" || on.id === "stock-gaps");
  const stores = file?.stores.map((s) => s.name).sort((a, b) => a.localeCompare(b)) ?? [];

  return (
    <>
      <div className="pl-counts" aria-busy={!file || undefined}>
        {(file ? counts : [null, null, null, null]).map((c, i) =>
          c ? (
            <a key={c.t} href={PLAN_SITE.toolHref(c.t, region)}>
              <PlanIcon name={toolById(c.t)!.icon} size={22} />
              <b>{c.n.toLocaleString("en-US")}</b>
              <span>{LABEL[c.t]}</span>
            </a>
          ) : (
            <span key={i} className="pl-ghost" />
          ),
        )}
      </div>
      <div className="pl-day">
        <section className="pl-day-main" aria-labelledby="pl-day-h">
          <div className="pl-day-head">
            <h2 id="pl-day-h">Today&rsquo;s market</h2>
            {file && <small>{file.currency} · {new Date(`${file.through}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</small>}
          </div>
          {shown.length > 1 && (
            <div className="pl-peek-tabs" role="group" aria-label="Tools">
              {shown.map((b) => {
                const t = toolById(b.id)!;
                return <button key={b.id} type="button" aria-pressed={b.id === on?.id} onClick={() => { setId(b.id); track("premium_home_tab", { tool: b.id }); }}><PlanIcon name={t.icon} size={17} />{t.name}</button>;
              })}
            </div>
          )}
          {isStore && (
            <label className="pl-mystore">Your store
              <select
                value={store}
                onChange={(e) => {
                  setStore(e.target.value);
                  try {
                    localStorage.setItem(STORE_KEY, e.target.value);
                  } catch {
                    /* private mode */
                  }
                }}
              >
                <option value="">{file!.stores[0].name}</option>
                {stores.filter((n) => n !== file!.stores[0].name).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          )}
          {on && tool ? (
            <>
              <div className="pl-board"><ToolRows view={on.view} region={region} /></div>
              {mine || on.view.total <= ROWS ? (
                <a className="pl-peek-all" href={PLAN_SITE.toolHref(on.id, region)}>{on.view.total > ROWS ? `See all ${on.view.total}` : `Open ${tool.name}`}</a>
              ) : (
                <button type="button" className="pl-peek-all" onClick={() => { track("premium_locked_click", { feature: `member-${on.id}` }); onUpgrade(); }}>See all {on.view.total} with {TIER_NAME[tool.tier]}</button>
              )}
            </>
          ) : (
            <div className="pl-board pl-ghost is-tall">{file && <p className="pl-empty">No big moves in this market today.</p>}</div>
          )}
        </section>
        <section className="pl-day-side" aria-labelledby="pl-watch-h">
          <div className="pl-day-head">
            <h2 id="pl-watch-h">Your watches</h2>
            {watchHref && !!watches?.total && <a href={watchHref}>See all {watches.total}</a>}
          </div>
          {!watches ? (
            <div className="pl-ghost is-tall" />
          ) : watches.total === 0 ? (
            <div className="pl-none">
              <PlanIcon name="bell" size={30} />
              <b>Nothing watched yet</b>
              <p>Tap the bell on any product and we email you when it drops.</p>
              <a href="/">Find something to watch</a>
            </div>
          ) : (
            <ul>
              {watches.items.slice(0, 6).map((w) => (
                <li key={w.key}>
                  <a href={w.href ?? watchHref}>
                    <span><b>{w.name}</b>{w.note && <small className={w.hit ? "is-up" : undefined}>{w.note}</small>}</span>
                    {w.price && <strong>{w.price}</strong>}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/** Every tool the member has, then the one step up from here. */
function Tools({ level, region, onUpgrade }: { level: PlanLevel; region?: string; onUpgrade: () => void }) {
  const mine = GOLD_TOOLS.filter((t) => has(level, t.tier)).sort((a, b) => Number(b.tier === "diamond") - Number(a.tier === "diamond"));
  return (
    <section className="pl-mine" aria-labelledby="pl-mine-h">
      <h2 id="pl-mine-h">Your tools</h2>
      <div className="pl-tiles">
        {PLAN_SITE.silver.map((f) => (
          <a key={f.name} href={PLAN_SITE.itemHref(f.href, region)} className="pl-tile is-silver"><i><PlanIcon name={f.icon} /></i><span><b>{f.name}</b><small>{f.line}</small></span></a>
        ))}
        {mine.map((t) => (
          <a key={t.id} href={PLAN_SITE.toolHref(t.id, region)} className={`pl-tile is-${t.tier}`} onClick={() => track("premium_tool_open", { tool: t.id, from: "home" })}><i><PlanIcon name={t.icon} /></i><span><b>{t.name}</b><small>{t.line}</small></span></a>
        ))}
      </div>
      {level === "silver" && (
        <div className="pl-next">
          <Medal tier="gold" size={54} uid="next" />
          <div>
            <h3>Add the {GOLD_TOOLS.filter((t) => t.tier === "gold").length} Gold tools</h3>
            <p>See every price move, what is selling out and which store is far below the rest.</p>
          </div>
          <button type="button" className="pl-unlock" onClick={() => { track("premium_locked_click", { feature: "member-gold" }); onUpgrade(); }}>See Gold</button>
        </div>
      )}
    </section>
  );
}
