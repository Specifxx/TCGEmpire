import type { Metadata } from "next";
import { EBAY_BONUS_RULES } from "@/lib/ebay-bonus";
import { EbayReview } from "@/components/giveaway/EbayReview";

// The eBay Partner Network reviewer's test page for the purchase bonus (lib/ebay-bonus-review.ts). Linked from nowhere, noindex, and
// useless without the test account. Static: the account's state comes from /api/giveaway/review after mount.
export const revalidate = 86400;
export const metadata: Metadata = { title: "eBay purchase bonus: test page", robots: { index: false, follow: false } };

export default function EbayReviewPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">eBay purchase bonus: test page</h1>
      <p className="mt-2 opacity-85">
        For the eBay Partner Network review. The bonus is switched on for this test account only. Our members can&apos;t see it, and won&apos;t unless eBay
        approves it.
      </p>
      <EbayReview />
      <section className="mt-10">
        <h2 className="text-xl font-semibold">The rules members would see</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          {EBAY_BONUS_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </section>
    </main>
  );
}
