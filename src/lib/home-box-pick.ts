import type { SealedOffer } from "./sealed-offers";

/** One sealed product with its offers, as the box pickers read it (lib/card-box-pick.ts). The home page's own shelf of boxes (hb1) ended
 * 2026-12-28. */
export interface ShelfGroup {
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  imageUrl: string | null;
  listings: (SealedOffer & { retailer: string; retailerName: string; url: string })[];
}
