import { getPreorderShelves } from "@/lib/preorder-shelf";
import { LEGACY_SET_CODE, isBeforeLegacyRelease } from "@/lib/sets/legacy";
import { PreorderShelf } from "./PreorderShelf";

/** Legacy's case, box, Vault Bundle and decks on eBay and TCGplayer, on any page its readers land on. Nothing from release day. */
export async function LegacyPreorderShelf({ page, pageType, id, className }: { page: string; pageType: string; id?: string; className?: string }) {
  if (!isBeforeLegacyRelease()) return null;
  const shelves = await getPreorderShelves(LEGACY_SET_CODE).catch(() => ({}));
  return <PreorderShelf shelves={shelves} setName="Legacy" outOn="29 January 2027" moreHref={page === "/legacy-preorders" ? null : "/legacy-preorders"} page={page} pageType={pageType} id={id} className={className} />;
}
