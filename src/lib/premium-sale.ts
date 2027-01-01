// THE NEW YEAR OFFER (owner, 1 January 2027: "lets give a new year discount for premium"). 20% off the first 12 months of a NEW Silver or
// Gold plan, monthly or yearly, after the free trial. Not Diamond, not passes, not a member's change of plan. It switches itself off at
// the end of 10 January, US Pacific time. The same file on every site; the discount itself is the Stripe coupon below, added by the two
// checkouts (RiftCompare's, which every sister uses, and OP Compare's). Client-safe, no imports.
export const SALE = {
  name: "New Year offer",
  pct: 20,
  months: 12,
  endsText: "January 10",
  endsAt: Date.UTC(2027, 0, 11, 8, 0, 0),
  coupon: "newyear-2027-20off-12mo",
} as const;

export const saleOn = (now = Date.now()) => now < SALE.endsAt;
/** Checkout honours the offer an hour longer, for someone who was reading the page as it ended. */
export const saleHonoured = (now = Date.now()) => now < SALE.endsAt + 3_600_000;
/** What Stripe takes off, in cents: the percentage, rounded to the cent. */
export const saleOffCents = (cents: number) => Math.round((cents * SALE.pct) / 100);
/** A dollar price with the offer on it. */
export const salePrice = (dollars: number) => {
  const cents = Math.round(dollars * 100);
  return (cents - saleOffCents(cents)) / 100;
};
