import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClicksView } from "@/components/admin/earnings/ClicksView";
import { EarningsNav, NavBody, NavLink, Skeleton } from "@/components/admin/earnings/EarningsNav";
import { OverviewView, loadOverview } from "@/components/admin/earnings/OverviewView";
import { ProfitView } from "@/components/admin/earnings/ProfitView";
import { SellingView } from "@/components/admin/earnings/SellingView";
import { SetupView } from "@/components/admin/earnings/SetupView";
import { SitesView } from "@/components/admin/earnings/SitesView";
import { VisitorsView } from "@/components/admin/earnings/VisitorsView";
import { SPLIT_CSS, type SplitKey } from "@/components/admin/earnings/split";
import type { EarningsCtx } from "@/components/admin/earnings/ui";
import { getCurrentUser } from "@/lib/auth";
import { dayIn, isRangeKey, type RangeKey } from "@/lib/earnings/core";
import { loadCosts } from "@/lib/earnings/costs";
import { VIEWS, isViewKey, type ViewKey } from "@/lib/earnings/overview";
import { EARNINGS_SINCE, loadEarnings } from "@/lib/earnings/sources";

export const dynamic = "force-dynamic";
// Visits read the stored copy (lib/earnings/stored.ts) in one query; only Refresh
// (or a source with no stored copy yet) waits on the reporting APIs.
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Earnings",
  robots: { index: false, follow: false },
};

// ONE EARNINGS DASHBOARD (2026-10-24, owner). DECISIONS.md "One earnings dashboard". Every source's earnings for today,
// 7, 30 and 90 days and all time, on its own and combined, then costs and profit. Every figure is read from the source's
// own reporting API (lib/earnings/sources.ts) or typed in under Setup; combined totals convert at the site's reference
// rates (lib/fx.ts), so they are a guide, not an accounting figure.
// Seven views (Daily profit joined 2026-12-27), split up since 2026-12-22 (owner: "tidy up our earnings dashboard and make it better especially one phone"; the
// analytics page is one of them, "so everything's like there"): each loads and draws only its own part (components/admin/earnings), so the first screen is short and quick on a phone.

const DISPLAY = ["AUD", "USD"] as const;

type Search = { key?: string; view?: string; range?: string; cur?: string; fresh?: string; split?: string };

