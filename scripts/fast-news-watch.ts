/**
 * Reads Riot's news list and card gallery and writes what is new into src/lib/fast-news/data (docs/fast-news.md). Run every
 * ten minutes by scripts/fast-news-watch.sh (fast-news-watch.yml), which commits the files and refreshes the pages that read them.
 *
 *   npx tsx scripts/fast-news-watch.ts            # write
 *   DRY_RUN=1 npx tsx scripts/fast-news-watch.ts  # print only
 *   REPLAY=1 ...                                  # a dry run over every ban post in Riot's list, old ones included
 *
 * No model, no secret, three page reads at most in an ordinary run. Anything it does not understand is a line in problems.json and
 * nothing on the site. It exits 0 for that and for a failed read: the ops check "Fast news from Riot" is what says so.
 */
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HAND_BANNED_CARDS, HAND_UPDATED } from "../src/lib/banlist";
import { SETS } from "../src/lib/constants";
import type { BanDetails } from "../src/lib/fast-news/article";
import { mergeGallery, parseGallery } from "../src/lib/fast-news/gallery";
import { isBanHeadline, NotUnderstood } from "../src/lib/fast-news/parse-ban";
import type { CatalogueRow } from "../src/lib/fast-news/match-card";
import { parseWaves, type BanWave } from "../src/lib/fast-news/waves";
import { articleOf, buildWave, galleryOf, newsItems, type NewsItem } from "../src/lib/fast-news/riot-pages";
import { isBeforeLegacyRelease, LEGACY_SET_CODE } from "../src/lib/sets/legacy";

const ROOT = process.cwd();
const DATA = join(ROOT, "src/lib/fast-news/data");
const NEWS = "https://playriftbound.com/en-us/news/";
const GALLERY = "https://playriftbound.com/en-us/card-gallery/";
const UA = "RiftCompareNews/1.0 (+https://riftcompare.com)";
const DRY = process.env.DRY_RUN === "1" || process.env.REPLAY === "1";
const REPLAY = process.env.REPLAY === "1";
const NOW = new Date();
const DAY = 86_400_000;

/** Addresses our hand-written articles use, read off the source: importing them would need the whole site's packages. */
function articleSlugs(): string[] {
  const dir = join(ROOT, "src/lib/content");
  const files = [join(ROOT, "src/lib/articles.ts"), ...readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => join(dir, f))];
  return files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/^\s*slug: "([a-z0-9-]+)"/gm)].map((m) => m[1]));
}

const read = (file: string) => JSON.parse(readFileSync(join(DATA, file), "utf8"));
async function page(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}
function output(name: string, value: string) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
/** Writes `key` into a data file beside its note, and says whether it changed. */
function save(file: string, key: string, value: unknown): boolean {
  const old = read(file);
  if (JSON.stringify(old[key]) === JSON.stringify(value)) return false;
  if (!DRY) writeFileSync(join(DATA, file), `${JSON.stringify({ ...old, [key]: value }, null, 2)}\n`);
  return true;
}

