import { setBySlug } from "@/lib/constants";
import { releaseDateLabel } from "@/lib/release-calendar";
import { CardFan } from "@/lib/og/cards-og";
import { OG_RETRY, ogImage, orHomePicture } from "@/lib/og/kit-og";
import { setOg } from "@/lib/og/set-og-data";

// A set's link picture: three of its real cards beside its name (2026-12-22). The newest reveals while the set is being shown,
// its dearest cards once it is out. No price: a platform keeps its own copy of the picture for as long as the post stands.
export const runtime = "nodejs"; // Prisma needs the Node runtime
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "Cards of this Riftbound set on RiftCompare, with the card list and prices";

export default function Image({ params }: { params: { set: string } }) {
  return orHomePicture(() => draw(params.set));
}

async function draw(slug: string) {
  const set = setBySlug(slug);
  if (!set) return ogImage(<CardFan kicker="Riftbound" title="Every set" line="Every card, every price" arts={[]} />);
  const { preview, count, arts, failed } = await setOg(set, 3);
  const out = preview ? releaseDateLabel(set.releasedOn) : null;
  return ogImage(
    <CardFan
      kicker="Riftbound"
      title={set.name}
      line={preview ? `${count ? "Card list" : "Release date"} and pre-order prices` : "Every card, every price"}
      sub={preview ? [count ? `${count} cards so far` : "", out ? `${count ? "out" : "Out"} ${out}` : ""].filter(Boolean).join(" · ") : "Compared across stores every day"}
      arts={arts}
    />,
    failed ? OG_RETRY : undefined,
  );
}
