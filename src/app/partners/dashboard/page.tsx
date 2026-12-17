import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { partnerByToken, summaryFor } from "@/lib/partners/server";
import { HOLD_DAYS, MIN_PAYOUT_CENTS, PARTNER_SITES, SHOPPER_RATE_CENTS, addDaysIso, formatAud, rowCents, type PartnerSiteKey } from "@/lib/partners/rules";
import { DetailsForm, LinkMaker, PayoutButton } from "@/components/partners/PartnerTools";
import { PartnerLostLink } from "@/components/partners/PartnerSignup";

// A partner's private dashboard (2026-12-17): reached only by the token in their welcome email.
// Reads that one partner's rows, uncached. Never indexed.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Partner dashboard", robots: { index: false, follow: false } };

const TOKEN_COOKIE = "rc_partner";
/** Runs while the page is parsed, before any analytics script reads the address. */
const hideToken = (token: string) =>
  `try{document.cookie=${JSON.stringify(`${TOKEN_COOKIE}=${token}; Path=/partners; Max-Age=31536000; SameSite=Lax; Secure`)};history.replaceState(null,"","/partners/dashboard")}catch(e){}`;

const siteName = (k: string) => PARTNER_SITES.find((s) => s.key === k)?.name ?? k;
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-6 rounded-xl border border-ink-700 p-4">
    <h2 className="font-bold text-white">{title}</h2>
    <div className="mt-2">{children}</div>
  </section>
);

export default async function PartnerDashboard({ searchParams }: { searchParams: { t?: string } }) {
  // The token arrives in the emailed link's ?t=. Left in the address it would be copied into every analytics page view (GA4's
  // page_location, Vercel Analytics' URL), and the token alone can change where a payout goes. So the page takes it out of the
  // address at once and keeps it in a cookie only this folder receives (Fable audit, 2026-12-17).
  const fromLink = searchParams.t ?? "";
  const token = fromLink || cookies().get(TOKEN_COOKIE)?.value || "";
  const p = await partnerByToken(token);
  if (!p)
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-2xl font-extrabold text-white">This dashboard link doesn&apos;t work</h1>
        <p className="mt-2 text-sm text-slate-400">It may be an old link. Enter your partner email and we&apos;ll send a new one.</p>
        <div className="mt-4">
          <PartnerLostLink />
        </div>
      </main>
    );
  const { rows, lines, payouts, balance } = await summaryFor(p);
  const today = new Date().toISOString().slice(0, 10);
  const since = addDaysIso(today, -29);
  const last30 = new Map<string, { visits: number; shoppers: number; cents: number }>();
  for (const r of rows.filter((r) => r.day >= since)) {
    const cur = last30.get(r.site) ?? { visits: 0, shoppers: 0, cents: 0 };
    last30.set(r.site, { visits: cur.visits + r.visits, shoppers: cur.shoppers + r.shoppers, cents: cur.cents + rowCents(r) });
  }
  const pending = Math.max(0, balance.earnedCents - balance.clearedCents);
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      {fromLink && /^[A-Za-z0-9_-]+$/.test(fromLink) && <script dangerouslySetInnerHTML={{ __html: hideToken(fromLink) }} />}
      <p className="text-sm font-bold uppercase tracking-wide text-brand-300">Partner dashboard</p>
      <h1 className="mt-1 text-3xl font-extrabold text-white">Hi {p.name}</h1>
      <p className="mt-1 text-sm text-slate-400">
        Your code is <code className="rounded bg-ink-800 px-1 text-brand-200">{p.code}</code>. Bookmark this page: this browser stays signed in, and the link in your welcome email opens it anywhere else.
        {p.status !== "active" && <span className="ml-2 text-amber-300">Your account is being checked; counting continues and we&apos;ll email you.</span>}
      </p>

      <section className="mt-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Earned so far", formatAud(balance.earnedCents)],
          [`Clearing (${HOLD_DAYS} days)`, formatAud(pending)],
          ["Ready to pay", formatAud(balance.availableCents)],
          ["Paid to you", formatAud(balance.paidCents)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-ink-700 p-3">
            <p className="text-xs text-slate-400">{k}</p>
            <p className="mt-1 text-xl font-extrabold text-white">{v}</p>
          </div>
        ))}
      </section>
      <div className="mt-3">
        <PayoutButton token={token} can={balance.canRequest} label={balance.canRequest ? `Request ${formatAud(balance.availableCents)}` : `Payout from ${formatAud(MIN_PAYOUT_CENTS)} cleared`} />
      </div>

      <Card title="Make a link">
        <LinkMaker code={p.code} />
        <p className="mt-3 text-xs text-slate-400">
          Banners, live price cards and ready-made links are in the{" "}
          <Link href={`/partners/kit?code=${encodeURIComponent(p.code)}`} className="underline">
            partner kit
          </Link>
          . Remember a short disclosure next to the link.
        </p>
      </Card>

      <Card title="Last 30 days by site">
        {last30.size === 0 ? (
          <p className="text-sm text-slate-400">No visits yet. They appear here within a minute of a reader clicking your link.</p>
        ) : (
          <table className="w-full text-left text-sm text-slate-200">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1">Site</th>
                <th>Visits</th>
                <th>Shoppers</th>
                <th>Rate</th>
                <th>Earned</th>
              </tr>
            </thead>
            <tbody>
              {[...last30.entries()].map(([site, v]) => (
                <tr key={site} className="border-t border-ink-800">
                  <td className="py-1">{siteName(site)}</td>
                  <td>{v.visits}</td>
                  <td>{v.shoppers}</td>
                  <td>{formatAud(SHOPPER_RATE_CENTS[site as PartnerSiteKey] ?? 0)}</td>
                  <td>{formatAud(v.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="By month">
        {lines.length === 0 ? (
          <p className="text-sm text-slate-400">Nothing yet.</p>
        ) : (
          <table className="w-full text-left text-sm text-slate-200">
            <thead className="text-slate-400">
              <tr>
                <th className="py-1">Month</th>
                <th>Visits</th>
                <th>Shoppers</th>
                <th>Earned</th>
                <th>Cleared</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.month} className="border-t border-ink-800">
                  <td className="py-1">{l.month}</td>
                  <td>{l.visits}</td>
                  <td>{l.shoppers}</td>
                  <td>
                    {formatAud(l.earnedCents)}
                    {l.grossCents > l.earnedCents && <span className="ml-1 text-xs text-amber-300">(cap {formatAud(l.capCents)})</span>}
                  </td>
                  <td>{l.quality.ok ? formatAud(l.clearedCents) : <span className="text-xs text-amber-300">{l.quality.reason}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Payouts">
        {payouts.length === 0 ? (
          <p className="text-sm text-slate-400">None yet.</p>
        ) : (
          <ul className="text-sm text-slate-300">
            {payouts.map((x) => (
              <li key={x.id}>
                {x.requestedAt.toISOString().slice(0, 10)} · {formatAud(x.amountCents)} · {x.status}
                {x.reference ? ` · ref ${x.reference}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Your details">
        <p className="mb-2 text-xs text-slate-400">Payout method, payout email, and the site you link from.</p>
        <DetailsForm token={token} payoutMethod={p.payoutMethod} payoutEmail={p.payoutEmail} siteUrl={p.siteUrl} />
      </Card>

      <p className="mt-8 text-xs text-slate-500">
        <Link href="/partners/terms" className="underline">
          Partner terms
        </Link>{" "}
        · Shoppers clear after {HOLD_DAYS} days · Australian dollars
      </p>
    </main>
  );
}
