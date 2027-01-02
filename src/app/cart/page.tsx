import { InlineAds } from "@/components/InlineAds";
import type { Metadata } from "next";
import { CartListView } from "@/components/cart/CartListView";

// THE CART LIST (owner, 2026-11-06; DECISIONS.md, "A cart list on every site"). The
// list lives in the visitor's browser (src/lib/cart-list.ts), so this page is the
// same static shell for everyone: no session, no database, nothing cached per user.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Your shortlist",
  description: "The store prices you saved, grouped by store, with one checkout button per store.",
  // Personal page: never indexed, never in the sitemap. Not disallowed in robots.txt,
  // so Google can see the noindex.
  robots: { index: false, follow: false },
  alternates: { canonical: "/cart" },
};

export default function CartPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <h1 className="text-2xl font-bold text-white sm:text-3xl">Your shortlist</h1>
      <p className="mt-2 text-sm text-slate-400">
        Store prices you saved from any card or sealed page. RiftCompare sells nothing: you buy at each store on its own site, store by store. Your shortlist stays in this browser.
      </p>
      <InlineAds at="top" pageType="cart" className="mt-4" />
      <CartListView />
    </div>
  );
}
