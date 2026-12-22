import { prisma } from "@/lib/db";
import { storeTraffic } from "@/lib/sister-ads/server";
import { COMPARE_COMMISSION_RATE, storeValue } from "@/lib/sister-ads/spotlight";

// /admin/earnings: what companies and stores paid us for ads (lib/sister-ads: weekly featured listings, Bronze/Silver/Gold
// packages, Store spotlights; owner, 2026-12-09: "all the earnings reflected on the earnings dashboard"). These payments are
// already inside the Stripe line above (net of Stripe's fee there); this panel only breaks them out, gross, in US$, by kind, so
// it is never added to the total twice. A charge counts once the owner approved it (the card is captured then); a held card,
// a rejected or a withdrawn order never counts. Free spotlight weeks are listed by count. One small bounded query.
export async function AdSalesPanel() {
  const rows = await prisma.sisterAd
    .findMany({
      where: { OR: [{ status: "approved", amountCents: { gt: 0 } }, { tier: "spotlight", status: "approved", amountCents: 0 }] },
      select: { tier: true, amountCents: true, startsAt: true, storeHost: true },
      orderBy: { startsAt: "desc" },
      take: 500,
    })
    .catch(() => null);
  if (!rows) return null;
  const since30 = Date.now() - 30 * 86_400_000;
  const kind = (t: string | null) => (t === "spotlight" ? "Store spotlight" : t ? "Ad packages" : "Featured listings");
  const kinds = ["Store spotlight", "Ad packages", "Featured listings"];
  const paid = rows.filter((r) => r.amountCents > 0);
  const sum = (k: string, recent: boolean) =>
    paid.filter((r) => kind(r.tier) === k && (!recent || (r.startsAt?.getTime() ?? 0) >= since30)).reduce((n, r) => n + r.amountCents, 0);
  const usd = (c: number) => `US$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const free = rows.filter((r) => r.tier === "spotlight" && r.amountCents === 0).length;
  const paidSpots = paid.filter((r) => r.tier === "spotlight").length;
  const stores = new Set(rows.filter((r) => r.tier === "spotlight").map((r) => r.storeHost)).size;
  // Per spotlight store: what our price rows sent it, what it says that bought, what it paid us, and what a commission would have.
  const hosts = [...new Set(rows.filter((r) => r.tier === "spotlight" && r.storeHost).map((r) => r.storeHost!))];
  const traffic = await storeTraffic(hosts).catch(() => null);
  const paidBy = (h: string) => paid.filter((r) => r.tier === "spotlight" && r.storeHost === h).reduce((n, r) => n + r.amountCents, 0);
  const pct = Math.round(COMPARE_COMMISSION_RATE * 100);
  return (
    <section className="card-surface mt-3 rounded-2xl border border-ink-700 p-3 sm:mt-4 sm:p-4" data-ad-sales>
      <h2 className="text-sm font-extrabold text-white">Ad sales to stores and companies (already in the Stripe line)</h2>
      <p className="mt-1 text-xs text-slate-400">Gross US$, counted when the card is charged on approval. The Stripe line above is the same money net of fees.</p>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
            <th className="py-1.5">Kind</th>
            <th className="py-1.5 text-right">Last 30 days</th>
            <th className="py-1.5 text-right">All time</th>
          </tr>
        </thead>
        <tbody>
          {kinds.map((k) => (
            <tr key={k} className="border-t border-ink-800">
              <td className="py-1.5 text-slate-200">{k}</td>
              <td className="num py-1.5 text-right text-slate-200">{usd(sum(k, true))}</td>
              <td className="num py-1.5 text-right text-white">{usd(sum(k, false))}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {traffic && hosts.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-extrabold uppercase tracking-wider text-slate-300">Spotlight stores: what we send them</h3>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm" data-store-traffic>
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-1.5">Store</th>
                <th className="py-1.5 text-right">Visitors sent (month / all)</th>
                <th className="py-1.5 text-right">Their reported sales</th>
                <th className="py-1.5 text-right">Paid us</th>
                <th className="py-1.5 text-right">{pct}% commission</th>
                <th className="py-1.5 text-right">Better as</th>
              </tr>
            </thead>
            <tbody>
              {hosts.map((h) => {
                const t = traffic.get(h);
                const p = paidBy(h);
                const v = storeValue(p, t?.salesCents ?? 0);
                const sites = t ? Object.entries(t.bySite).map(([s, n]) => `${s} ${n.toLocaleString("en-US")}`).join(" · ") : "";
                return (
                  <tr key={h} className="border-t border-ink-800">
                    <td className="py-1.5 text-slate-200">
                      {h}
                      {sites && <span className="block text-[11px] text-slate-500">{sites}</span>}
                    </td>
                    <td className="num py-1.5 text-right text-slate-200">{(t?.clicksThisMonth ?? 0).toLocaleString("en-US")} / {(t?.clicks ?? 0).toLocaleString("en-US")}</td>
                    <td className="num py-1.5 text-right text-slate-200">{t && t.salesCents > 0 ? `${usd(t.salesCents)}${t.orders > 0 ? ` · ${t.orders} order${t.orders === 1 ? "" : "s"}` : ""}` : "not reported"}</td>
                    <td className="num py-1.5 text-right text-white">{usd(p)}</td>
                    <td className="num py-1.5 text-right text-slate-200">{v.better ? usd(v.commissionCents) : "-"}</td>
                    <td className="py-1.5 text-right text-slate-200">{v.better === "commission" ? "Commission" : v.better === "subscription" ? "Subscription" : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          <p className="mt-1 text-xs text-slate-500">
            Visitors = clicks on the store&apos;s own price rows and box on the eight spotlight sites while it has a spotlight (bots skipped). Sales are what the store tells us
            (recorded on /admin/sister-ads). &quot;Commission&quot; means a {pct}% affiliate deal would have earned more than the subscription.
          </p>
        </>
      )}
      <p className="mt-2 text-xs text-slate-400">
        Store spotlight: {stores} store{stores === 1 ? "" : "s"}, {free} free four-week run{free === 1 ? "" : "s"} given, {paidSpots} paid. Details on{" "}
        <a href="/admin/sister-ads" className="underline">
          /admin/sister-ads
        </a>
        .
      </p>
    </section>
  );
}
