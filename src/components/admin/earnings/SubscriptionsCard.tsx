import { daysBetween } from "@/lib/earnings/overview";
import { DOMAIN_WARN_DAYS, subscriptions, type ServiceRow, type StoredDomains, type Subscriptions } from "@/lib/earnings/subscriptions";
import { formatMoney } from "@/lib/format";
import { Card, Meter, Reveal, wholeMoney, type EarningsCtx } from "./ui";

// Active subscriptions on /admin/earnings (2027-01-02, owner): what each one costs, when it is next charged, and when
// every domain runs out. The figures are lib/earnings/subscriptions.ts. New ones are added as a repeating cost on Setup.

const FIRST_DOMAINS = 4;

const fullDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function charged(s: ServiceRow): string {
  if (s.every === "usage") return "Usage, last 30 days";
  return `${formatMoney(s.amount.cents, s.amount.currency)} a ${s.every}`;
}

function DomainRows({ rows }: { rows: Subscriptions["domains"] }) {
  return (
    <ul className="divide-y divide-ink-800">
      {rows.map((d) => (
        <li key={d.name} className="flex items-baseline justify-between gap-3 py-2 text-sm" data-domain={d.name}>
          <span className="min-w-0 break-words text-slate-200">
            {d.name}
            <span className="block text-xs text-slate-400">
              {d.renew ? "Renews by itself" : d.renew === false ? "Auto-renew off" : "Auto-renew not known"}
              {d.renewCents ? `, ${formatMoney(d.renewCents, "USD")} a year` : ""}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="num block text-slate-200">{fullDay(d.expires)}</span>
            <span className={`num block text-xs ${!d.renew && d.daysLeft <= DOMAIN_WARN_DAYS ? "font-bold text-amber-300" : "text-slate-400"}`}>{d.daysLeft} days left</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SubscriptionsCard({ ctx, stored }: { ctx: EarningsCtx; stored: StoredDomains }) {
  const { today, display } = ctx;
  const money = wholeMoney(display);
  const s = subscriptions({ costs: ctx.costs, domains: stored.domains, today, display });
  const top = s.services[0]?.perMonth ?? 0;

  return (
    <Card title="Active subscriptions" aside={<span className="num text-sm font-bold text-slate-200">{money(s.perMonth)} a month</span>} data-subscriptions="">
      <ul className="mt-2 divide-y divide-ink-800">
        {s.services.map((x) => (
          <li key={x.key} className="py-2 text-sm" data-subscription={x.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words font-semibold text-white">{x.name}</span>
              <span className="num shrink-0 text-slate-200">{money(x.perMonth)} a month</span>
            </div>
            <Meter value={x.perMonth} max={top} />
            <div className="mt-1 flex justify-between gap-3 text-xs text-slate-400">
              <span>{charged(x)}</span>
              {x.next && (
                <span className="num shrink-0">
                  Next {fullDay(x.next)}
                  {daysBetween(today, x.next) <= 7 ? <b className="text-amber-300"> in {daysBetween(today, x.next)} days</b> : null}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      {s.domains.length > 0 && (
        <div className="mt-3 border-t border-ink-700 pt-3" data-subscription-domains="">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="shrink-0 text-sm font-extrabold text-white">{s.domains.length} domains</h3>
            <span className="num text-right text-xs text-slate-400">{money(s.domainsPerYear)} a year to keep them all</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {s.autoRenewing === 0 ? "None renews by itself" : s.autoRenewing === 1 ? "Only one renews by itself" : `${s.autoRenewing} renew by themselves`}. First to run out at the top; prices are before tax and not in the monthly figure.
          </p>
          <DomainRows rows={s.domains.slice(0, FIRST_DOMAINS)} />
          {s.domains.length > FIRST_DOMAINS && (
            <Reveal label={`The other ${s.domains.length - FIRST_DOMAINS} domains`}>
              <DomainRows rows={s.domains.slice(FIRST_DOMAINS)} />
            </Reveal>
          )}
        </div>
      )}
      {stored.status !== "ok" && <p className="mt-2 text-xs text-amber-300">Vercel&apos;s domain list could not be read, so some dates are a year from the day each was bought.</p>}
      <p className="mt-2 text-xs text-slate-500">
        <a href={`${ctx.href({ view: "setup" })}#costs`} className="underline hover:text-white">
          Add or stop a subscription
        </a>{" "}
        as a repeating cost.
      </p>
    </Card>
  );
}
