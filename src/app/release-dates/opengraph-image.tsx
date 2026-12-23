import { setByCode } from "@/lib/constants";
import { latestRelease, nextDatedRelease, releaseDateLabel } from "@/lib/release-calendar";
import { CardFan } from "@/lib/og/cards-og";
import { ogImage } from "@/lib/og/kit-og";
import { setOg } from "@/lib/og/set-og-data";

// The release calendar's link picture: the next set with a date, and its cards (2026-12-22). With nothing dated ahead, the set
// that is out.
export const runtime = "nodejs"; // Prisma needs the Node runtime
export const revalidate = 21600; // the page's own
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "The next Riftbound set and its release date, on RiftCompare";

export default async function Image() {
  const next = nextDatedRelease();
  const entry = next ?? latestRelease();
  const set = entry?.code ? setByCode(entry.code) : undefined;
  const date = releaseDateLabel(entry?.date);
  return ogImage(
    <CardFan
      kicker="Riftbound release dates"
      title={entry?.name ?? "Every set"}
      line={date ? `${next ? "Out" : "Out since"} ${date}` : "Every set's date, in order"}
      sub={date ? "Every set's date, in order" : null}
      arts={set ? (await setOg(set, 3)).arts : []}
    />,
  );
}