async function bans(): Promise<{ changed: boolean; slug: string }> {
  const held: BanWave[] = REPLAY ? [] : parseWaves(read("bans.json"));
  const details: BanDetails = REPLAY ? {} : read("ban-details.json").details;
  const ignored: string[] = read("ignored.json").ignore.map((i: { url: string }) => i.url);
  const order = [...SETS].sort((a, b) => (a.releasedOn ?? "9").localeCompare(b.releasedOn ?? "9")).map((s) => s.code);
  const since = REPLAY ? "" : HAND_UPDATED;
  const posts = newsItems(await page(NEWS)).filter((n) => n.published.slice(0, 10) > since && !ignored.includes(n.url));
  // A wave we have is read again for two weeks, in case Riot corrects its post.
  const wanted = posts.filter((n) => isBanHeadline(n.title) || /\bban ?list\b|\bbanned\b/i.test(n.description)).filter((n) => {
    const mine = held.find((w) => w.url === n.url);
    return !mine || NOW.getTime() - Date.parse(`${mine.announced}T00:00:00Z`) < 14 * DAY;
  });
  const problems: { url: string; title: string; why: string; published: string }[] = [];
  const catalogue = wanted.length ? (JSON.parse(readFileSync(join(ROOT, "data/public/cards.json"), "utf8")) as CatalogueRow[]) : [];
  let slug = "";
  let changed = false;
  // Oldest first, so a wave is checked against the list as it stood.
  for (const n of wanted.sort((a: NewsItem, b: NewsItem) => a.published.localeCompare(b.published))) {
    const at = held.findIndex((w) => w.url === n.url);
    try {
      const built = buildWave({
        item: n,
        article: articleOf(await page(n.url)),
        rows: catalogue,
        order,
        banned: REPLAY ? [] : HAND_BANNED_CARDS,
        others: held.filter((w) => w.url !== n.url),
        slug: held[at]?.slug,
        taken: REPLAY ? [] : articleSlugs(),
      });
      const same = at >= 0 && JSON.stringify(held[at]) === JSON.stringify(built.wave) && JSON.stringify(details[built.wave.slug]) === JSON.stringify(built.details);
      console.log(`${same ? "unchanged" : at >= 0 ? "corrected" : "NEW"}: ${n.title} -> ${built.wave.slug}, effective ${built.wave.effective}: ${built.wave.cards.map((c) => `${c.name} [${c.formats.join("+")}]`).join("; ")}`);
      if (REPLAY) console.log(JSON.stringify(built, null, 1));
      if (same) continue;
      if (at >= 0) held[at] = built.wave;
      else held.push(built.wave);
      details[built.wave.slug] = built.details;
      slug = built.wave.slug;
      changed = true;
    } catch (e) {
      if (!(e instanceof NotUnderstood)) throw e;
      console.log(`::warning::Not published: ${n.title} (${n.url}): ${e.message}`);
      // A month on it is old news; the ops check has had its say.
      if (NOW.getTime() - Date.parse(n.published) < 30 * DAY) problems.push({ url: n.url, title: n.title, why: e.message, published: n.published });
    }
  }
  const newest = [...held].sort((a, b) => b.announced.localeCompare(a.announced));
  if (changed) {
    save("bans.json", "waves", newest);
    save("ban-details.json", "details", details);
  }
  save("problems.json", "problems", problems);
  console.log(`Ban news: ${posts.length} posts since ${since || "the start"}, ${wanted.length} about bans, ${problems.length} not understood.`);
  return { changed, slug };
}

async function reveals(): Promise<boolean> {
  if (!isBeforeLegacyRelease(NOW)) return false;
  const cards = galleryOf(await page(GALLERY));
  // The gallery holds over a thousand cards: a short answer is a broken page, not a smaller gallery.
  if (cards.length < 500) throw new Error(`the gallery answered with ${cards.length} cards`);
  const held = parseGallery(read("legacy-gallery.json"));
  const next = mergeGallery(held, cards, LEGACY_SET_CODE, NOW.toISOString());
  console.log(`Riot's gallery: ${cards.length} cards, ${next.length} of Legacy (${next.length - held.length} new).`);
  return save("legacy-gallery.json", "cards", next);
}

async function main() {
  const failures: string[] = [];
  const part = async <T,>(name: string, run: () => Promise<T>, none: T): Promise<T> =>
    run().catch((e) => {
      failures.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
      return none;
    });
  const ban = await part("bans", bans, { changed: false, slug: "" });
  const gallery = REPLAY ? false : await part("reveals", reveals, false);
  output("bans", String(ban.changed));
  output("slug", ban.slug);
  output("reveals", String(gallery));
  for (const f of failures) console.log(`::warning::${f}`);
  // A read that fails is tried again in ten minutes; the ops check compares Riot's pages with ours on its own. Only a replay, run by
  // hand, goes red.
  if (REPLAY && failures.length) process.exitCode = 1;
}

main();
