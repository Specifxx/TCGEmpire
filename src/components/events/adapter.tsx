"use client";

// RiftCompare's side of the events kit: its region and its click counter (its look is ./look.ts).
import { trackEvent } from "@/lib/analytics";
import { useCountry } from "@/components/CountryProvider";
import type { Region } from "@/lib/events/kit";

export const SITE_TAG = "riftcompare.com";
export const track = (name: string, params: Record<string, string>) => trackEvent(name, params);
export function useVisitorRegion(): Region {
  return useCountry().country as Region;
}
