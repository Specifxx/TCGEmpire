"use client";

import type { ToolId, ToolView } from "@/lib/gold-tools";
import { TIER_NAME, has, toolById } from "@/lib/plans";
import { PLAN_SITE } from "@/lib/plan-config";
import { ToolRows } from "./ToolPage";
import { planClick, track, usePlan } from "./plan-adapter";
import "./plans.css";

// THE HOME PAGE'S LOOK INSIDE PREMIUM (owner, 2026-12-25: "features that are like locked behind an opacity screen on the homepage,
// so people can see what are the premium features"; 2026-12-28: "more subtle"). One small board from today's file: the first two
// rows readable, the next two faded, one plain button. A Gold member sees the same rows clear.
const ROWS = 4;
export function PremiumPeek({ views, region }: { views: { id: ToolId; view: ToolView }[]; region?: string }) {
  const plan = usePlan();
  const first = views.find((v) => v.view.rows.length >= 3);
  if (!first) return null;
  const { id } = first;
  const view = { ...first.view, rows: first.view.rows.slice(0, ROWS) };
  const tool = toolById(id)!;
  const open = has(plan.level, tool.tier);
  const href = PLAN_SITE.toolHref(id, region);
  return (
    <section className="pl pl-peek" aria-labelledby="pl-peek-h" data-premium-peek>
      <div className="pl-peek-top">
        <h2 id="pl-peek-h">{tool.name}</h2>
        <p>{tool.line}</p>
      </div>
      <div className="pl-board">
        <ToolRows view={view} region={region} blurFrom={open ? Infinity : 2} />
        {!open && (
          <div className="pl-lock">
            <a href={PLAN_SITE.plansHref} className="pl-unlock" onClick={() => { planClick("nav:home"); track("premium_locked_click", { feature: `home-${id}` }); }}>See it all with {TIER_NAME[tool.tier]}</a>
          </div>
        )}
      </div>
      {open && <a className="pl-text" href={href}>Open {tool.name}</a>}
    </section>
  );
}
