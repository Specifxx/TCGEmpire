import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { LEGACY_SIGNATURES_SLUG, LEGACY_SPOILERS_SLUG } from "@/lib/reveals/legacy-items";
import { LEGACY_REVEALS_TAG } from "@/lib/reveals/legacy-live";
import { BANLIST_SLUG } from "@/lib/banlist";
import { FAST_NEWS_TAG } from "@/lib/fast-news/live";
import { WAVE_SLUG } from "@/lib/fast-news/waves";
import { importPurgeIsNoop, revalidateContent } from "@/lib/revalidate-content";

// On-demand ISR revalidation, called by the price-import job (GitHub Actions
// `refresh-prices.yml`, and the Vercel-cron route) once new prices land. This lets
// the public pages use a 24h revalidate fallback instead of a short timer, so
// Postgres is read ~twice a day (per import) rather than continuously — the fix for
// the Neon public-transfer allowance.
//
// AUTH: reuses CRON_SECRET (the same token that guards /api/cron/refresh-prices), so
// there is no NEW secret to create — just expose the existing one to the caller.
// Fails CLOSED when the secret is unset: an open endpoint would let anyone force
// mass regenerations, which would INCREASE DB reads (the opposite of the goal).
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;
  // Also accept ?token= for schedulers that can't set headers (kept out of any
  // indexable surface; this route is under the robots-disallowed /api).
  return new URL(req.url).searchParams.get("token") === secret;
}

async function handle(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // A Legacy card was committed to main (legacy-reveals-live.yml): the spoilers post and its feed read the reveal log from
  // there, so this one purge does change them in files mode too, and it touches nothing else.
  if (new URL(req.url).searchParams.get("scope") === LEGACY_REVEALS_TAG) {
    const paths = [`/blog/${LEGACY_SPOILERS_SLUG}`, `/blog/${LEGACY_SIGNATURES_SLUG}`, "/sets/legacy/gallery", "/feeds/legacy-reveals.xml"];
    revalidateTag(LEGACY_REVEALS_TAG);
    for (const p of paths) revalidatePath(p);
    return NextResponse.json({ ok: true, revalidated: paths, at: new Date().toISOString() });
  }
  // Riot announced bans and the watcher committed them (fast-news-watch.yml, docs/fast-news.md): the post, the ban guide and the
  // lists that name posts read them from main, and nothing else changes. `slug` is the new post.
  if (new URL(req.url).searchParams.get("scope") === FAST_NEWS_TAG) {
    const slug = new URL(req.url).searchParams.get("slug") ?? "";
    const paths = [
      ...(WAVE_SLUG.test(slug) ? [`/blog/${slug}`, `/blog/${slug}/opengraph-image`, `/llm/blog/${slug}`] : []),
      `/guides/${BANLIST_SLUG}`,
      `/llm/guides/${BANLIST_SLUG}`,
      "/blog",
      "/feed.xml",
      "/feed.json",
      "/news-sitemap.xml",
      "/sitemaps/content.xml",
    ];
    revalidateTag(FAST_NEWS_TAG);
    for (const p of paths) revalidatePath(p);
    return NextResponse.json({ ok: true, revalidated: paths, at: new Date().toISOString() });
  }
  // Files mode: the pages serve the release's snapshot, so a purge would only
  // re-render them with the same data (lib/revalidate-content.ts). 202, not 200:
  // refresh-prices.yml reads anything but 200 as "not purged" and gives the paid
  // alert pass its own fresh read (?fresh=1), exactly as on a skipped morning run.
  if (importPurgeIsNoop() && new URL(req.url).searchParams.get("force") !== "1") {
    return NextResponse.json(
      { ok: true, skipped: "PUBLIC_DATA_MODE=files: pages change only with a release", at: new Date().toISOString() },
      { status: 202 },
    );
  }
  const revalidated = revalidateContent();
  return NextResponse.json({ ok: true, revalidated, at: new Date().toISOString() });
}

export const GET = handle;
export const POST = handle;
