"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { dfn1Page } from "@/lib/deal-finder-name";

// dfn1's counting (lib/deal-finder-name.ts): the visit once, and the Deal Finder / Premium page once each. In the root layout.
export function DealFinderNameTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) dfn1Page(pathname);
  }, [pathname]);
  return null;
}
