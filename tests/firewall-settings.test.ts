import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { FIREWALL_WANTED, RETIRED_RULES, firewallChanges, firewallDrift, liveBotMode, type FirewallWanted, type LiveFirewall } from "../src/lib/ops/firewall";
import { firewallSettings } from "../src/lib/ops/checks";
import type { OpsDeps } from "../src/lib/ops/deps";

// On 21 Dec 2026 a job that also ran on branch pushes undid the owner's firewall setting (DECISIONS.md, 2026-12-22). One file holds
// the settings, one hand-run job may write them, and the ops monitor says when the live ones differ.

const live = (action: string, over: Partial<LiveFirewall> = {}): LiveFirewall => ({ firewallEnabled: true, managedRules: { bot_protection: { active: true, action } }, rules: [], ...over });
const LOG: FirewallWanted = { project: "p", site: "Site", botProtection: "log", stricterStops: "someone" };

test("the decided settings: the three sites log, and TCG Prices never turns away eBay's notices", () => {
  assert.deepEqual(FIREWALL_WANTED.map((w) => [w.project, w.botProtection]), [["dexcompare", "log"], ["mtgcompare", "log"], ["tcgprices", "log"]]);
  // To challenge TCG Prices, first let /api/ebay/ past Bot Protection with a custom "bypass" rule (custom rules run before it).
  assert.ok(["off", "log"].includes(FIREWALL_WANTED.find((w) => w.project === "tcgprices")!.botProtection));
  assert.deepEqual(RETIRED_RULES, ["Rate limit (log): card pages"]);
});

test("the live mode is read from Vercel's config; a switched-off firewall or ruleset is off", () => {
  assert.equal(liveBotMode(live("challenge")), "challenge");
  assert.equal(liveBotMode({ firewallEnabled: true, managedRules: { bot_protection: { active: false, action: "challenge" } } }), "off");
  assert.equal(liveBotMode(live("challenge", { firewallEnabled: false })), "off");
  assert.equal(liveBotMode({}), "off");
});

test("only what differs is changed, and a live config that matches changes nothing", () => {
  assert.deepEqual(firewallChanges(LOG, live("log")), []);
  assert.deepEqual(firewallChanges(LOG, live("challenge")), [{ action: "managedRules.update", id: "bot_protection", value: { active: true, action: "log" } }]);
  assert.deepEqual(firewallChanges({ ...LOG, botProtection: "off" }, live("log")), [{ action: "managedRules.update", id: "bot_protection", value: { active: false, action: "log" } }]);
  const rules = [{ id: "r1", name: "Block scrapers" }, { id: "r2", name: RETIRED_RULES[0]! }];
  assert.deepEqual(firewallChanges(LOG, live("log", { rules })), [{ action: "rules.remove", id: "r2", value: null }], "every other rule is left alone");
  assert.deepEqual(firewallDrift(LOG, live("deny", { rules })), { live: "deny", stricter: true, looser: false, retired: [{ id: "r2", name: RETIRED_RULES[0] }] });
  assert.equal(firewallDrift(LOG, {}).looser, true);
});

const deps = (configs: Record<string, LiveFirewall>, env: Record<string, string> = { VERCEL_API_TOKEN: "vercel-key", VERCEL_TEAM_ID: "team_1" }): OpsDeps => ({
  now: new Date("2026-12-22T03:00:00Z"),
  env,
  fetch: async (url, init) => {
    const u = new URL(url);
    assert.equal(init?.method, "GET", "the monitor only reads");
    assert.equal(u.searchParams.get("teamId"), "team_1");
    const project = u.pathname.startsWith("/v9/projects/") ? u.pathname.split("/").pop()! : u.searchParams.get("projectId")!.replace("prj_", "");
    if (u.pathname.startsWith("/v9/projects/")) return new Response(JSON.stringify({ id: `prj_${project}` }));
    return configs[project] ? new Response(JSON.stringify(configs[project])) : new Response("{}", { status: 500 });
  },
  sleep: async () => {},
  db: null,
  databaseUrls: { operational: null, history: null },
  state: { neonProjects: {}, samples: {} },
});

test("the monitor: as decided is fine, stricter is red and says who is turned away, looser or a retired rule is amber", async () => {
  const all = { dexcompare: live("log"), mtgcompare: live("log"), tcgprices: live("log") };
  assert.equal((await firewallSettings(deps(all))).severity, "ok");

  const red = await firewallSettings(deps({ ...all, tcgprices: live("challenge") }));
  assert.equal(red.severity, "crit");
  assert.match(red.summary, /TCG Prices: Bot Protection is on "challenge", we decided "log"; it turns away eBay's required account-deletion notices/);
  assert.doesNotMatch(red.summary, /DexCompare/);

  const amber = await firewallSettings(deps({ ...all, dexcompare: live("log", { rules: [{ id: "r2", name: RETIRED_RULES[0]! }] }), mtgcompare: {} }));
  assert.equal(amber.severity, "warn");
  assert.match(amber.summary, /DexCompare: the rule "Rate limit \(log\): card pages".*is back/);
  assert.match(amber.summary, /MTG Compare: Bot Protection is on "off"/);

  assert.equal((await firewallSettings(deps(all, {}))).severity, "unknown", "no key: not checked, never an alarm");
  assert.ok(!JSON.stringify(red).includes("vercel-key"));
});

test("one hand-run job may write the firewall: no push, schedule or other job can", () => {
  const dir = ".github/workflows/";
  const writers = readdirSync("scripts").filter((f) => /\.(ts|mjs|js|sh)$/.test(f)).filter((f) => {
    const src = readFileSync(`scripts/${f}`, "utf8");
    return /changeFirewall|security\/firewall\/config\?/.test(src);
  });
  assert.deepEqual(writers.sort(), ["aeo-firewall-apply.mjs", "firewall-settings.ts"], "a new script that writes the firewall belongs in firewall-settings.yml");
  const jobs = readdirSync(dir).filter((f) => {
    const yml = readFileSync(dir + f, "utf8").replace(/^\s*#.*$/gm, "");
    return writers.some((w) => yml.includes(`scripts/${w}`)) || /security\/firewall\/config\?/.test(yml);
  });
  assert.deepEqual(jobs, ["firewall-settings.yml"]);
  const yml = readFileSync(`${dir}firewall-settings.yml`, "utf8").replace(/^\s*#.*$/gm, "");
  const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /\b(push|pull_request|schedule|workflow_run|repository_dispatch)\b/);
  assert.match(yml, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(yml, /APPLY: \$\{\{ inputs\.apply && '1' \|\| '' \}\}/, "prints only, unless asked to apply");
  // The two old jobs stay as empty shells: branches from before 22 Dec still hold versions that ran on a push.
  for (const f of ["bot-log-mode.yml", "aeo-firewall-apply.yml"]) {
    const old = readFileSync(dir + f, "utf8").replace(/^\s*#.*$/gm, "");
    assert.doesNotMatch(old, /\bpush\b|secrets\.|node |npx /, f);
  }
  // The monitor holds the key to read with, and only the hand-run script may write.
  assert.match(readFileSync(`${dir}ops-monitor.yml`, "utf8"), /VERCEL_API_TOKEN: \$\{\{ secrets\.VERCEL_API_TOKEN \}\}/);
  assert.doesNotMatch(readFileSync("src/lib/ops/checks.ts", "utf8"), /changeFirewall/);
});
