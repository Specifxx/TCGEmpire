"use client";

import { track } from "@vercel/analytics";
import { useEffect, useState } from "react";
import { BX_LAST_BOOT, BX_LAST_KEY, parseLast, rememberSealed, returnPick, type LastSeen } from "@/lib/bx-last";

// Boxes and cases W4 step 2 (lib/bx-last.ts): "Still looking at <product>?" above a list, for a returning visitor, from 2 Jan,
// bx-only. The inline boot marks <html data-bxl="1"> before paint, so the slot's height is reserved (globals.css) and nothing
// below it moves. Placement `return-card` (ad_seen counts it); a click sends `return_card` and opens the product's own page.
export function ReturnCard({ className = "" }: { className?: string }) {
  const [pick, setPick] = useState<LastSeen | null>(null);
  useEffect(() => {
    try {
      setPick(returnPick(parseLast(localStorage.getItem(BX_LAST_KEY)), Date.now()));
    } catch {
      /* nothing stored */
    }
  }, []);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BX_LAST_BOOT }} />
      <div className={`bx-only bx-last-slot ${className}`} data-place={pick ? "return-card" : undefined}>
        {pick && (
          <a
            href={pick.href}
            onClick={() => {
              try {
                track("return_card", { k: "click" });
              } catch {}
            }}
            className="bx-last-card"
          >
            {pick.img ? <img src={pick.img} alt={pick.n} width={48} height={48} loading="lazy" decoding="async" className="bx-last-img" /> : null}
            <span className="bx-last-text">
              <span className="bx-last-kicker">Still looking at</span>
              <span className="bx-last-name">{pick.n}?</span>
            </span>
            <span className="bx-last-go">See today&apos;s prices →</span>
          </a>
        )}
      </div>
    </>
  );
}

/** On a sealed product page: remember it for the return card. Renders nothing. */
export function RememberSealed({ slug, name, href, img }: { slug: string; name: string; href: string; img?: string | null }) {
  useEffect(() => {
    rememberSealed({ slug, n: name, href, img: img ?? null });
  }, [slug, name, href, img]);
  return null;
}
