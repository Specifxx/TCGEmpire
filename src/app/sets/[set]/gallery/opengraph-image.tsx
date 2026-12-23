import { setBySlug } from "@/lib/constants";
import { releaseDateLabel } from "@/lib/release-calendar";
import { CardWall } from "@/lib/og/cards-og";
import { OG_RETRY, ogImage, orHomePicture } from "@/lib/og/kit-og";
import { setOg } from "@/lib/og/set-og-data";

// The gallery's link picture is a wall of its cards (2026-12-22): the newest reveals while the set is being shown.
export const runtime = "nodejs"; // Prisma needs the Node runtime
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "Six cards from this Riftbound set's card gallery on RiftCompare";

export default function Image({ params }: { params: { set: string } }) {
  return orHomePicture(() => draw(params.set));
}

async function draw(slug: string) {
  const set = setBySlug(slug);
  if (!set) return ogImage(<CardWall kicker="Riftbound" title="Card gallery" line="Every card on one page" arts={[]} />);
  const { preview, count, arts, failed } = await setOg(set, 6, { released: true });
  const out = preview ? releaseDateLabel(set.releasedOn) : null;
  return ogImage(
    <CardWall
      kicker="Riftbound card gallery"
      title={set.name}
      line={preview ? "Every card shown so far" : "Every card on one page"}
      sub={preview ? [count ? `${count} cards` : "", out ? `out ${out}` : ""].filter(Boolean).join(" · ") : "Full card images, with today's prices"}
      arts={arts}
    />,
    failed ? OG_RETRY : undefined,
  );
}
