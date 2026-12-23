import { UNDER_MEDIAN_PCT, UNDER_MSRP_PCT } from "@/lib/black-friday";

// How the sale pages' deal list (components/SaleDeals.tsx) measures a saving, under the list on every one of them. The first
// sentence of each page links here.
export function SaleHowWeCalculate() {
  return (
    <section id="how-we-calculate" className="card-surface mt-8 scroll-mt-header p-4 text-sm leading-relaxed text-slate-300">
      <h2 className="font-display text-lg font-bold text-white">How we calculate</h2>
      <p className="mt-2">
        Each deal row is the cheapest open store listing in your market (never eBay; the likely deals are re-checked at the store every few hours), and every
        saving is measured against that one price. &ldquo;Biggest price drops&rdquo; compares it with the product&rsquo;s own 30-day typical price: the median of
        its cheapest in-stock price on each of the last 30 days we recorded (two weeks of records at least; a day far under the rest is left out as a wrong
        listing). &ldquo;Under other stores today&rdquo; is at least {UNDER_MEDIAN_PCT}% under the median of three or more stores; &ldquo;Under MSRP&rdquo; at
        least {UNDER_MSRP_PCT}% under its MSRP. &ldquo;All deals&rdquo; is all three together, booster boxes first. No &ldquo;was&rdquo; prices: only what stores
        ask now.
      </p>
      <p className="mt-2">A row whose store we last read more than 12 hours ago says so. Prices exclude postage; check the store&rsquo;s checkout before you compare two close prices.</p>
    </section>
  );
}
