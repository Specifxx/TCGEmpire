"use client";

// Apple's own "Download on the App Store" badge (public/app-store-badge.svg, from developer.apple.com, never redrawn or recoloured:
// Apple's marketing guidelines; 40px tall at least, a quarter of its height kept clear). Draws nothing until the app is live
// (lib/app-store.ts). The home page shows it under the hero; the footer's steps aside there, so a page carries one badge.
import { track } from "@vercel/analytics";
import { APPLE_CREDIT, appStoreUrl } from "@/lib/app-store";

export function AppStoreBadge({ place, className = "" }: { place: "hero" | "footer"; className?: string }) {
  const url = appStoreUrl();
  if (!url) return null;
  return (
    <div data-app-badge={place} className={className}>
      {place === "footer" && <style>{`body:has([data-app-badge="hero"]) [data-app-badge="footer"] .app-badge-link { display: none }`}</style>}
      <a
        href={url}
        rel="noopener"
        className="app-badge-link inline-block p-3"
        onClick={() => {
          try {
            track("app_store_click", { place });
          } catch {
            /* analytics never gets in the way of the click */
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/app-store-badge.svg" alt="Download the RiftCompare card scanner on the App Store" width={144} height={48} className="h-12 w-36" />
      </a>
      {place === "footer" && <p className="mt-1 px-3 text-[11px] leading-4 opacity-80">{APPLE_CREDIT}</p>}
    </div>
  );
}
