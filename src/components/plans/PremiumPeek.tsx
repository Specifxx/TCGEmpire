"use client";

import { useState } from "react";
import type { ToolId, ToolView } from "@/lib/gold-tools";
import { GOLD_PRICE, has, perMonth, toolById, usd } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { LockGlyph, PlanIcon } from "./PlanArt";
import { ToolRows } from "./ToolPage";
import { planClick, track, usePlan } from "./plan-adapter";
import "./plans.css";

// THE HOME PAGE'S LOOK INSIDE PREMIUM (owner, 2026-12-25: "features that are like locked behind an opacity screen on the homepage,
// so people can see what are the premium features"). Three tabs, real rows from today's file, the first two readable and the rest
// blurred. A Gold member sees the same rows clear. The server hands in at most five rows a tool.
export function PremiumPeek({ views, region }: { views: { id: ToolId; view: ToolView }[]; region?: string }) {
  const plan = usePlan();
  const [on, setOn] = useState(0);
  const good = views.filter((v) => v.view.rows.length >= 3);
  if (!good.length) return null;
  const { id, view } = good[Math.min(on, good.length - 1)];
  const tool = toolById(id)!;
  const open = has(plan.level, tool.tier);
  const href = PLAN_SITE.toolHref(id, region);
  return (
    <section className="pl pl-peek" aria-labelledby="pl-peek-h" data-premium-peek>
      <div className="pl-peek-in">
        <header>
          <h2 id="pl-peek-h">See what&rsquo;s moving before you buy</h2>
          <p>Today&rsquo;s real numbers from independent stores.</p>
        </header>
        <div className="pl-peek-tabs" role="group" aria-label="Premium tools">
          {good.map((v, i) => {
            const t = toolById(v.id)!;
            return (
              <button key={v.id} type="button" aria-pressed={v.id === id} onClick={() => { setOn(i); track("premium_peek_tab", { tool: v.id }); }}>
                <PlanIcon name={t.icon} size={17} />{t.name}
              </button>
            );
          })}
        </div>
        <div className={`pl-board ${open ? "" : "is-peek"}`}>
          <ToolRows view={view} region={region} blurFrom={open ? Infinity : 2} />
          {!open && (
            <div className="pl-lock">
              <a href={PLAN_SITE.plansHref} className="pl-unlock" onClick={() => { planClick("nav:home"); track("premium_locked_click", { feature: `home-${id}` }); }}>
                <LockGlyph />See Premium plans
              </a>
              <small>{tool.name} is part of Gold, from {usd(perMonth(GOLD_PRICE))} a month billed yearly</small>
            </div>
          )}
        </div>
        <a className="pl-peek-all" href={href}>Open {tool.name}</a>
      </div>
    </section>
  );
}
