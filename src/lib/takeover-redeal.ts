// RiftCompare's pop-up went back to TCGplayer and eBay 50/50 on 20 Dec 2026 (owner's card). Pure apart from `storage`.

export const REDEAL_KEY = "tko-redeal";
export const REDEAL_ID = "2026-12-20";
/**
 * Every browser seen 19-20 Dec kept "tcgplayer" (the only arm then), and kitArm keeps a kept arm forever, so without this the split
 * would reach only new browsers. Once per browser: a kept "tcgplayer" is dealt again between the two stores (never into the holdout,
 * so the holdout cohort stays as it was); a kept "hold" or "ebay" is left alone. Pure apart from `storage`.
 */
export function redealOnce(storage: Pick<Storage, "getItem" | "setItem">, rand: () => number = Math.random): void {
  try {
    if (storage.getItem(REDEAL_KEY) === REDEAL_ID) return;
    storage.setItem(REDEAL_KEY, REDEAL_ID);
    if (storage.getItem("tko-arm") === "tcgplayer") storage.setItem("tko-arm", rand() < 0.5 ? "tcgplayer" : "ebay");
  } catch {
    /* storage refused */
  }
}
