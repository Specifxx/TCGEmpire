"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- one file on every site; a plain <a> also never prefetches (cost rules) */

import { PLAN_SITE } from "@/lib/plan-config";
import type { IconName } from "@/lib/plans";
import { FeatureIcon } from "./FeatureIcon";
import { planClick, usePlan } from "./plan-adapter";
import "./plans.css";
import "./show.css";

// PREMIUM, SAID WHERE IT HELPS (owner, 2026-12-30: "we need a couple more promotions"; "there's a lot of information lacking with
// premium"). Two pieces, neither a pop-up, both gone for a member. PremiumLine is one quiet line under a list a paid tool goes further
// than. AlertsIntro is what a signed-out visitor meets on the price alerts page: what alerts do, what is free, and both ways in.

const LINES = {
  deals: { icon: "gap", bold: "Price Gaps", text: "lists every product one store sells well under all the others.", href: "price-gaps", go: "See the top 5 free" },
  movers: { icon: "bars", bold: "Movers Board", text: "has every price that moved at the stores, by day, week or month.", href: "movers", go: "See the top 5 free" },
  item: { icon: "gap", bold: "Price Gaps", text: "shows what one store is selling well under every other store today.", href: "price-gaps", go: "See the top 5 free" },
} satisfies Record<string, { icon: IconName; bold: string; text: string; href: string; go: string }>;

export function PremiumLine({ at, region }: { at: keyof typeof LINES; region?: string }) {
  const { level } = usePlan();
  if (level) return null;
  const l = LINES[at];
  return (
    <aside className="pl pv-promo" data-premium-line={at} aria-label="Premium">
      <FeatureIcon name={l.icon} />
      <span><b>{l.bold}</b> {l.text}</span>
      <a href={l.href ? PLAN_SITE.toolHref(l.href, region) : PLAN_SITE.plansHref} onClick={() => planClick(`line:${at}`)}>{l.go}</a>
    </aside>
  );
}

export function AlertsIntro({ signInHref, free = 25, paid = "200" }: { signInHref: string; free?: number; paid?: string }) {
  return (
    <section className="pl pv-intro" data-alerts-intro>
      <h2>Name your price. We email you when a store drops to it.</h2>
      <p>On any product page, press &ldquo;Email me when the price drops&rdquo;. Every alert you set is kept here.</p>
      <ul>
        <li><FeatureIcon name="bell" /><span><b>Price alerts</b><small>{free} at a time are free. With Silver it is {paid}.</small></span></li>
        <li><FeatureIcon name="box" /><span><b>Back in stock</b><small>One email when something sold out can be bought again.</small></span></li>
        <li><FeatureIcon name="eye" /><span><b>One list, every device</b><small>Each alert beside the lowest price today.</small></span></li>
      </ul>
      <div className="pv-intro-go">
        <a className="pl-btn is-solid" href={signInHref}>Sign in to see your alerts</a>
        <a className="pl-btn" href={PLAN_SITE.plansHref} onClick={() => planClick("alerts-intro")}>Try Premium free for 7 days</a>
      </div>
    </section>
  );
}
