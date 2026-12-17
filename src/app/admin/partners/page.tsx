import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { adminPartners } from "@/lib/partners/server";
import { addDaysIso, formatAud, rowCents } from "@/lib/partners/rules";
import { PartnerStatusButtons, PayoutActions } from "@/components/admin/PartnerAdminActions";

export const dynamic = "force-dynamic";

// The partner programme (2026-12-17): every partner, their last 30 days, balance and payout requests.
// Paying: send the money by PayPal or Wise, then "Mark paid" with the reference (it books a Costs
// entry "Partner payout [code]", category Creators, so the profit line agrees).
export default async function AdminPartnersPage() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) notFound();
  const partners = await adminPartners();
  const since = addDaysIso(new Date().toISOString().slice(0, 10), -29);
  const open = partners.flatMap((p) => p.payouts.filter((x) => x.status === "requested").map((x) => ({ p, x })));
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-white">Partners</h1>
      <p className="mt-1 text-sm text-slate-400">{partners.length} partners. Programme page: /partners. Rules: lib/partners/rules.ts.</p>

      <section className="mt-6 rounded-xl border border-ink-700 p-4">
        <h2 className="font-bold text-white">Payout requests ({open.length})</h2>
        {open.length === 0 ? (
          <p className="mt-1 text-sm text-slate-400">None open.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm text-slate-200">
            {open.map(({ p, x }) => (
              <li key={x.id}>
                <strong>{p.code}</strong> · {formatAud(x.amountCents)} · {p.payoutMethod} {p.payoutEmail} · asked {x.requestedAt.toISOString().slice(0, 10)} <PayoutActions payoutId={x.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-200">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1">Partner</th>
              <th>Joined</th>
              <th>30d visits</th>
              <th>30d from their site</th>
              <th>30d shoppers</th>
              <th>30d earned</th>
              <th>Cleared / paid</th>
              <th>Quality</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {partners.map((p) => {
              const r30 = p.rows.filter((r) => r.day >= since);
              const v = r30.reduce((s, r) => s + r.visits, 0);
              const f = r30.reduce((s, r) => s + r.fromSite, 0);
              const sh = r30.reduce((s, r) => s + r.shoppers, 0);
              const c = r30.reduce((s, r) => s + rowCents(r), 0);
              const flagged = p.lines.find((l) => !l.quality.ok);
              return (
                <tr key={p.id} className="border-t border-ink-800 align-top">
                  <td className="py-1">
                    <strong>{p.code}</strong> ({p.marker})<br />
                    {p.name} · {p.email}
                    <br />
                    <span className="text-slate-400">{p.siteUrl}</span>
                  </td>
                  <td>{p.createdAt.toISOString().slice(0, 10)}</td>
                  <td>{v}</td>
                  <td>{v ? `${Math.round((f / v) * 100)}%` : "—"}</td>
                  <td>{sh}</td>
                  <td>{formatAud(c)}</td>
                  <td>
                    {formatAud(p.balance.clearedCents)} / {formatAud(p.balance.paidCents)}
                  </td>
                  <td>{flagged ? <span className="text-amber-300">{flagged.month}: {flagged.quality.reason}</span> : "ok"}</td>
                  <td>
                    {p.status} <PartnerStatusButtons id={p.id} status={p.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Sub-id markers (pt + six letters) ride on these partners&apos; visitors&apos; eBay, TCGplayer and Amazon clicks, so their real sales can be read on the network reports.
      </p>
    </main>
  );
}
