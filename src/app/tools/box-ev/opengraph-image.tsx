import { isPreorderSetCode, type SetInfo } from "@/lib/constants";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { NO_BOOSTER_SETS } from "@/lib/box-ev";
import { newestFirst } from "@/lib/pack-deal";
import { getSealedGroups } from "@/lib/sealed-import";
import { CardFan } from "@/lib/og/cards-og";
import { inlinePhoto, ogImage } from "@/lib/og/kit-og";
import { setOg } from "@/lib/og/set-og-data";

// The box calculator's link picture: the newest set's own booster box with two of its dearest cards behind it (2026-12-22). No
// value in it: a box's cards lose half their price in a set's first weeks, and a platform keeps its copy of the picture.
export const runtime = "nodejs"; // Prisma needs the Node runtime
export const revalidate = 86400;
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "A Riftbound booster box and two of the cards inside it, on RiftCompare";

async function boxPhoto(set: SetInfo): Promise<string | null> {
  const groups = await getSealedGroups(DEFAULT_COUNTRY).catch(() => []);
  return inlinePhoto(groups.find((g) => g.setCode === set.code && g.productType === "Booster Box")?.imageUrl);
}

export default async function Image() {
  const set = newestFirst().find((s) => !isPreorderSetCode(s.code) && !NO_BOOSTER_SETS.has(s.code));
  const [product, cards] = set ? await Promise.all([boxPhoto(set), setOg(set, 3)]) : [null, null];
  return ogImage(
    <CardFan
      kicker="Booster box calculator"
      title="Is a Riftbound box worth opening?"
      line="What the cards inside sell for, against the price of the box"
      arts={cards?.arts ?? []}
      product={product}
    />,
  );
}
