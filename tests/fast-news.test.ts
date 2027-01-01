import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { articleSharePhotos } from "../src/lib/article-photo";
import { getArticle } from "../src/lib/articles";
import { BANLIST_SLUG, HAND_BANNED_CARDS, HAND_UPDATED } from "../src/lib/banlist";
import { SETS } from "../src/lib/constants";
import { guideWithWaves, plainQuote, waveArticle } from "../src/lib/fast-news/article";
import { galleryEntry, mergeGallery, parseGallery } from "../src/lib/fast-news/gallery";
import { isBanHeadline, NotUnderstood, parseBanPost } from "../src/lib/fast-news/parse-ban";
import { articleOf, buildWave, galleryOf, newsItems } from "../src/lib/fast-news/riot-pages";
import { parseWaves, withWaveCards, type BanWave } from "../src/lib/fast-news/waves";
import { fastNewsCheck } from "../src/lib/ops/checks";
import { revealImageSrc, withRiotGallery } from "../src/lib/reveals/legacy-live";
import { LEGACY_REVEALS } from "../src/lib/reveals/legacy";

// docs/fast-news.md. The four posts are Riot's own of 2026, as the pages carried them.
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const post = (m: string) => json(`tests/fixtures/riot/ban-2026-${m}.json`) as { url: string; title: string; publishDate: string; html: string[] };
const rows = json("data/public/cards.json");
const order = [...SETS].sort((a, b) => (a.releasedOn ?? "9").localeCompare(b.releasedOn ?? "9")).map((s) => s.code);
const build = (m: string, over: object = {}, html?: string[]) => {
  const p = post(m);
  return buildWave({ item: { url: p.url, title: p.title, description: "", published: p.publishDate }, article: html ?? p.html, rows, order, banned: [], others: [], taken: [], ...over });
};
const nextData = (blades: unknown) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { blades } } } })}</script>`;

test("Riot's four ban posts of 2026 give exactly the list we wrote by hand", () => {
  const got = ["03", "07", "09", "11"].flatMap((m) => {
    const { wave } = build(m);
    return wave.cards.map((c) => ({ name: c.name, slug: c.slug, effective: wave.effective }));
  });
  const sort = (l: typeof got) => [...l].sort((a, b) => a.slug.localeCompare(b.slug));
  assert.deepEqual(sort(got), sort(HAND_BANNED_CARDS.map((b) => ({ name: b.name, slug: b.slug, effective: b.effective }))));
  assert.ok(build("11").wave.cards.every((c) => c.formats.length === 2));
  assert.deepEqual(build("07").wave.cards.at(-1)!.formats, ["2v2"]);
});

test("what it cannot read is refused, never guessed", () => {
  const p = post("11");
  const swap = (a: string | RegExp, b: string) => p.html.map((h) => h.replace(a, b));
  assert.throws(() => build("11", {}, swap(/Baited Hook/g, "Baited Hoook")), NotUnderstood, "an unknown card");
  assert.throws(() => build("11", {}, ["<p>More soon.</p>"]), NotUnderstood, "no list");
  assert.throws(() => build("11", { banned: HAND_BANNED_CARDS }), /already/, "a recap of bans we have");
  assert.throws(() => build("11", { item: { url: p.url, title: p.title, description: "", published: "2026-01-01T00:00:00Z" } }), /effective/, "a date far off");
  assert.throws(() => parseBanPost("Ban List Updates", ["<h2>Standard</h2><p>Draven is unbanned from 3 March 2027.</p>"]), NotUnderstood, "an unban is a person's to write");
  assert.equal(isBanHeadline(p.title), true);
  assert.equal(isBanHeadline("Riftbound Premier Play: Early 2027 Events"), false);
});

const { wave, details } = build("11");
const coming: BanWave = { ...wave, slug: "riftbound-march-2027-bans", announced: "2027-03-12", effective: "2027-03-19" };
const news = { waves: [coming], details: { [coming.slug]: details } };

test("a wave's post: sourced, every card linked, Riot's words quoted plainly, its own photo", () => {
  const a = waveArticle(news, coming);
  assert.ok(a.body.includes(wave.url));
  for (const c of coming.cards) assert.ok(a.body.includes(`](/card/${c.slug})`), c.name);
  assert.ok(a.title.length <= 65, a.title);
  assert.ok(a.excerpt.length <= 165, a.excerpt);
  assert.ok(articleSharePhotos(a).length, "a real card's picture, for the page and its link preview");
  assert.ok(a.body.includes(`/guides/${BANLIST_SLUG}`) && a.body.includes("](/deck)"));
  assert.deepEqual(a.embeds?.flatMap((e) => e.slugs), coming.cards.map((c) => c.slug));
  assert.equal(plainQuote('See [this](https://x.test) <b>"now"</b> [[embed:0]] .').match(/[[\]<>"]/), null, "Riot's text cannot carry markup of ours");
  assert.equal(getArticle(coming.slug), undefined, "never one of ARTICLES");
});

test("the ban guide takes the wave in, and is itself without one", () => {
  const guide = getArticle(BANLIST_SLUG)!;
  const g = guideWithWaves(guide, news);
  assert.ok(g.body.indexOf("March 2027 update") > 0);
  assert.equal(g.updated, "2027-03-12");
  assert.ok(g.body.includes(`/blog/${coming.slug}`));
  assert.equal(guideWithWaves(guide, { waves: [], details: {} }), guide);
});

test("the wave file: bad rows throw or go, and a second format widens a card", () => {
  assert.throws(() => parseWaves({}));
  const yi = HAND_BANNED_CARDS.find((b) => b.name.startsWith("Master Yi"))!;
  const merged = withWaveCards(HAND_BANNED_CARDS, [{ ...coming, cards: [{ name: yi.name, slug: yi.slug, formats: ["Standard"] }] }]);
  assert.equal(merged.length, HAND_BANNED_CARDS.length);
  assert.deepEqual([...merged.find((b) => b.name === yi.name)!.formats].sort(), ["2v2", "Standard"]);
  // The files on main, whatever the watcher has put in them.
  for (const w of parseWaves(json("src/lib/fast-news/data/bans.json"))) assert.ok(w.announced > HAND_UPDATED);
  parseGallery(json("src/lib/fast-news/data/legacy-gallery.json"));
});

const gallery = json("tests/fixtures/riot/gallery.json").items as Record<string, unknown>[];
const asLegacy = gallery.map((c) => JSON.parse(JSON.stringify(c).replace(/"publicCode":"[A-Z]+-/, '"publicCode":"LGC-').replace(/("set":\{[^}]*"value":\{"id":")[A-Z]+/, "$1LGC")));

test("Riot's gallery: this set's cards only, first-seen time kept, none dropped by a short read", () => {
  assert.deepEqual(mergeGallery([], gallery, "LGC", "2027-01-02T00:00:00.000Z"), []);
  const one = mergeGallery([], asLegacy, "LGC", "2027-01-02T00:00:00.000Z");
  assert.ok(one.length >= 5, String(one.length));
  assert.deepEqual(parseGallery({ cards: one }), one, "what it writes is what the site reads");
  const two = mergeGallery(one, asLegacy.slice(0, 1), "LGC", "2027-01-03T00:00:00.000Z");
  assert.deepEqual(two, one);
  const e = galleryEntry(one[0], "LGC");
  assert.equal(e.kind, "official");
  assert.match(revealImageSrc(e), /fm=jpg&w=744$/);
  assert.match(revealImageSrc(e, "thumb"), /w=320$/);
});

test("a card we captured first keeps its entry; Riot's others join the log", () => {
  const held = mergeGallery([], asLegacy, "LGC", "2027-01-02T00:00:00.000Z");
  const first = { ...held[0], collectorNumber: LEGACY_REVEALS[0].collectorNumber };
  const fresh = { ...held[1], collectorNumber: "999/999" };
  const log = withRiotGallery(LEGACY_REVEALS, [first, fresh]);
  assert.equal(log.length, LEGACY_REVEALS.length + 1);
  assert.equal(log.at(-1)!.collectorNumber, "999/999");
});

test("the ops check goes red for a ban post the site lacks, and for a page that changed shape", async () => {
  const item = (title: string, publishedAt: string) => ({ title, publishedAt, action: { payload: { url: "/en-us/news/announcements/x" } }, description: { body: "" } });
  const run = (html: string, problems: object[] = []) =>
    fastNewsCheck({
      now: new Date("2027-03-13T00:00:00Z"),
      fetch: async (u: string) =>
        u.includes("playriftbound.com") ? new Response(html)
        : Response.json(u.endsWith("bans.json") ? { waves: [] } : u.endsWith("ignored.json") ? { ignore: [] } : { problems }),
    } as never);
  const list = (i: unknown) => nextData([{ type: "articleCardGrid", items: [i] }]);
  const red = await run(list(item("Ban List Updates", "2027-03-12T17:00:00Z")), [{ url: "https://playriftbound.com/en-us/news/announcements/x", why: "no date" }]);
  assert.equal(red.severity, "crit");
  assert.match(red.summary, /no date/);
  assert.equal((await run(list(item("Ban List Updates", "2027-03-12T23:30:00Z")))).severity, "ok", "two hours' grace");
  assert.equal((await run(list(item("Patch Notes", "2027-03-01T17:00:00Z")))).severity, "ok");
  assert.equal((await run("<html></html>")).severity, "crit");
});

test("Riot's pages are read by shape, and only its own addresses are kept", () => {
  assert.throws(() => newsItems(nextData([])));
  assert.throws(() => newsItems(nextData([{ type: "articleCardGrid", items: [{ title: "x", publishedAt: "2027-01-01T00:00:00Z", action: { payload: { url: "https://evil.test/en-us/news/x" } } }] }])));
  assert.deepEqual(articleOf(nextData([{ type: "articleRichText", richText: { body: "<p>a</p>" } }])), ["<p>a</p>"]);
  assert.throws(() => galleryOf(nextData([])));
});

test("the watcher never builds the site and never fails for news it cannot read", () => {
  const yml = readFileSync(".github/workflows/fast-news-watch.yml", "utf8");
  assert.doesNotMatch(yml.match(/git commit .*/)![0], /\[/);
  assert.match(readFileSync("scripts/fast-news-watch.ts", "utf8"), /if \(REPLAY && failures\.length\) process\.exitCode = 1/);
});
