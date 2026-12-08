// Creates the Premium prices for the 1 Jan 2027 rise (owner, 8 Dec 2026): US$5.99 a month
// and US$49.99 a year, on the SAME Stripe product as today's US$4.99 and US$39.99 Prices.
// Idempotent: a Price with the lookup key already present is reused, never duplicated.
// It creates Prices only; it never changes a subscription, and nothing here makes them live.
// Live checkout switches to them by date at the 1 Jan 2027 cutover (lib/premium.ts).
// Run by .github/workflows/premium-rise-prices.yml (dispatch only). Prints Price ids only:
// no customer, email or amount beyond the Price itself.
import Stripe from "stripe";

const KEY = process.env.STRIPE_SECRET_KEY ?? "";
if (!KEY) {
  console.error("STRIPE_SECRET_KEY is not set");
  process.exit(1);
}
const stripe = new Stripe(KEY, { apiVersion: "2025-02-24.acacia" });

const WANT = [
  { lookup: "premium_monthly_599_2027", unit: 599, interval: "month" as const, today: 499 },
  { lookup: "premium_annual_4999_2027", unit: 4999, interval: "year" as const, today: 3999 },
];

async function main() {
  // Today's Prices: active, USD, recurring. Find the product they share.
  const active = await stripe.prices.list({ active: true, limit: 100, type: "recurring" });
  const products = new Set<string>();
  for (const w of WANT) {
    const match = active.data.filter(
      (p) => p.currency === "usd" && p.unit_amount === w.today && p.recurring?.interval === w.interval,
    );
    console.log(`today ${w.interval} US$${w.today / 100}: ${match.length} active Price(s)`);
    for (const p of match) products.add(typeof p.product === "string" ? p.product : p.product.id);
  }
  if (products.size !== 1) {
    console.error(`expected one Premium product, found ${products.size}; stopping without creating anything`);
    process.exit(2);
  }
  const product = [...products][0];
  console.log(`premium product: ${product}`);

  for (const w of WANT) {
    const existing = await stripe.prices.list({ lookup_keys: [w.lookup], limit: 1 });
    if (existing.data.length) {
      console.log(`${w.lookup}: exists, ${existing.data[0].id} (active=${existing.data[0].active})`);
      continue;
    }
    const created = await stripe.prices.create({
      product,
      currency: "usd",
      unit_amount: w.unit,
      recurring: { interval: w.interval },
      lookup_key: w.lookup,
      nickname: `Premium ${w.interval}ly from 1 Jan 2027`,
    });
    console.log(`${w.lookup}: created ${created.id}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
