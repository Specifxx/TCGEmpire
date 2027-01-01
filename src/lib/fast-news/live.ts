// The watcher's ban waves on the live site minutes after it commits them, without a release (2027-01-01, docs/fast-news.md). The
// same arrangement as the Legacy reveal log (reveals/legacy-live.ts, which says why each part is there): main's files through
// unstable_cache, kept a day, purged by /api/revalidate?scope=fast-news; a failed read throws, is never cached, and the page draws
// the copy its release was built with.
import { unstable_cache } from "next/cache";
import rawDetails from "./data/ban-details.json";
import { ARTICLES, getArticle, type Article } from "@/lib/articles";
import { BUNDLED_WAVES, HAND_BANNED_CARDS, HAND_UPDATED, type BannedCard } from "@/lib/banlist";
import { guideWithWaves, waveArticle, type BanDetails, type BanNews } from "@/lib/fast-news/article";
import { lastUpdated, parseWaves, withWaveCards } from "@/lib/fast-news/waves";

export const FAST_NEWS_TAG = "fast-news";

const MAIN = "https://raw.githubusercontent.com/Specifxx/TCGEmpire/main/src/lib/fast-news/data";

async function readMain(file: string): Promise<unknown> {
  const res = await fetch(`${MAIN}/${file}`, { signal: AbortSignal.timeout(4_000) });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.json();
}

export function parseDetails(json: unknown): BanDetails {
  const details = (json as { details?: unknown } | null)?.details;
  if (!details || typeof details !== "object") throw new Error("ban-details.json has no details");
  return Object.fromEntries(
    Object.entries(details as BanDetails)
      .filter(([, d]) => d && typeof d.facts === "object" && typeof d.quotes === "object")
      .map(([slug, d]) => [slug, d]),
  );
}

const BUNDLED: BanNews = { waves: BUNDLED_WAVES, details: parseDetails(rawDetails) };

const liveNews = unstable_cache(
  async (): Promise<BanNews> => {
    const [waves, details] = await Promise.all([readMain("bans.json").then(parseWaves), readMain("ban-details.json").then(parseDetails)]);
    return { waves, details };
  },
  ["fast-news-bans-v1"],
  { revalidate: 86_400, tags: [FAST_NEWS_TAG] },
);

export async function getBanNews(): Promise<BanNews> {
  const live = await liveNews().catch(() => null);
  return live && live.waves.length >= BUNDLED.waves.length ? live : BUNDLED;
}

/** The ban list as of now. */
export async function getLiveBans(): Promise<{ cards: BannedCard[]; updated: string }> {
  const { waves } = await getBanNews();
  return { cards: withWaveCards(HAND_BANNED_CARDS, waves), updated: lastUpdated(HAND_UPDATED, waves) };
}

/** The waves' posts, newest first. A hand-written post at the same address replaces the watcher's. */
export async function getWaveArticles(): Promise<Article[]> {
  const news = await getBanNews();
  return news.waves.filter((w) => !ARTICLES.some((a) => a.slug === w.slug)).map((w) => waveArticle(news, w));
}

/** getArticle, with what the watcher knows: a wave's post, or the ban guide brought up to date. */
export async function getLiveArticle(slug: string): Promise<Article | null> {
  const written = getArticle(slug);
  if (written) return guideWithWaves(written, await getBanNews());
  return (await getWaveArticles()).find((a) => a.slug === slug) ?? null;
}
