import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getCountry } from "@/lib/get-country";
import { COUNTRIES } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getRiftWrapped } from "@/lib/wrapped-server";
import { hasWrapped, wrappedModel, wrappedPhase, WRAPPED_YEAR, type WrappedModel } from "@/lib/wrapped-card";
import { WrappedView, type WrappedState } from "@/components/WrappedView";

// COLLECTOR 2026 WRAPPED (owner, 2026-12-14; lib/wrapped-card.ts). A member's own year from their binder, drawn in their
// browser. Personal and per request: dynamic, noindex, and it reads only the signed-in member's rows (lib/wrapped-server.ts).
// Signed out it is the landing page a shared Wrapped links to. Outside 18 Dec to 5 Jan it says so; it never 404s.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Your ${WRAPPED_YEAR} collector Wrapped`,
  description: `Your ${WRAPPED_YEAR} in Riftbound, in one picture: what your binder is worth, your top card, your favourite set and the packs you opened.`,
  robots: { index: false, follow: false },
};

const PATH = "/portfolio/wrapped";
const ACCENT = "#34d17e";

export default async function WrappedPage() {
  const user = await getCurrentUser();
  // Admins see it early, to check it before 18 Dec (no ?preview param: a page that reads its query string under the binder's
  // loading.tsx fails the AdSense soft-404 fence).
  const phase = wrappedPhase(Date.now(), !!user?.isAdmin);
  let state: WrappedState = phase === "soon" ? "soon" : phase === "closed" ? "closed" : user ? "ready" : "guest";
  let model: WrappedModel | null = null;
  if (state === "ready" && user) {
    const country = getCountry();
    const currency = COUNTRIES[country].currency;
    const stats = await getRiftWrapped(user.id, country, currency);
    if (!stats) state = "error";
    else if (!hasWrapped(stats)) state = "empty";
    else model = wrappedModel({ site: SITE_NAME, host: new URL(SITE_URL).host, accent: ACCENT, stats, money: (c) => formatMoney(c, currency) });
  }
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-white">Your {WRAPPED_YEAR} collector Wrapped</h1>
        <p className="mt-1 text-sm text-slate-400">Your Riftbound year in one picture, made from your own binder. Share it to your story, Discord or Reddit.</p>
      </div>
      <InlineAds at="top" pageType="portfolio-wrapped" />
      <WrappedView state={state} model={model} path={PATH} binderHref="/portfolio" signInHref={`/login?src=wrapped&next=${encodeURIComponent(PATH)}`} />
    </div>
  );
}
