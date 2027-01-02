"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { startTikTokPixel, tiktokTrack } from "@/lib/tiktok-pixel";
import { pageClass, VS_EVENT } from "@/lib/visit-signals";

// Tells TikTok which of its own ad visitors opened a product or pressed a buy button. Nothing loads for anyone else: lib/tiktok-pixel.ts.
export function TikTokPixel() {
  const pathname = usePathname();
  const quickViewAt = useRef(-Infinity);
  const searched = useRef(false);

  useEffect(() => {
    if (!startTikTokPixel()) return;
    const onStep = (e: Event) => {
      const step = (e as CustomEvent<string>).detail;
      if (step === "qv") quickViewAt.current = Date.now();
      // Every keystroke says "search": one is enough.
      if (step === "search") {
        if (searched.current) return;
        searched.current = true;
      }
      tiktokTrack(step);
    };
    window.addEventListener(VS_EVENT, onStep);
    return () => window.removeEventListener(VS_EVENT, onStep);
  }, []);

  // A product page. A quick view puts the product's address in the bar too, and has already been counted.
  useEffect(() => {
    if (!pathname || pageClass(pathname, ["card", "sealed"]) !== "product") return;
    const t = window.setTimeout(() => {
      if (Date.now() - quickViewAt.current > 2000) tiktokTrack("product");
    }, 600);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return null;
}
