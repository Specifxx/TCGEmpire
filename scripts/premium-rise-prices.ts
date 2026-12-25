// ONE-OFF (owner, 25 Dec 2026: "gold set up in Stripe and everything"): the Gold and Diamond Prices.
// Creates Products and Prices only, by lookup key (a re-run reuses them). No customer or subscription is read or changed.
import Stripe from "stripe";
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
if (!KEY) throw new Error("STRIPE_SECRET_KEY is not set");
const stripe = new Stripe(KEY, { apiVersion: "2025-02-24.acacia" });
const PLANS = [
  { tier: "gold", name: "Gold membership", description: "Everything in Silver plus the Gold market tools, on every Compare site your account opens.", prices: [
    { lookup: "gold_monthly_999", unit: 999, interval: "month" as const },
    { lookup: "gold_annual_7999", unit: 7999, interval: "year" as const },
  ] },
  { tier: "diamond", name: "Diamond membership for game stores", description: "Everything in Gold plus the store pricing report, buyer demand and a verified store page.", prices: [
    { lookup: "diamond_monthly_7999", unit: 7999, interval: "month" as const },
    { lookup: "diamond_annual_79999", unit: 79999, interval: "year" as const },
  ] },
];
async function main() {
  const out: string[] = [`live=${!KEY.includes("_test_")}`];
  const products = await stripe.products.list({ active: true, limit: 100 });
  for (const plan of PLANS) {
    let product = products.data.find((p) => p.metadata?.plan_tier === plan.tier) ?? null;
    for (const w of plan.prices) {
      const had = await stripe.prices.list({ lookup_keys: [w.lookup], limit: 1 });
      if (had.data.length) { out.push(`${w.lookup}=${had.data[0].id} (kept)`); continue; }
      if (!product) product = await stripe.products.create({ name: plan.name, description: plan.description, metadata: { plan_tier: plan.tier } });
      const made = await stripe.prices.create({ product: product.id, currency: "usd", unit_amount: w.unit, recurring: { interval: w.interval }, lookup_key: w.lookup, nickname: w.lookup, metadata: { plan_tier: plan.tier } });
      out.push(`${w.lookup}=${made.id} (made)`);
    }
  }
  console.log(`::notice title=Plan prices::${out.join(" | ")}`);
}
main().catch((e) => { console.log(`::error title=Plan prices::${e instanceof Error ? e.message : String(e)}`); process.exit(1); });
