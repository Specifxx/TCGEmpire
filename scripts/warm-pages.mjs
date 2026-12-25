// Opens the main pages once, right after a release, so the first visitors don't wait while each one is built
// (.github/workflows/post-release-purge.yml; DECISIONS.md, "The first visitor after a release no longer waits", 2026-12-25).
//
// The list is the site's own: every internal link on the home page (the menus, the shelves, the footer), plus the paths given as
// arguments. A path given as "/x@AU,UK" is also opened as a visitor of those markets, for the pages that price per market.
// It reads public pages only, a few at a time, and never fails the run. SITE_URL says which site.
const SITE = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const MAX_PAGES = 90;
const AT_ONCE = 3;
const BUDGET_MS = 4 * 60_000;
const UA = `Mozilla/5.0 (compatible; ReleaseWarmUp/1.0; +${SITE})`;
// Personal, or nothing to build.
const SKIP = /^\/(api|go|out|admin|login|profile|dashboard|portfolio|watching|collection|cart|c|d|u|_next)(\/|$)|\.[a-z]{2,4}$/;

if (!/^https:\/\//.test(SITE)) {
  console.log("::warning::SITE_URL is not set: nothing opened.");
  process.exit(0);
}
const started = Date.now();

async function open(path, country) {
  const at = Date.now();
  try {
    const res = await fetch(SITE + path, {
      headers: { "user-agent": UA, accept: "text/html", ...(country ? { cookie: `country=${country}` } : {}) },
      signal: AbortSignal.timeout(30_000),
    });
    const html = await res.text();
    return { path, country, status: res.status, ms: Date.now() - at, html };
  } catch (e) {
    return { path, country, status: 0, ms: Date.now() - at, html: "", error: String(e?.name ?? e) };
  }
}

const home = await open("/");
const jobs = [];
const seen = new Set(["/"]);
const add = (path) => {
  if (seen.has(path) || SKIP.test(path)) return;
  seen.add(path);
  jobs.push({ path });
};
for (const arg of process.argv.slice(2)) {
  const [path, markets] = arg.split("@");
  add(path);
  for (const country of markets?.split(",") ?? []) jobs.push({ path, country });
}
for (const [, href] of home.html.matchAll(/<a\b[^>]*?\shref="(\/[^"#?]*)"/g)) {
  if (jobs.length >= MAX_PAGES) break;
  add(href);
}

const done = [home];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let job = jobs.shift(); job && Date.now() - started < BUDGET_MS; job = jobs.shift()) done.push(await open(job.path, job.country));
  }),
);
const bad = done.filter((d) => d.status !== 200);
const slow = [...done].sort((a, b) => b.ms - a.ms).slice(0, 10);
console.log(`Opened ${done.length} pages of ${SITE} in ${Math.round((Date.now() - started) / 1000)} s; ${done.filter((d) => d.ms > 1000).length} took over a second, so no visitor has to.`);
for (const d of slow) console.log(`  ${d.ms} ms  ${d.path}${d.country ? ` (${d.country})` : ""}`);
if (jobs.length) console.log(`::warning::${jobs.length} pages not opened: out of time.`);
for (const d of bad.slice(0, 10)) console.log(`::warning::${d.path} answered ${d.status || d.error}`);