export default async function EarningsPage({ searchParams }: { searchParams: Search }) {
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && searchParams.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) notFound();
  const adminKey = keyOk && !me?.isAdmin ? token! : null;
  const keyQ = adminKey ? `key=${encodeURIComponent(adminKey)}&` : "";

  const view: ViewKey = isViewKey(searchParams.view) ? searchParams.view : "overview";
  const range: RangeKey = isRangeKey(searchParams.range) ? searchParams.range : "30d";
  const display = (DISPLAY as readonly string[]).includes(String(searchParams.cur)) ? String(searchParams.cur) : "AUD"; // the owner's currency (2026-10-25)
  // Earnings open by source (owner, 2026-12-27); the clicks graph still opens by site.
  const split: SplitKey = searchParams.split === "source" || searchParams.split === "site" ? searchParams.split : view === "clicks" ? "site" : "source";
  const fresh = searchParams.fresh === "1";
  const frame: Frame = {
    today: dayIn(Date.now()),
    display,
    range,
    adminKey,
    href: (p) => {
      const v = p.view ?? view;
      return `/admin/earnings?${keyQ}${v === "overview" ? "" : `view=${v}&`}range=${p.range ?? range}&cur=${p.cur ?? display}${p.fresh ? "&fresh=1" : ""}`;
    },
    productsHref: `/admin/earnings/products?${keyQ}cur=${display}`,
  };
  const cur = (on: boolean) => `inline-flex min-h-10 items-center rounded-lg px-2.5 font-bold ${on ? "bg-ink-800 text-white" : "text-slate-400 hover:text-white"}`;
  const tab = (on: boolean) => `-mb-px flex min-h-11 flex-auto items-center justify-center border-b-2 px-0.5 text-[13px] font-bold sm:flex-none sm:px-5 sm:text-sm ${on ? "border-brand-400 text-white" : "border-transparent text-slate-400 hover:text-white"}`;

  // The header and tabs are sent before any figure is read (2026-12-22), so the page is never a blank wait.
  return (
    <div className="earn-split mx-auto max-w-5xl px-3 pb-10 pt-4 sm:px-4 sm:pt-8">
      <style dangerouslySetInnerHTML={{ __html: SPLIT_CSS }} />
      <EarningsNav>
        <div className="flex items-center justify-between gap-2">
          <h1 className="min-w-0 text-xl font-extrabold text-white sm:text-2xl">
            <Link href={`/admin${adminKey ? `?key=${encodeURIComponent(adminKey)}` : ""}`} prefetch={false} aria-label="Back to admin" className="mr-1 inline-flex min-h-10 items-center pr-1 text-slate-400 hover:text-white">
              ‹
            </Link>
            Earnings
          </h1>
          <div className="flex shrink-0 items-center gap-1 text-xs">
            {DISPLAY.map((c) => (
              <NavLink key={c} kind="cur" active={c === display} href={frame.href({ cur: c })} on={cur(true)} off={cur(false)}>
                {c}
              </NavLink>
            ))}
            <NavLink kind="fresh" href={frame.href({ fresh: true })} on="btn-ghost min-h-10 px-3 text-xs">
              Refresh
            </NavLink>
          </div>
        </div>

        <nav aria-label="Earnings views" className="mt-2 flex border-b border-ink-700">
          {VIEWS.map((v) => (
            <NavLink key={v.key} kind="view" active={v.key === view} href={frame.href({ view: v.key })} on={tab(true)} off={tab(false)}>
              {v.key === "profit" ? (
                <>
                  <span className="hidden sm:inline">Daily profit</span>
                  <span className="sm:hidden">Profit</span>
                </>
              ) : (
                v.label
              )}
            </NavLink>
          ))}
        </nav>

        <NavBody>
          <Suspense key={view} fallback={<Skeleton />}>
            {view === "visitors" ? <VisitorsView range={range} fresh={fresh} /> : <Figures frame={frame} view={view} split={split} fresh={fresh} />}
          </Suspense>
        </NavBody>
      </EarningsNav>
    </div>
  );
}

type Frame = Omit<EarningsCtx, "sources" | "live" | "costs">;

async function Figures({ frame, view, split, fresh }: { frame: Frame; view: ViewKey; split: SplitKey; fresh: boolean }) {
  const own = view === "overview" ? loadOverview(fresh) : null;
  const [sources, costs] = await Promise.all([loadEarnings(fresh), loadCosts(fresh), own]);
  const ctx: EarningsCtx = { ...frame, sources, costs, live: sources.filter((s) => s.status !== "not-configured" || s.days.length) };
  const oldest = Math.min(...sources.map((s) => s.fetchedAt));
  return (
    <>
      {view === "overview" && <OverviewView ctx={ctx} split={split} own={own!} />}
      {view === "profit" && <ProfitView ctx={ctx} />}
      {view === "sites" && <SitesView ctx={ctx} />}
      {view === "selling" && <SellingView ctx={ctx} />}
      {view === "clicks" && <ClicksView ctx={ctx} split={split} />}
      {view === "setup" && <SetupView ctx={ctx} />}
      <p className="mt-6 text-xs text-slate-500">
        Oldest network read {new Date(oldest).toLocaleString("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} Sydney. Days are Sydney days and all time is since {EARNINGS_SINCE}.
        Totals convert at the site&apos;s reference rates. Stripe is net of fees and refunds; TCGplayer and eBay include commissions still pending approval; AdSense is its own estimate.
      </p>
    </>
  );
}
