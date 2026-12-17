import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { stripeEnabled } from "@/lib/stripe";
import { DATA_PLANS } from "@/lib/data-api/plans";
import { dataRevenue, type DataRevenue } from "@/lib/data-api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "TCG Prices Data", robots: { index: false, follow: false } };

const usd = (c: number) => `US$${(c / 100).toFixed(2)}`;

// The one-month test's scoreboard (owner, 2026-12-17; go/no-go read 17 Jan 2027): paying customers, MRR, report sales and
// checkout conversion, straight from Stripe. API calls and sign-ups for the free tier are on tcgprices.app's Vercel
// analytics (events data_api_call, data_free_key, data_checkout_start).
export default async function DataApiAdmin({ searchParams }: { searchParams: { key?: string } }) {
  const token = process.env.ADMIN_TOKEN;
  const keyOk = !!token && searchParams.key === token;
  const me = await getCurrentUser();
  if (!(keyOk || me?.isAdmin)) notFound();

  let r: DataRevenue | null = null;
  let error = false;
  if (stripeEnabled()) {
    try {
      r = await dataRevenue();
    } catch (e) {
      console.error("admin data-api:", e);
      error = true;
    }
  }
  const go = r ? r.active.analyst + r.active.pro + r.reportsSold : 0;
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">TCG Prices Data</h1>
      <p className="mt-1 text-sm text-muted">One-month test, 17 Dec 2026 to 17 Jan 2027. Go needs paying customers; none by the read means shut it down.</p>
      {!stripeEnabled() && <p className="mt-4">Stripe is not configured.</p>}
      {error && <p className="mt-4 text-red-600">Could not read Stripe.</p>}
      {r && (
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Paying customers + report buyers", String(go)],
            ["MRR", usd(r.mrrCents)],
            [`${DATA_PLANS.analyst.name} active`, String(r.active.analyst)],
            [`${DATA_PLANS.pro.name} active`, String(r.active.pro)],
            ["Reports sold", `${r.reportsSold} (${usd(r.reportCents)})`],
            ["Checkouts paid / started", `${r.checkoutsPaid} / ${r.checkoutsStarted}`],
            ["Subscribed since start", String(r.everSubscribed)],
            ["Cancelled", String(r.canceled)],
          ].map(([k, v]) => (
            <div key={k} className="rounded border p-3">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-lg font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </main>
  );
}
