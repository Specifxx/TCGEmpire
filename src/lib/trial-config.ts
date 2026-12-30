// The trial's two knobs, in a module with NO database import so both the server
// libs (lib/premium.ts re-exports these and is what callers import) and pure
// content modules (lib/articles.ts) can read them.
//
// Trial length (days) for a first-time subscriber. DEFAULT 14 since 2026-10-12:
// a FREE 14-day trial (owner: "Yes just change the defaults in the code";
// DECISIONS.md, "A free 14-day trial replaces the $1 first month"). History: 14
// days from 2026-08-24, 3 days from 2026-09-24, none (0) from 2026-09-26 ("the
// price is not working"), 30 days for $1 from 2026-09-30, 14 days free from
// 2026-10-12. An explicit PREMIUM_TRIAL_DAYS in the environment
// still wins over this default, so a Vercel value left from an earlier era
// (3, 30 or 0) must be REMOVED for the 14-day default to take effect; setting
// it to 0 is the KILL SWITCH (no trial, no $1 line, checkout charges the plan
// price at once), and takes a redeploy because the value is read at build.
// Unset, blank or non-numeric means the default; only an explicit number counts.
// Card-gated: a card is required up front (payment_method_collection in the
// checkout route), so the trial auto-converts to paid unless cancelled.
export function parseTrialEnv(raw: string | undefined, fallback: number): number {
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}
// 30 days from 2026-10-23 (owner: "offer like one month free for premium
// instead of 14 days … that's more attractive"). Still free, still card-gated.
// 0 from 2026-10-26 (owner: "if Collector doesn't do a trial, then we don't do a
// trial"): Premium is bought straight, monthly or annual, like Collectr PRO.
// 3 from 2026-11-03 (owner: "noone is signing up to premium … give a couple days
// free trial"): a FREE 3-day trial on both plans, card required, auto-converts,
// one per account (trialOfferedTo). DECISIONS.md, "A 3-day free trial on Premium".
// 14 again from 2026-11-05 (owner: "use something that we used early on which
// had the best retention"): August's free 14-day card-gated trial at $4.99
// converted 7 of 7 and lost none; the 3-day trial at $6.99 converted nobody.
// DECISIONS.md, "Premium goes back to what worked in August".
// 0 from 2026-12-03 (owner: "the trial conversion is pretty bad ... we already have the
// 3-day premium thing ... just get rid of the trial"). The free week for new accounts, the
// emailed 3-day pass, the Week Pass and Founder Lifetime stay. HARD OFF: the environment value
// is no longer read, so a PREMIUM_TRIAL_DAYS left in Vercel from an earlier era cannot bring
// the trial back. To bring it back, change this line (DECISIONS.md, 2026-12-03). Trials already
// running are untouched: they live on their Stripe subscriptions and the webhook and cron read those.
// 7 from 2026-12-30 (owner: "having a trial is important. So let's give them a 7-day trial ... $0 today"): free, card required,
// Silver and Gold, monthly or yearly, one per account and card, on every site this account system serves. 0 turns it off again.
export const PREMIUM_TRIAL_DAYS: number = 7;
export function premiumTrialEnabled(): boolean {
  return PREMIUM_TRIAL_DAYS > 0;
}

// What the trial costs TODAY, in the smallest unit of the plan's currency (cents).
// DEFAULT 0 since 2026-10-12: a FREE trial. The $1 fee (the default from
// 2026-09-30) was refused by banks and Stripe Radar as a micro-charge: two of
// the seven trials started under it failed at payment (payment-failures-report).
// A value of 100 = $1: checkout adds a one-time $1.00 line beside the recurring plan
// and the trial makes the recurring line $0 on the first invoice, so the customer
// pays exactly this at checkout and the plan price starts after the trial.
// PREMIUM_TRIAL_FEE_CENTS=0 makes it a genuinely FREE trial (no one-time line, and
// every copy helper in lib/site.ts then says "free" instead of "$1"). Stripe
// refuses a charge under its minimum (US$0.50), so a value between 1 and 49
// falls back to the default rather than breaking every checkout. Also read at
// build; /api/me's `trialFeeCents` carries it to client components.
const TRIAL_FEE_MIN_CHARGE_CENTS = 50;
export function parseTrialFeeCents(raw: string | undefined): number {
  const n = parseTrialEnv(raw, 0);
  return n > 0 && n < TRIAL_FEE_MIN_CHARGE_CENTS ? 100 : n;
}
export const PREMIUM_TRIAL_FEE_CENTS = parseTrialFeeCents(process.env.PREMIUM_TRIAL_FEE_CENTS);
