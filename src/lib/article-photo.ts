// Every guide and blog post shows a REAL photo (owner, 2026-12-18: "make sure all the guides we output have an
// image thumbnail of an actual product or card or item ... a requirement for any guide or blog we write in the
// future"). An article's hero stays when it is already a photo of a card or product; otherwise the first photo
// in src/content/article-photos.ts (written by scripts/article-photos.ts) replaces it, so the guide and blog
// cards, the article's header picture, the homepage editorial band, the JSON-LD and the link preview all show
// a real card or product. Never a drawn text cover, generic illustration or AI art.
import { ARTICLE_PHOTOS, type ArticlePhoto } from "../content/article-photos";
import type { Article } from "./articles";

// Our own /blog/ files that ARE photos of cards or products (the rest there are drawn text covers).
const REAL_BLOG_FILES = new Set([
  "astral-heron-ven044.jpg",
  "radiance-summoner-skirmish-ahri-playmat.jpg",
  "radiance-summoner-skirmish-akali-playmat.jpg",
  "riftbound-heartsteel-cards.jpg",
  "riftbound-heartsteel-overnumbered.jpg",
  "riftbound-kda-cards.jpg",
  "riftbound-kda-couture-collection.jpg",
  "riftbound-metal-cards.jpg",
  "riftbound-radiance-preview-week-one.jpg",
  "riftbound-radiance-promo-cards.jpg",
  "riftbound-radiance-seraphine-signature.jpg",
  "riftbound-radiance-signature-cards.jpg",
  "where-to-buy-riftbound-radiance.jpg",
]);

/** True when `src` is a photo of a real card or product (card art, a store or TCGplayer product photo). */
export function isRealPhoto(src: string | undefined): boolean {
  if (!src) return false;
  if (/^https:\/\/(cdn\.riftscribe\.gg\/cards|tcgplayer-cdn\.tcgplayer\.com\/product|cdn\.shopify\.com)\//.test(src)) return true;
  if (/^https:\/\/cmsassets\.rgpub\.io\/.*game_data_live/.test(src)) return true;
  if (/^\/(radiance-spoilers|signature-cards|collab-cards|legacy-reveals|legacy-spoilers|legacy-legends|nexus-night-promos|t1-worlds-cards|card-images)\//.test(src)) return true;
  const blog = src.match(/^\/blog\/([^/?#]+)$/);
  return !!blog && REAL_BLOG_FILES.has(blog[1]);
}

/** The article's real photos, best first: its own hero when it is one, then its entry in ARTICLE_PHOTOS. */
export function articlePhotos(a: Pick<Article, "slug" | "hero">): ArticlePhoto[] {
  const own = a.hero && isRealPhoto(a.hero.src) ? [a.hero] : [];
  const seen = new Set(own.map((p) => p.src));
  return [...own, ...(ARTICLE_PHOTOS[a.slug] ?? []).filter((p) => !seen.has(p.src))];
}

const drawable = (p: ArticlePhoto) => /\.(jpe?g|png)(\?|$)/i.test(p.src);

/** The photos the share image can draw (JPG or PNG: satori has no WebP), best first. */
export function articleSharePhotos(a: Pick<Article, "slug" | "hero">): ArticlePhoto[] {
  return articlePhotos(a).filter(drawable);
}

/** The first photo the share image can draw. */
export function articleSharePhoto(a: Pick<Article, "slug" | "hero">): ArticlePhoto | null {
  return articleSharePhotos(a)[0] ?? null;
}

export function withRealPhoto(a: Article): Article {
  const [first] = articlePhotos(a);
  return first && first !== a.hero ? { ...a, hero: first } : a;
}
