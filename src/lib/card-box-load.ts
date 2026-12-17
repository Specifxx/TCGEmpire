import { affiliateUrl, isPaidLink } from "./affiliate";
import { isPreorderSetCode } from "./constants";
import type { Country } from "./country";
import { pickSetBox, type SetBox } from "./card-box-pick";
import { SHELF_MARKETS } from "./home-box-load";
import { getPreorderGroups, getSealedGroups } from "./sealed-import";

/**
 * cb1 (lib/card-box-boot.ts): the card's set's booster box in every market. Reads the self-caching sealed groups (the same reads
 * the home shelf and the sealed pages make), so it adds no query and reads no cookie or header (the card page stays one CDN
 * copy). A pre-order set reads the pre-order side. Never throws: a market that fails has no block.
 */
export async function getSetBoxes(setCode: string | null | undefined): Promise<Partial<Record<Country, SetBox>>> {
  if (!setCode) return {};
  const preorder = isPreorderSetCode(setCode);
  const isPaid = (retailer: string, url: string) => isPaidLink(affiliateUrl(url, retailer, "/"));
  const entries = await Promise.all(
    SHELF_MARKETS.map(async (c) => {
      try {
        const groups = await (preorder ? getPreorderGroups(c) : getSealedGroups(c));
        return [c, pickSetBox(groups, setCode, preorder, isPaid)] as const;
      } catch {
        return [c, null] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, b]) => b)) as Partial<Record<Country, SetBox>>;
}
