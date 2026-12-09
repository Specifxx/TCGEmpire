import { prisma } from "@/lib/db";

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
  return (
    <section className="card-surface mt-4 rounded-2xl border border-ink-700 p-4" data-ad-sales>
      <h2 className="text-sm font-extrabold text-white">Ad sales to stores and companies (already in the Stripe line)</h2>
      <p className="mt-1 text-xs text-slate-400">Gross US$, counted when the card is charged on approval. The Stripe line above is the same money net of fees.</p>
      <table className="mt-3 w-full text-sm">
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
      </table>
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
