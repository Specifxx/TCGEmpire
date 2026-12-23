import { getArticle } from "@/lib/articles";
import { getBlogPost } from "@/lib/posts";
import { articleSharePhotos } from "@/lib/article-photo";
import { articleOgImage } from "@/lib/og/article-og";
import { CardWall } from "@/lib/og/cards-og";
import { OG_RETRY, ogImage, orHomePicture } from "@/lib/og/kit-og";
import { legacyReveals } from "@/lib/og/reveals-picture";
import { leadReveals, revealArts } from "@/lib/og/set-og-data";
import { formatDayUtc } from "@/lib/format";
import { chaseItems, newestRevealDay } from "@/lib/reveals/legacy-items";
import { revealDayLabel } from "@/lib/reveals/legacy";

// A real card or product photo beside the title (owner, 2026-12-18; lib/og/article-og.tsx). The two posts that fill themselves
// from the Legacy reveal log show their newest cards instead, the same ones the page opens with (2026-12-22).
export const runtime = "nodejs";
export const alt = "RiftCompare Blog";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

const day = (iso: string) => formatDayUtc(new Date(`${iso.slice(0, 10)}T00:00:00Z`), true);

async function revealsImage(kind: "legacy" | "legacy-chase") {
  const all = await legacyReveals().catch(() => []);
  const items = kind === "legacy-chase" ? chaseItems(all) : all;
  const lead = (kind === "legacy-chase" ? items : leadReveals(items)).slice(0, 6);
  const arts = await revealArts(lead, 6);
  const newest = newestRevealDay(items);
  if (arts.length < 3 || !newest) return null;
  return ogImage(
    <CardWall
      kicker="Riftbound"
      title={kind === "legacy-chase" ? "Legacy chase cards" : "Legacy spoilers"}
      line={kind === "legacy-chase" ? "Every Signature, overnumbered card and alternate art so far" : "Every card shown so far, newest first"}
      sub={`${items.length} cards · latest ${revealDayLabel(newest)}`}
      arts={arts}
    />,
    arts.length < lead.length ? OG_RETRY : undefined,
  );
}

export default function Image({ params }: { params: { slug: string } }) {
  return orHomePicture(() => draw(params.slug));
}

async function draw(slug: string) {
  const reveals = getArticle(slug)?.reveals;
  const wall = reveals ? await revealsImage(reveals) : null;
  if (wall) return wall;
  const a = await getBlogPost(slug);
  const updated = a?.updated && a.updated > a.date ? a.updated : null;
  return articleOgImage({
    kicker: "Blog",
    title: a?.title ?? "RiftCompare Blog",
    excerpt: a?.excerpt ?? "",
    footer: a ? (updated ? `Updated ${day(updated)}` : day(a.date)) : "",
    photoSrcs: a ? articleSharePhotos(a).map((p) => p.src) : [],
  });
}
