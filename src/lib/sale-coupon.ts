// The Stripe coupon behind the New Year offer (lib/premium-sale.ts). Made on first use if it is missing. It throws when Stripe cannot give
// it: a checkout then fails with a message, and never opens at the full price for someone who was shown the offer.
import type Stripe from "stripe";
import { SALE } from "./premium-sale";

let ready = false;

export const saleCouponParams = (): Stripe.CouponCreateParams => ({
  id: SALE.coupon,
  name: `${SALE.name}: ${SALE.pct}% off your first year`,
  percent_off: SALE.pct,
  duration: "repeating",
  duration_in_months: SALE.months,
  // Two days past the end, for a checkout page opened in the last hour and paid later.
  redeem_by: Math.floor(SALE.endsAt / 1000) + 2 * 86_400,
});

export async function ensureSaleCoupon(stripe: Stripe): Promise<string> {
  if (ready) return SALE.coupon;
  let c: Stripe.Coupon;
  try {
    c = await stripe.coupons.retrieve(SALE.coupon);
  } catch (e) {
    if ((e as { code?: string }).code !== "resource_missing") throw e;
    // Two first buyers at once: the second create fails, and the coupon is there by then.
    c = await stripe.coupons.create(saleCouponParams()).catch(() => stripe.coupons.retrieve(SALE.coupon));
  }
  if (c.percent_off !== SALE.pct || c.duration_in_months !== SALE.months) throw new Error("the New Year coupon in Stripe is not the offer we show");
  ready = true;
  return SALE.coupon;
}
