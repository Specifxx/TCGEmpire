import { setByCode } from "@/lib/constants";
import { openableSets } from "@/lib/pack-deal";
import { packPool } from "@/lib/pack-pool";
import { CardFan } from "@/lib/og/cards-og";
import { ogImage } from "@/lib/og/kit-og";
import { setOg } from "@/lib/og/set-og-data";

// The virtual packs' link picture: cards of the set the page opens on (2026-12-22). A shared pull (?v=) names its own picture in
// the page's metadata, which switches this one off.
export const runtime = "nodejs"; // Prisma needs the Node runtime
export const revalidate = 86400;
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "Open a virtual Riftbound booster pack on RiftCompare, free";

export default async function Image() {
  const [newest] = await openableSets(packPool).catch(() => []);
  const set = newest ? setByCode(newest.code) : undefined;
  return ogImage(
    <CardFan
      kicker="Free to play"
      title="Open a virtual Riftbound pack"
      line="Real cards at Riot's own odds, each with today's price"
      arts={set ? (await setOg(set, 3)).arts : []}
    />,
  );
}
