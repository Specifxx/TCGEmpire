import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AI_READS_RAW_URL, KEEP_DAYS, READERS, addDay, aiReadLines, countBots, dueForReading, judgeReads, mergeBots, parseAiReads, type ReadDay, type SiteReads } from "../src/lib/hq/ai-reads";
import { JOBS, aiReadersCheck } from "../src/lib/ops/checks";
import { buildWeeklyEmail } from "../src/lib/hq/weekly-email";
import { buildHqRows, familyTotals } from "../src/lib/hq/view";
import type { OpsDeps } from "../src/lib/ops/deps";

// How often AI assistants open our pages, and whom our own firewall refused (DECISIONS.md, 2026-12-22).

const START = Date.parse("2026-12-21T06:00:00Z");
const hour = (i: number) => new Date(START + i * 3_600_000).toISOString();
/** Vercel's answer: 25 hourly rows a group, the last hour still running. */
const answer = (...groups: { botName?: string; wafAction?: string; an: number; last?: number }[]) => ({
  data: groups.flatMap(({ an, last, ...g }) => Array.from({ length: 25 }, (_, i) => ({ timestamp: hour(i), ...g, vercel_cdn_request_count_count: i === 24 ? (last ?? an) : an }))),
});

test("a day is its 24 whole hours; served and refused are told apart", () => {
  const r = countBots(answer({ botName: "chatgpt-user", wafAction: "", an: 10, last: 999 }, { botName: "chatgpt-user", wafAction: "log", an: 2 }, { botName: "gptbot", wafAction: "deny", an: 1 }, { botName: "googlebot", wafAction: "challenge", an: 3 }));
  assert.equal(r?.to, "2026-12-22T06:00:00.000Z", "the hour still running is not in it");
  assert.deepEqual(r?.bots, { "chatgpt-user": [288, 0], gptbot: [0, 24], googlebot: [0, 72] });
});

test("Grok has no name at Vercel: it is counted by the one it gives itself, and a nameless row is never counted as anyone else", () => {
  const grok = answer({ wafAction: "", an: 4 }, { wafAction: "challenge", an: 1 });
  assert.deepEqual(countBots(grok, "grok")?.bots, { grok: [96, 24] });
  assert.deepEqual(countBots(grok)?.bots, {});
  assert.deepEqual(mergeBots({ gptbot: [1, 0] }, { grok: [96, 24], gptbot: [2, 3] }), { gptbot: [3, 3], grok: [96, 24] });
});

test("an answer that is not a whole day is not a count; no requests at all is one", () => {
  assert.equal(countBots(null), null);
  assert.equal(countBots({ error: { code: "payment_required" } }), null);
  assert.equal(countBots({ data: [{ timestamp: hour(0), botName: "gptbot", vercel_cdn_request_count_count: 5 }] }), null);
  assert.deepEqual(countBots({ data: [] }), { to: "", bots: {} });
});

const day = (date: string, sites: ReadDay["sites"], failed?: string[]): ReadDay => ({ to: `${date}T05:00:00.000Z`, sites, ...(failed ? { failed } : {}) });

test("the stored days: bad ones dropped, a day read twice kept once, a second run the same day skipped, old days let go", () => {
  const days = parseAiReads({ days: [day("2026-12-23", { dex: { "chatgpt-user": [5, 0], bad: "x" as never } }), { to: "never", sites: {} }, day("2026-12-22", { dex: {} }, ["cam"]), null] });
  assert.deepEqual(days, [day("2026-12-22", { dex: {} }, ["cam"]), day("2026-12-23", { dex: { "chatgpt-user": [5, 0] } })]);
  assert.deepEqual(parseAiReads("<html>"), []);
  assert.equal(dueForReading([], new Date()), true);
  assert.equal(dueForReading(days, new Date("2026-12-23T17:30:00Z")), false);
  assert.equal(dueForReading(days, new Date("2026-12-24T05:30:00Z")), true);
  assert.equal(addDay(days, day("2026-12-23", {})).length, 2);
  const many = Array.from({ length: KEEP_DAYS }, (_, i) => day(new Date(START - (KEEP_DAYS - i) * 86_400_000).toISOString().slice(0, 10), {}));
  assert.equal(addDay(many, day("2026-12-22", {})).length, KEEP_DAYS);
});

const NOW = new Date("2026-12-27T20:00:00Z");
const quiet: SiteReads = { "chatgpt-user": [4000, 0], "oai-searchbot": [5000, 0], bingbot: [1800, 0], exasearchbot: [10, 900], grok: [70, 0] };

test("the Monday lines: a day's average over the week, the change on the week before, and a bot we refuse for its cost is not a problem", () => {
  const days = [
    day("2026-12-19", { dex: { "chatgpt-user": [2000, 0] } }),
    day("2026-12-26", { dex: quiet, mtg: { "chatgpt-user": [1000, 0] } }),
    day("2026-12-27", { dex: { ...quiet, "chatgpt-user": [5000, 0] }, mtg: { "chatgpt-user": [2000, 30], "claude-user": [500, 0] } }),
  ];
  assert.deepEqual(aiReadLines(days, NOW), [
    "For someone asking: ChatGPT 6,000 (+200%), Claude 250, Grok 70",
    "ChatGPT opens most on DexCompare 4,500, MTG Compare 1,500",
    "For the index its answers come from: ChatGPT 5,000, Bing (Copilot, Yahoo) 1,800, Exa 10",
    "Turned away by our own firewall: ChatGPT 15 of 1,515 on MTG Compare",
  ]);
  assert.match(aiReadLines([day("2026-12-27", { dex: quiet })], NOW).at(-1)!, /none of them$/);
  assert.deepEqual(aiReadLines([], NOW), []);
});

