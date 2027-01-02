import { dayIn, mapLimit } from "./core";
import { overdueDetail, scrubSecrets } from "./sources";
import { readStored, writeStored } from "./stored";
import type { DomainInfo, StoredDomains } from "./subscriptions";

// Every domain bought through Vercel on the main team: when it runs out, whether it renews by itself and what one more
// year costs. Read with the billing token by the three-hourly refresh and kept like the costs (lib/earnings/stored.ts);
// read-only, it never buys or renews anything. Domains on another team come from their cost entries (subscriptions.ts).

const KEY = "domains";

interface VercelDomain {
  name?: string;
  renew?: boolean;
  boughtAt?: number | null;
  expiresAt?: number | null;
}

/** Vercel's domain list and its price per ending, as rows. A domain only pointed at Vercel (never bought there) is not ours to renew. */
export function domainRows(list: readonly VercelDomain[], yearly: Record<string, number | undefined>): DomainInfo[] {
  return list.flatMap((d) => {
    if (!d.name || !d.boughtAt || !d.expiresAt) return [];
    const price = yearly[d.name.split(".").pop()!];
    return [{ name: d.name, expires: dayIn(d.expiresAt), renew: d.renew === true, renewCents: typeof price === "number" && price > 0 ? Math.round(price * 100) : null }];
  });
}

async function getJson<T>(path: string, token: string): Promise<T> {
  const r = await fetch(`https://api.vercel.com${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text.slice(0, 160).replace(/\s+/g, " ")}`);
  return JSON.parse(text) as T;
}

async function fetchDomains(token: string, team: string): Promise<DomainInfo[]> {
  const list: VercelDomain[] = [];
  let until: number | null = null;
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({ teamId: team, limit: "100", ...(until ? { until: String(until) } : {}) });
    const page: { domains?: VercelDomain[]; pagination?: { next?: number | null } } = await getJson(`/v5/domains?${q}`, token);
    list.push(...(page.domains ?? []));
    until = page.pagination?.next ?? null;
    if (!until) break;
  }
  const endings = [...new Set(list.flatMap((d) => (d.name ? [d.name.split(".").pop()!] : [])))];
  // A price that cannot be read only leaves that price out.
  const prices = await mapLimit(endings, 4, (tld) =>
    getJson<{ renewalPrice?: number | string }>(`/v1/registrar/tlds/${encodeURIComponent(tld)}/price?${new URLSearchParams({ teamId: team })}`, token)
      .then((p) => Number(p.renewalPrice))
      .catch(() => undefined),
  );
  return domainRows(list, Object.fromEntries(endings.map((t, i) => [t, prices[i]])));
}

export async function loadDomains(fresh = false): Promise<StoredDomains> {
  const token = process.env.VERCEL_BILLING_TOKEN;
  const team = process.env.VERCEL_TEAM_ID;
  if (!token || !team) return { status: "not-configured", fetchedAt: Date.now(), domains: [] };
  const kept = (await readStored<StoredDomains>([KEY])).get(KEY);
  if (!fresh && kept && Array.isArray(kept.domains)) return kept;
  let out: StoredDomains;
  try {
    out = { status: "ok", fetchedAt: Date.now(), domains: await fetchDomains(token, team) };
  } catch (e) {
    console.error("[domains] read failed:", e);
    // The last good list stays, marked as an error.
    out = { status: "error", detail: e instanceof Error ? scrubSecrets(e.message).slice(0, 200) : "Request failed", fetchedAt: kept?.fetchedAt ?? Date.now(), domains: kept?.domains ?? [] };
  }
  await writeStored(KEY, out);
  return out;
}

/** For the ops monitor: status only. */
export function domainsHealth(d: StoredDomains): { key: string; status: StoredDomains["status"]; detail?: string } {
  const overdue = d.status === "ok" ? overdueDetail(d.fetchedAt) : undefined;
  return overdue ? { key: "domains", status: "error", detail: overdue } : { key: "domains", status: d.status, detail: d.detail };
}
