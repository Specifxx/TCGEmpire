import { getBlogPost } from "@/lib/posts";
import { articleSharePhotos } from "@/lib/article-photo";
import { articleOgImage } from "@/lib/og/article-og";

// A real card or product photo beside the title (owner, 2026-12-18; lib/og/article-og.tsx).
export const runtime = "nodejs";
export const alt = "RiftCompare Blog";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: { slug: string } }) {
  const a = await getBlogPost(params.slug);
  const date = a?.date
    ? new Date(a.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "";
  return articleOgImage({
    kicker: "Blog",
    title: a?.title ?? "RiftCompare Blog",
    excerpt: a?.excerpt ?? "",
    footer: date,
    photoSrcs: a ? articleSharePhotos(a).map((p) => p.src) : [],
  });
}
