"use client";
import { useRef, type ReactNode } from "react";

/** Marks the visitor's region on the wrapper before the page is drawn: ?m=, the time zone, else the US. CSS shows that region's panel. */
const PICK = `(function(e){var r="";try{r=(new URLSearchParams(location.search).get("m")||"").toUpperCase()}catch(x){}var z="";try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(x){}var h=(e.getAttribute("data-have")||"").split(",");if(h.indexOf(r)<0)r=/^(Australia|Antarctica\\/Macquarie)/.test(z)?"AU":/^Pacific\\/(Auckland|Chatham)/.test(z)?"NZ":/^Europe\\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)/.test(z)?"UK":/^Europe\\//.test(z)?"EU":/^(Canada\\/|America\\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Montreal|Regina|St_Johns|Moncton|Calgary|Whitehorse|Iqaluit))/.test(z)?"CA":"US";if(h.indexOf(r)<0)r=h[0];e.setAttribute("data-r",r)})(document.currentScript.parentNode)`;

/**
 * The page's regions: every region's prices are in the HTML, and one attribute on this wrapper says which is on show. A tap on any
 * [data-pick] inside changes it; one inside the hero also moves down to the prices.
 */
export function RegionBoard({ have, className, children }: { have: readonly string[]; className: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={root}
      className={className}
      data-r={have[0]}
      data-have={have.join(",")}
      suppressHydrationWarning
      onClick={(e) => {
        const button = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]");
        if (!button || !root.current) return;
        root.current.setAttribute("data-r", button.dataset.pick!);
        if (button.dataset.go !== undefined) document.getElementById("prices")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }}
    >
      <script dangerouslySetInnerHTML={{ __html: PICK }} />
      {children}
    </div>
  );
}
