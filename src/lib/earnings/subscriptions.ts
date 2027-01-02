import type { CostLine } from "./costs";
import { addDays, expandCost, toDisplay } from "./core";
import { siteForLabel } from "./sites";

// ACTIVE SUBSCRIPTIONS on /admin/earnings (2027-01-02, owner: "a section to keep track of our active subscriptions on our
// earnings dashboard e.g. vercel, resend, apple, renewed domains"). DECISIONS.md, same day. It reads what the dashboard
// already knows and counts nothing twice: every repeating cost entry that is still running, what the metered accounts took
// in the last 30 days, and every domain with the day it runs out (lib/earnings/domains.ts). Pure; never adds a cost.

/** Vercel bills the main team on this day of each month (every invoice since August 2026). */
const VERCEL_BILL_DAY = 11;

export interface DomainInfo {
  name: string;
  /** YYYY-MM-DD it runs out. */
  expires: string;
  /** Auto-renew; null when its registrar account could not be read. */
  renew: boolean | null;
  /** One more year, in US cents before tax; null when unknown. */
  renewCents: number | null;
}

export interface StoredDomains {
  status: "ok" | "not-configured" | "error";
  detail?: string;
  fetchedAt: number;
  domains: DomainInfo[];
}

export interface ServiceRow {
  key: string;
  name: string;
  every: "month" | "year" | "usage";
  /** What one payment is, as charged; for usage, the last 30 days. */
  amount: { cents: number; currency: string };
  /** Display cents a month. */
  perMonth: number;
  next: string | null;
}

export interface Subscriptions {
  services: ServiceRow[];
  domains: (DomainInfo & { daysLeft: number })[];
  perMonth: number;
  /** Display cents to keep every domain one more year, before tax. */
  domainsPerYear: number;
  autoRenewing: number;
}

type Line = Pick<CostLine, "key" | "label" | "days" | "entry">;

const shortName = (label: string) => label.replace(/\s*\(.*$/, "").replace(/^Vercel invoice\s+/i, "Vercel ").trim();

const daysUntil = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The next `dayOfMonth` after `today`. */
function nextMonthly(today: string, dayOfMonth: number): string {
  for (let i = 1; ; i++) {
    const d = addDays(today, i);
    if (Number(d.slice(8)) === dayOfMonth) return d;
  }
}

/** Domains the registrar read does not cover (another Vercel team), from their "Domain x.com (purchase)" cost: one year from the day bought. */
export function domainsFromCosts(costs: readonly Line[]): DomainInfo[] {
  const out = new Map<string, DomainInfo>();
  for (const { entry: e, label } of costs) {
    const name = /^Domain ([a-z0-9-]+(?:\.[a-z]{2,})+)\b/i.exec(label)?.[1].toLowerCase();
    if (!name || !e) continue;
    const expires = `${Number(e.startDay.slice(0, 4)) + 1}${e.startDay.slice(4)}`;
    if ((out.get(name)?.expires ?? "") < expires) out.set(name, { name, expires, renew: null, renewCents: e.currency === "USD" ? e.amountCents : null });
  }
  return [...out.values()];
}

export function subscriptions(p: { costs: readonly Line[]; domains: readonly DomainInfo[]; today: string; display: string }): Subscriptions {
  const { costs, today, display } = p;
  const services: ServiceRow[] = [];
  for (const c of costs) {
    const e = c.entry;
    if (!e) {
      const from = addDays(today, -29);
      const cents = c.days.filter((d) => d.day >= from && d.day <= today).reduce((n, d) => n + toDisplay(d.cents, d.currency, display), 0);
      if (cents > 0)
        services.push({ key: c.key, name: c.key === "vercel" ? "Vercel" : c.label, every: "usage", amount: { cents, currency: display }, perMonth: cents, next: c.key === "vercel" ? nextMonthly(today, VERCEL_BILL_DAY) : null });
      continue;
    }
    if (e.recurrence === "once" || (e.endDay && e.endDay < today)) continue;
    // A Vercel invoice the billing API already covers has lost that charge (costs.ts), so it is not a second subscription.
    const last = expandCost(e, today).at(-1);
    if (last && !c.days.some((d) => d.day === last.day)) continue;
    const yearly = e.recurrence === "yearly";
    services.push({
      key: c.key,
      name: shortName(e.label),
      every: yearly ? "year" : "month",
      amount: { cents: e.amountCents, currency: e.currency },
      perMonth: Math.round(toDisplay(e.amountCents, e.currency, display) / (yearly ? 12 : 1)),
      next: expandCost(e, addDays(today, 400)).find((d) => d.day > today)?.day ?? null,
    });
  }
  services.sort((a, b) => b.perMonth - a.perMonth);

  const byName = new Map(domainsFromCosts(costs).map((d) => [d.name, d]));
  for (const d of p.domains) byName.set(d.name, d);
  const domains = [...byName.values()]
    .map((d) => ({ ...d, daysLeft: daysUntil(today, d.expires) }))
    .filter((d) => d.daysLeft >= 0)
    .sort((a, b) => a.expires.localeCompare(b.expires) || a.name.localeCompare(b.name));
  return {
    services,
    domains,
    perMonth: services.reduce((n, s) => n + s.perMonth, 0),
    domainsPerYear: domains.reduce((n, d) => n + toDisplay(d.renewCents ?? 0, "USD", display), 0),
    autoRenewing: domains.filter((d) => d.renew).length,
  };
}

/** Days before a domain runs out when the ops monitor starts to say so. */
export const DOMAIN_WARN_DAYS = 45;

/** For the ops monitor: our sites' domains that run out soon and will not renew by themselves. Its log is public, so no other domain is named. */
export function domainsRunningOut(domains: readonly DomainInfo[], today: string): { name: string; daysLeft: number }[] {
  return domains
    .filter((d) => d.renew === false && siteForLabel(d.name))
    .map((d) => ({ name: d.name, daysLeft: daysUntil(today, d.expires) }))
    .filter((d) => d.daysLeft >= 0 && d.daysLeft <= DOMAIN_WARN_DAYS)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
