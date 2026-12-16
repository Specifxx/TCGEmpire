import { unstable_cache } from "next/cache";
import { getPopularCards } from "./cheapest-cards";
import { CONTENT_TAG } from "./revalidate-content";

/** One card a new member can watch with one tap from the welcome checklist (components/WelcomeChecklist.tsx). */
export interface WelcomePick {
  id: string;
  name: string;
  image: string | null;
}

/**
 * The three most-searched priced singles worth US$5 or more (getPopularCards, the homepage's own signal), held a day.
 * The checklist's "Watch a card" step only had a search box: a new member had to think of a card first, and accounts that set
 * nothing come back a third as often as those with a watch (registered-users read, 11 Dec 2026). The dashboard and profile are
 * per-user pages, so the read is cached here once a day for everyone (no per-request query), and a failure gives no picks.
 */
export const getWelcomePicks = (): Promise<WelcomePick[]> =>
  unstable_cache(
    async () => (await getPopularCards(3, "US", undefined, 500)).map((c) => ({ id: c.id, name: c.name, image: c.imageThumbUrl ?? c.imageUrl })),
    ["welcome-picks-us"],
    { revalidate: 86400, tags: [CONTENT_TAG] },
  )().catch(() => []);
