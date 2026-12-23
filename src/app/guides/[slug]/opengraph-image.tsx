import { getArticle, getArticles } from "@/lib/articles";
import { articleSharePhotos } from "@/lib/article-photo";
import { articleOgImage } from "@/lib/og/article-og";

// A real card or product photo beside the title (owner, 2026-12-18; lib/og/article-og.tsx).
export function generateStaticParams() {
  return getArticles("guide").map((a) => ({ slug: a.slug }));
}

export const alt = "RiftCompare Guide";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

export default async function Image({ params }: { params: { slug: string } }) {
  const a = getArticle(params.slug);
  return articleOgImage({
    kicker: "Guide",
    title: a?.title ?? "Riftbound Guide",
    excerpt: a?.excerpt ?? "",
    footer: `${a?.readMins ?? 5} min read`,
    photoSrcs: a ? articleSharePhotos(a).map((p) => p.src) : [],
  });
}
