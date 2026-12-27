// One-off, read-only: do Premium renewals still go through? Counts by day only.
import { stripe } from "../src/lib/stripe";
const s = stripe();
const day = (t: number | null | undefined) => (t ? new Date(t * 1000).toISOString().slice(0, 10) : "?");
const show = (n: string, m: Map<string, number>) => console.log("READ " + n + ": " + [...m].sort().map(([k, v]) => k + "=" + v).join(", "));
const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
async function main() {
  const since = Math.floor(Date.parse("2026-11-20T00:00:00Z") / 1000);
  const [a, b, c, d] = await Promise.all([
    (async () => { const m = new Map<string, number>(); for await (const i of s.invoices.list({ created: { gte: since }, limit: 100 })) inc(m, `${day(i.created)} ${i.status} ${i.amount_due > 0 ? "due" : "zero"} ${i.billing_reason}`); return m; })(),
    (async () => { const m = new Map<string, number>(); for await (const t of s.balanceTransactions.list({ created: { gte: since }, limit: 100 })) inc(m, `${day(t.created)} ${t.type}`); return m; })(),
    (async () => { const m = new Map<string, number>(); for await (const x of s.charges.list({ created: { gte: since }, limit: 100 })) if (x.status !== "succeeded") inc(m, `${day(x.created)} ${x.status} ${x.failure_code}`); return m; })(),
    (async () => { const m = new Map<string, number>(); for await (const x of s.subscriptions.list({ status: "all", limit: 100 })) if (!["canceled", "incomplete_expired"].includes(x.status)) { const it = x.items.data[0] as unknown as { current_period_end?: number; price: { recurring?: { interval: string } } }; inc(m, `${day((x as unknown as { current_period_end?: number }).current_period_end ?? it.current_period_end)} ${x.status} ${it.price.recurring?.interval}${x.cancel_at_period_end ? " cancelling" : ""}${x.pause_collection ? " paused" : ""}${(x as unknown as { discounts?: unknown[] }).discounts?.length ? " discount" : ""}`); } return m; })(),
  ]);
  show("invoices", a); show("balance", b); show("failed charges", c); show("next renewal", d);
}
main().catch((e) => { console.error(e.code ?? e.name); process.exit(1); });
