"use client";

import type { ComponentProps } from "react";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { useCountry } from "../CountryProvider";
import { PremiumPeek } from "../plans/PremiumPeek";

/** The cached homepage holds every market's few rows; the visitor's own is picked here. */
export function HomePremiumPeek({ byMarket }: { byMarket: Record<string, ComponentProps<typeof PremiumPeek>["views"]> }) {
  const { country } = useCountry();
  const views = byMarket[country] ?? byMarket[DEFAULT_COUNTRY];
  return views ? <PremiumPeek key={country} views={views} /> : null;
}
