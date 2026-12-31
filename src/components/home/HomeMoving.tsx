import { COUNTRIES, COUNTRY_LIST, type Country } from "@/lib/country";
import { readGold } from "@/lib/gold-file";
import { movingBoards, type CaseRow } from "@/lib/home-moving";
import type { TopDeals } from "@/lib/top-deals";
import { MovingBoards } from "./MovingBoards";

/**
 * The home page's one section of moving prices (owner, 2026-12-28: "have all of that inside the see what's moving before you buy ... and get
 * rid of the need to have multiple of the same thing"). It took the place of the boxes shelf, Today's Top Deals and the Premium block.
 * Prepared files and the page's own cached deals only, no query. Every market's boards ride in the cached page; the browser picks one.
 */
export function HomeMoving({ dealsByCountry, casesByCountry = {} }: { dealsByCountry: Record<Country, TopDeals>; casesByCountry?: Partial<Record<Country, CaseRow[]>> }) {
  const byMarket = Object.fromEntries(COUNTRY_LIST.map((c) => [c.code, movingBoards(readGold(c.code), dealsByCountry[c.code], COUNTRIES[c.code].currency, casesByCountry[c.code])]));
  return <MovingBoards byMarket={byMarket} />;
}
