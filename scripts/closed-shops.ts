/**
 * WHICH SHOPS TAKE NO ORDERS OR POST NONE, ASKED ONCE A DAY (2026-12-22; the why and the wording: src/lib/closed-shops.ts).
 *
 * Opens the home page and, at a Shopify shop, the shipping policy of every shop on the card and wargame sites' own lists. It reads the way
 * the weekly store check does (scripts/store-vetting.mjs): it says who it is, asks a shop one page at a time, obeys robots.txt, and leaves a
 * shop that refuses it alone until tomorrow. A shop it could not read is never called closed: it keeps yesterday's answer for 72 hours.
 *
 * Writes OUT, which closed-shops.yml commits to the `closed-shops` branch, and which every card site's price run reads. Writes nothing when
 * the day looks wrong (too few shops read, or far too many closed): the old list then simply runs out, and the ops check goes amber.
 *
 * Usage: GITHUB_TOKEN=… OUT=closed-shops.json npx tsx scripts/closed-shops.ts
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { CLOSED_SHOPS_RAW_URL, dayLooksRight, nextClosedShops, pagesToAsk, parseClosedShops, saysClosed, type Answer } from "../src/lib/closed-shops";
import { REQUEST_DELAY_MS, robotsAllows, sleep } from "../src/lib/scrape-http";
import { get, judgePage, pool, registryHosts } from "./store-vetting.mjs";

/** The sites whose price runs read the list. TCG Prices keeps its sisters' shops in one file and its own crawl's in another. */
const LISTS = [
  "riftcompare",
  "opcompare",
  "mtgcompare",
  "dexcompare",
  "gundamcompare",
  "lorcanacompare",
  "ygocompare",
  "cyberpunkcompare",
  "wargamecompare",
  { repo: "Specifxx/tcgcompare", files: ["data/public/stores.json", "data/crawl/stores.json"] },
];
const SHOPS_AT_ONCE = 16;

/** A page's HTML, "" when the shop has no such page, undefined when it could not be read or may not be. */
async function read(base: string, path: string): Promise<string | undefined> {
  if (!(await robotsAllows(base))(path)) return undefined;
  const r = await get(`${base}${path}`, { timeout: 20_000 });
  if (r.status === 404 || r.status === 410) return "";
  if (r.status !== 200 || !r.body) return undefined;
  return judgePage({ status: r.status, finalHost: null, host: "", body: r.body }).state === "blocked" ? undefined : r.body;
}

async function ask(host: string): Promise<Answer> {
  let base = `https://${host}`;
  let home = await read(base, "/");
  if (home === undefined) {
    base = `https://www.${host}`;
    home = await read(base, "/");
  }
  if (!home) return undefined;
  const atHome = saysClosed(home, host, "/");
  if (atHome) return atHome;

  let unread = false;
  for (const path of pagesToAsk(host, /cdn\.shopify\.com/.test(home))) {
    await sleep(REQUEST_DELAY_MS);
    const html = await read(base, path);
    if (html === undefined) unread = true;
    const said = html ? saysClosed(html, host, path) : null;
    if (said) return said;
  }
  return unread ? undefined : null;
}

async function main() {
  const hosts = new Set<string>();
  for (const list of LISTS) {
    try {
      for (const h of await registryHosts(list)) hosts.add(h);
    } catch (e) {
      console.log(`::warning::A shop list could not be read, so its shops keep yesterday's answer: ${(e as Error).message}`);
    }
  }
  const asked = [...hosts].sort();
  const answers = new Map<string, Answer>();
  await pool(asked, SHOPS_AT_ONCE, async (host: string) => answers.set(host, await ask(host).catch(() => undefined)));

  const before = parseClosedShops(await fetch(CLOSED_SHOPS_RAW_URL, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.json() : null), () => null));
  const list = nextClosedShops(before, answers);
  const closed = Object.entries(list.shops);
  const lines = [
    `Asked ${asked.length} shops, read ${list.read}. ${closed.length} take no orders or post none:`,
    ...closed.map(([host, s]) => `- ${host}${before?.shops[host] ? "" : " (new)"}${s.posts ? `, still posts ${s.posts.join(" and ")}` : ""}: "${s.says}"${s.at === list.at ? "" : ` (not read today, last said so ${s.at})`}`),
    ...Object.keys(before?.shops ?? {}).filter((h) => !list.shops[h]).map((h) => `- ${h} takes orders again`),
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);

  if (!dayLooksRight(asked.length, list)) return console.log("::warning::Too few shops read, or too many closed, to be true: nothing is published today.");
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(list, null, 1) + "\n");
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
