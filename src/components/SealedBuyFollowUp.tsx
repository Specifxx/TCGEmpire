"use client";

// After a buy click on a SEALED product page (2026-12-03, "Turn visitors into watchers"): the card page
// has had this since 2026-11-22 (BuyFollowUp); the sealed page had only the watch box beside the price.
// An INLINE block under the watch box, never a pop-up or overlay, appears once the visitor clicks a store
// for this product and offers the one thing that brings them back: watch it (a restock, RRP or a drop).
// SealedWatchButton already does both audiences (an account: one tap; no account: the email form), so
// this adds no new form. OutboundLink announces the click with BUY_CLICK_EVENT (kind "sealed"); nothing
// here reads a cookie or header on the server. Dismissible, at most once per product per tab.
import { useEffect, useState } from "react";
import { BUY_CLICK_EVENT, type BuyClickDetail } from "@/lib/buy-click-event";
import { trackEvent } from "@/lib/analytics";
import { useMe } from "@/lib/use-me";
import { SealedWatchButton } from "./SealedWatchButton";

export function SealedBuyFollowUp({ groupKey, name, market }: { groupKey: string; name: string; market: string }) {
  const { user } = useMe();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const key = `rc_sealedfollow_${groupKey}`;
    const onClick = (e: Event) => {
      const d = (e as CustomEvent<BuyClickDetail>).detail;
      if (d?.kind !== "sealed") return;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {
        /* storage blocked: still show it once this page view */
      }
      setShown(true);
      trackEvent("buy_followup_shown", { signed_in: !!user, kind: "sealed" });
    };
    window.addEventListener(BUY_CLICK_EVENT, onClick);
    return () => window.removeEventListener(BUY_CLICK_EVENT, onClick);
  }, [groupKey, user]);

  if (!shown) return null;
  return (
    <aside aria-label="After you buy" className="mt-3 rounded-xl border border-ink-700 bg-ink-850 p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-white">Bought {name}, or still deciding?</p>
        <button type="button" onClick={() => setShown(false)} className="text-xs text-slate-500 hover:text-slate-300" aria-label="Close">
          ✕
        </button>
      </div>
      <p className="mt-1 text-xs text-slate-400">Watch it and we email you when it&apos;s back in stock, at RRP, or when the price drops.</p>
      <div className="mt-2">
        <SealedWatchButton groupKey={groupKey} name={name} market={market} />
      </div>
    </aside>
  );
}
