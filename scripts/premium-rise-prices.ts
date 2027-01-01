// Creates Silver's Prices for each announced rise, on the SAME Stripe product: US$5.99 / US$49.99 (1 Jan 2027, made 8 Dec 2026) and
// US$7.79 / US$64.99 (1 March 2027; owner, 1 Jan 2027). Idempotent: a Price with the lookup key already present is reused, never
// duplicated. It creates Prices only; it never changes a subscription, and nothing here makes them live. Live checkout switches by
// date (lib/premium.ts priceIdFor). Run by .github/workflows/premium-rise-prices.yml (dispatch only). Prints Price ids only.
import Stripe from "stripe";

const KEY = process.env.STRIPE_SECRET_KEY ?? "";
if (!KEY) {
  console.error("STRIPE_SECRET_KEY is not set");
  process.exit(1);
}
const stripe = new Stripe(KEY, { apiVersion: "2025-02-24.acacia" });

/** Sold today: where the product is read from. */
const TODAY = ["premium_monthly_599_2027", "premium_annual_4999_2027"];
const WANT = [
  { lookup: "premium_monthly_779_2027_03", unit: 779, interval: "month" as const },
  { lookup: "premium_annual_6499_2027_03", unit: 6499, interval: "year" as const },
];

async function main() {
  const today = (await stripe.prices.list({ lookup_keys: TODAY, limit: 10 })).data;
  for (const p of today) console.log(`${p.lookup_key}: exists, ${p.id} (active=${p.active})`);
  const products = new Set(today.map((p) => (typeof p.product === "string" ? p.product : p.product.id)));
  if (today.length !== TODAY.length || products.size !== 1) {
    console.error(`expected today's ${TODAY.length} Prices on one product, found ${today.length} on ${products.size}; stopping without creating anything`);
    process.exit(2);
  }
  const product = [...products][0];
  for (const w of WANT) {
    const found = (await stripe.prices.list({ lookup_keys: [w.lookup], limit: 1 })).data[0];
    if (found) {
      if (found.unit_amount !== w.unit || found.recurring?.interval !== w.interval || !found.active) throw new Error(`${w.lookup} exists but is not US$${w.unit / 100} a ${w.interval}, active`);
      console.log(`${w.lookup}: exists, ${found.id} (active=${found.active})`);
      continue;
    }
    const created = await stripe.prices.create({
      product,
      currency: "usd",
      unit_amount: w.unit,
      recurring: { interval: w.interval },
      lookup_key: w.lookup,
      nickname: `Silver ${w.interval}ly from 1 Mar 2027`,
    });
    console.log(`${w.lookup}: created ${created.id}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