const deps = (body: unknown, now = NOW): OpsDeps => ({
  now,
  env: {},
  fetch: async (url) => {
    assert.equal(url, AI_READS_RAW_URL);
    return body === null ? new Response("404", { status: 404 }) : new Response(JSON.stringify(body));
  },
  sleep: async () => {},
  db: null,
  databaseUrls: { operational: null, history: null },
  state: { neonProjects: {}, samples: {} },
});

test("the check: red only when a site turns away most of an assistant people use, and says which", async () => {
  const at = (sites: ReadDay["sites"]) => ({ days: [day("2026-12-27", sites)] });
  const ok = await aiReadersCheck(deps(at({ dex: quiet })));
  assert.equal(ok.severity, "ok", "Exa's crawler is ours to refuse");
  assert.match(ok.summary, /ChatGPT opened 4,000 pages/);

  const red = await aiReadersCheck(deps(at({ dex: { ...quiet, "chatgpt-user": [900, 3000] }, mtg: quiet })));
  assert.equal(red.severity, "crit");
  assert.match(red.summary, /DexCompare turned away 3,000 of ChatGPT's 3,900 requests in a day/);
  assert.doesNotMatch(red.summary, /MTG/);

  assert.equal((await aiReadersCheck(deps(at({ dex: { ...quiet, "chatgpt-user": [900, 300] } })))).severity, "warn", "a quarter refused");
  assert.equal((await aiReadersCheck(deps(at({ dex: { ...quiet, "chatgpt-user": [3000, 19] } })))).severity, "ok", "a handful");
  assert.equal((await aiReadersCheck(deps(at({ dex: { ...quiet, grok: [0, 400] } })))).severity, "warn", "amber for a smaller one");
  assert.equal((await aiReadersCheck(deps(null))).severity, "unknown", "no file yet is never an alarm");
  assert.equal((await aiReadersCheck(deps({ days: [] }))).severity, "unknown");
});

test("the check: a counter that stopped, or a site ChatGPT stops opening, is amber and never a mail", () => {
  assert.equal(judgeReads([day("2026-12-27", { dex: quiet })], new Date("2026-12-31T00:00:00Z"))?.severity, "warn");
  const usual = ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"].map((d) => day(d, { dex: quiet, brick: { "chatgpt-user": [40, 0] } }));
  const fell = judgeReads([...usual, day("2026-12-27", { dex: { ...quiet, "chatgpt-user": [100, 0] }, brick: { "chatgpt-user": [1, 0] } })], NOW);
  assert.deepEqual(fell, { severity: "warn", problems: ["ChatGPT opened 100 pages on DexCompare in a day, 4,000 is usual"] });
  assert.ok(!JOBS.some((j) => j.file === "ai-reads.yml"), "JOBS would mail the owner about a missed count");
});

test("only assistants and search engines people ask can turn the check red", () => {
  const red = Object.values(READERS).filter((r) => r.refused === "red").map((r) => r.name);
  assert.deepEqual([...new Set(red)].sort(), ["Bing (Copilot, Yahoo)", "ChatGPT", "Claude", "Google (Gemini)", "Perplexity"]);
});

test("the Monday report shows them in both parts", () => {
  const rows = buildHqRows({ gsc: { hosts: new Map() }, ledgerLast: [], ledgerPrev: [], costsConnected: false, health: [], steps: [] });
  const hq = { rows, totals: familyTotals(rows), steps: [], gscEnd: null, collectedAt: null, earningsDays: ["2026-12-20", "2026-12-26"] as [string, string], costsConnected: false, errors: [] };
  const mail = buildWeeklyEmail({ hq, riftChecks: [], money: { html: "", text: "" }, growthText: null, siteUrl: "https://riftcompare.com", today: "2026-12-28", aiReads: ["For someone asking: ChatGPT 6,000"] });
  assert.ok(mail.html.includes("How often AI assistants open our pages, a day") && mail.html.includes("For someone asking: ChatGPT 6,000"));
  assert.match(mail.text, /HOW OFTEN AI ASSISTANTS OPEN OUR PAGES, A DAY\n  For someone asking: ChatGPT 6,000/);
  assert.match(readFileSync("src/app/api/cron/weekly-report/route.ts", "utf8"), /aiReads: aiReadLines\(aiReads, new Date\(\)\)/);
});

test("the job counts for free, keeps the key out of what it prints and publishes, and a branch push never publishes", () => {
  const src = readFileSync("scripts/ai-reads.ts", "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(src, /httpStatus|ai_traffic|"--all"|--environment/, "these need Observability Plus, charged by use");
  assert.match(src, /"--since", "1d"/, "a longer range is charged");
  assert.equal(src.match(/_err\b/g)?.length, 1, "a failed command's message holds the key: it is received and never read");
  const yml = readFileSync(".github/workflows/ai-reads.yml", "utf8");
  assert.match(yml, /- name: Publish\n(?:\s*#.*\n)*\s*if: github\.event_name != 'push'/);
  assert.doesNotMatch(yml, /--force|push -f/);
});
