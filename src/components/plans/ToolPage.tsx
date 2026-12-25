"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PREVIEW_ROWS, isGoldFile, viewOf, type GoldFile, type GoldKind, type ToolView } from "@/lib/gold-tools";
import { GOLD_TOOLS, TIER_NAME, has, toolById, type GoldTool } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { LockGlyph, Medal, PlanIcon, Spark } from "./PlanArt";
import { planClick, track, usePlan } from "./plan-adapter";
import "./plans.css";

// ONE GOLD OR DIAMOND TOOL. The server sends the first rows only (previewOf); a member's browser then loads the market's one
// prepared file and works every filter out by itself, so a filter never costs a request. The full list is not in a visitor's page.

const TONE = { up: "is-up", down: "is-down", warn: "is-warn", plain: "", mute: "is-mute" } as const;

export function ToolRows({ view, region, blurFrom = Infinity }: { view: ToolView; region?: string; blurFrom?: number }) {
  return (
    <table className="pl-rows">
      <thead>
        <tr>
          <th scope="col">Product</th>
          {view.cols.map((c) => <th key={c} scope="col">{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {view.rows.map((r, i) => (
          <tr key={r.key} className={i >= blurFrom ? "is-blur" : undefined} aria-hidden={i >= blurFrom || undefined}>
            <td>
              <a href={r.href ? PLAN_SITE.itemHref(r.href, region) : undefined} tabIndex={i >= blurFrom ? -1 : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="pl-pic">{r.img && <img src={r.img} alt={r.title} width={34} height={46} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} />}</span>
                <span className="pl-name"><b>{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
                {r.spark && <Spark v={r.spark} />}
              </a>
            </td>
            {r.cells.map((c, k) => (
              <td key={k} data-col={view.cols[k]} className={c.tone ? TONE[c.tone] : undefined}>
                {c.v}
                {c.meter != null && <i className="pl-meter" aria-hidden="true"><i style={{ width: `${c.meter}%` }} /></i>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Pills = <T extends string | number>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[] }) => (
  <div className="pl-pills" role="group" aria-label={label}>
    {options.map(([v, text]) => (
      <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => set(v)}>{text}</button>
    ))}
  </div>
);

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function ToolPage({
  id,
  market,
  marketLabel,
  preview,
  through,
  region,
  switcher,
}: {
  id: GoldTool["id"];
  market: string;
  marketLabel: string;
  preview: ToolView | null;
  through: string | null;
  region?: string;
  switcher?: ReactNode;
}) {
  const tool = toolById(id)!;
  const plan = usePlan();
  const open = has(plan.level, tool.tier);
  const [file, setFile] = useState<GoldFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [dir, setDir] = useState<"up" | "down">("up");
  const [kind, setKind] = useState<GoldKind | "">("");
  const [set, setSet] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const tabs = useRef<HTMLElement>(null);

  useEffect(() => {
    track("premium_tool_view", { tool: id, market });
    const on = tabs.current?.querySelector<HTMLElement>("[aria-current]");
    if (on && tabs.current) tabs.current.scrollLeft = on.offsetLeft - tabs.current.offsetLeft - 16;
  }, [id, market]);

  // The store a Diamond member picked on their dashboard (MemberHome STORE_KEY).
  useEffect(() => {
    if (id !== "store-report" && id !== "stock-gaps") return;
    try {
      setA(localStorage.getItem("pl-my-store") ?? "");
    } catch {
      /* private mode */
    }
  }, [id]);

  useEffect(() => {
    if (!open) return;
    let off = false;
    setFailed(false);
    fetch(PLAN_SITE.dataUrl(market))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (off) return;
        if (isGoldFile(j)) setFile(j);
        else setFailed(true);
      })
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
    };
  }, [open, market]);

  const view = useMemo(
    () => (open && file ? viewOf(id, file, { days, dir, kind: kind || undefined, set: set || undefined, a: a || undefined, b: b || undefined, limit: 200 }) : preview),
    [open, file, id, days, dir, kind, set, a, b, preview],
  );
  const live = open && !!file;
  const sets = useMemo(() => (file ? [...new Set(file.rows.map((r) => r.set).filter((s): s is string => !!s))].sort() : []), [file]);
  const names = useMemo(() => (file ? file.stores.map((s) => s.name).sort((x, y) => x.localeCompare(y)) : []), [file]);
  const storeTool = id === "store-match-up" || id === "store-report" || id === "stock-gaps";
  const siblings = GOLD_TOOLS.filter((t) => t.tier === tool.tier);
  const buy = `${PLAN_SITE.plansHref}?plan=${tool.tier}`;

  function csv() {
    if (!view) return;
    const text = [["Product", "Set", ...view.cols], ...view.rows.map((r) => [r.title, r.sub ?? "", ...r.cells.map((c) => c.v)])].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: "text/csv" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = `${PLAN_SITE.key}-${id}-${market.toLowerCase()}-${file?.through ?? ""}.csv`;
    el.click();
    URL.revokeObjectURL(url);
    track("premium_tool_csv", { tool: id });
  }

  return (
    <div className="pl pl-tool">
      <header className="pl-tool-top">
        <h1><i className={`pl-chip is-${tool.tier}`}><PlanIcon name={tool.icon} size={22} /></i>{tool.name}</h1>
        <nav ref={tabs} aria-label={`${TIER_NAME[tool.tier]} tools`}>
          {siblings.map((t) => (
            <a key={t.id} href={`${PLAN_SITE.toolHref(t.id, region)}${region ? "" : `?market=${market}`}`} aria-current={t.id === id ? "page" : undefined}>{t.name}</a>
          ))}
        </nav>
        <p>{tool.intro}</p>
        <div className="pl-meta">
          {switcher}
          <span>{marketLabel} · independent stores{through ? ` · ${new Date(`${through}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}` : ""}</span>
        </div>
      </header>

      {live && (
        <div className="pl-filters">
          {id === "movers" && (
            <>
              <Pills label="Period" value={days} set={setDays} options={[[1, "1 day"], [7, "7 days"], [30, "30 days"]] as const} />
              <Pills label="Direction" value={dir} set={setDir} options={[["up", "Up"], ["down", "Down"]] as const} />
            </>
          )}
          {storeTool && (
            <label>{id === "store-match-up" ? "First store" : "Your store"}
              <select value={a} onChange={(e) => setA(e.target.value)}>
                <option value="">{file.stores[0]?.name ?? "Pick a store"}</option>
                {names.filter((n) => n !== file.stores[0]?.name).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          )}
          {id === "store-match-up" && (
            <label>Second store
              <select value={b} onChange={(e) => setB(e.target.value)}>
                <option value="">{file.stores.find((s) => s.name !== (a || file.stores[0]?.name))?.name ?? "Pick a store"}</option>
                {names.filter((n) => n !== (a || file.stores[0]?.name)).map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
          )}
          {PLAN_SITE.kinds.length > 1 && <Pills label="Type" value={kind} set={setKind} options={[["", "All"], ["single", "Singles"], ["sealed", "Sealed"]] as const} />}
          {id !== "set-heat" && sets.length > 1 && (
            <label>Set
              <select value={set} onChange={(e) => setSet(e.target.value)}>
                <option value="">All sets</option>
                {sets.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="pl-csv" onClick={csv}>Download CSV</button>
        </div>
      )}

      {live && view?.stats && (
        <dl className="pl-stats">
          {view.stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd className={"tone" in s && s.tone ? TONE[s.tone as keyof typeof TONE] : undefined}>{s.v}</dd></div>)}
        </dl>
      )}

      {!view || view.rows.length === 0 ? (
        <p className="pl-empty">Nothing matches in {marketLabel} today. The list is worked out again after every price update.</p>
      ) : (
        <div className={`pl-board ${live || open ? "" : "is-locked"}`}>
          <ToolRows view={view} region={region} />
          {plan.ready && !open && (
            <div className="pl-lock">
              <a href={buy} className="pl-unlock" onClick={() => { planClick(`gate:${id}`); track("premium_locked_click", { feature: id }); }}>
                <LockGlyph />See {view.total > PREVIEW_ROWS ? `all ${view.total}` : "the full tool"} with {TIER_NAME[tool.tier]}
              </a>
            </div>
          )}
        </div>
      )}
      {live && view && view.total > view.rows.length && <p className="pl-empty">Showing the first {view.rows.length} of {view.total}. Narrow it down with a set or type.</p>}
      {open && failed && <p className="pl-error" role="alert">The full list didn&rsquo;t load. Refresh the page to try again.</p>}

      <details className="pl-how"><summary>How this is worked out</summary><p>{tool.how}</p><p>Independent stores&rsquo; public prices only, before postage. Not financial advice.</p></details>

      <nav className="pl-more" aria-label="More tools">
        {GOLD_TOOLS.filter((t) => t.id !== id).slice(0, 6).map((t) => (
          <a key={t.id} href={PLAN_SITE.toolHref(t.id, region)} className={`pl-tile is-${t.tier}`}>
            <i><PlanIcon name={t.icon} /></i>
            <span><b>{t.name}</b><small>{t.line}</small></span>
          </a>
        ))}
        <a href={PLAN_SITE.plansHref} className="pl-tile is-plans"><Medal tier="gold" size={32} uid="more" /><span><b>See Premium plans</b><small>Bronze, Silver, Gold and Diamond</small></span></a>
      </nav>
    </div>
  );
}
