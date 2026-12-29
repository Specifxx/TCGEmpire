"use client";
// What the home page's scroll story and its tap-to-try searches need from this site: its link, the market on screen and its click event.
import { useCountry } from "@/components/CountryProvider";
import { trackEvent } from "@/lib/analytics";

export { default as StoryLink } from "next/link";

/** The page's own market, else the visitor's. */
export function useStoryKey(only?: string): string {
  const { country } = useCountry();
  return only ?? country;
}

/** Counted with the rest of the home page: story:step:2, story:open, story:try:1. */
export const storyEvent = (k: string) => trackEvent("home_moving", { k: `story:${k}` });
