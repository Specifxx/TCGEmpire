"use client";

import { useCallback } from "react";
import { usePremiumPage } from "./usePremiumPage";
import { useMe } from "@/lib/use-me";

// ONE HOOK FOR THE "VISIBLE, LOCKED" PREMIUM FILTERS (owner, 2026-12-03: make
// the advanced filters Premium so people have a reason to buy). The rule it
// enforces is the owner's: a free visitor SEES the control, with a lock, and
// pressing it goes to /premium (owner, 2026-12-30); it is never hidden and never a dead
// end. Premium members (any paid tier) get the control as an ordinary one.
//
// `surface` is a `gate:<feature>` name from lib/premium-surface.ts, so the
// press is an upgrade_dialog_open { feature } (the locked-feature click), the
// plan click is upgrade_cta_click { feature }, and the surface rides into
// checkout and onto the subscription's metadata (the upgrade itself). Nothing
// new is sent; lib/upgrade-intent.ts maps the surface to its feature name.
//
// Until /api/me has answered nobody is shown a lock and a press does nothing,
// so a member never sees a lock flash and a free visitor cannot slip through
// in the first moments: the controls only change what is SHOWN, never data.
export function useFeatureGate(surface: string): { locked: boolean; ready: boolean; press: (run: () => void) => void } {
  const { open } = usePremiumPage();
  const { premium, loaded } = useMe();
  const locked = loaded && !premium;
  const press = useCallback(
    (run: () => void) => {
      if (!loaded) return;
      if (premium) run();
      else open(surface);
    },
    [loaded, premium, open, surface],
  );
  return { locked, ready: loaded, press };
}

/** A small padlock for locked controls (decorative: the button's label says what it is). */
export function LockIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={className} fill="currentColor">
      <path d="M11 6V4.5a3 3 0 0 0-6 0V6H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1Zm-4.5 0V4.5a1.5 1.5 0 0 1 3 0V6h-3Z" />
    </svg>
  );
}
