import test from "node:test";
import assert from "node:assert/strict";
import { REPORT_FORM_PROJECTS, REPORT_FORMS_NOT_CHECKED, hasReportsToken, reportsTokenProjects } from "../src/lib/ops/report-forms";
import { reportFormsCheck } from "../src/lib/ops/checks";
import { SITE_REPOS } from "../src/lib/reports-github";
import type { OpsDeps } from "../src/lib/ops/deps";

// Three sites answered every wrong-price report with a 503 for weeks and nobody was told (DECISIONS.md, 2026-12-28).

const KEY = { key: "REPORTS_GITHUB_TOKEN", target: ["production"], value: "never-shown" };
const PROJECTS = Object.values(REPORT_FORM_PROJECTS).map((p) => p.project);

/** `linked`: projects on the team's shared key. `own`: a project's own list; null = Vercel does not answer for it. */
const deps = (linked: string[], own: (project: string) => unknown[] | null = () => [], env: Record<string, string> = { VERCEL_API_TOKEN: "vercel-key", VERCEL_TEAM_ID: "team_1" }): OpsDeps => ({
  now: new Date("2026-12-28T09:00:00Z"),
  env,
  fetch: async (url, init) => {
    const u = new URL(url);
    assert.equal(init?.method, "GET", "the monitor only reads");
    assert.equal(u.searchParams.get("teamId"), "team_1");
    assert.equal(u.searchParams.get("decrypt"), null, "names only");
    if (u.pathname === "/v1/env") return Response.json({ data: [{ key: "OTHER", target: ["production"], projectId: PROJECTS.map((p) => `prj_${p}`) }, { ...KEY, projectId: linked.map((p) => `prj_${p}`) }] });
    const project = u.pathname.split("/")[3]!;
    const list = own(project);
    if (!list) return new Response("{}", { status: 500 });
    return Response.json(u.pathname.endsWith("/env") ? { envs: list } : { id: `prj_${project}` });
  },
  sleep: async () => {},
  db: null,
  databaseUrls: { operational: null, history: null },
  state: { neonProjects: {}, samples: {} },
});

test("every site that files reports is checked, or says why not", () => {
  assert.deepEqual([...Object.keys(REPORT_FORM_PROJECTS), ...Object.keys(REPORT_FORMS_NOT_CHECKED)].sort(), Object.keys(SITE_REPOS).sort());
});

test("only a production variable of that name counts", () => {
  assert.equal(hasReportsToken([KEY]), true);
  assert.equal(hasReportsToken([{ key: "REPORTS_GITHUB_TOKEN", target: "production" }]), true);
  assert.equal(hasReportsToken([{ key: "REPORTS_GITHUB_TOKEN", target: ["preview"] }]), false);
  assert.equal(hasReportsToken([{ key: "REPORTS_REPO", target: ["production"] }]), false);
  assert.equal(hasReportsToken([]), false);
});

test("the shared key counts only for the projects it is linked to", () => {
  assert.deepEqual([...reportsTokenProjects([{ ...KEY, projectId: ["a", "b"] }, { key: "OTHER", target: ["production"], projectId: ["c"] }, { ...KEY, target: ["preview"], projectId: ["d"] }])], ["a", "b"]);
});

test("the monitor: a site without the key is red and named, an unreadable one is amber, no Vercel key is not checked", async () => {
  assert.equal((await reportFormsCheck(deps(PROJECTS))).severity, "ok");
  const but = (...out: string[]) => PROJECTS.filter((p) => !out.includes(p));
  assert.equal((await reportFormsCheck(deps(but("tcgprices"), () => [KEY]))).severity, "ok", "a project's own copy works too");

  const red = await reportFormsCheck(deps(but("tcgprices"), (p) => (p === "fabcompare" ? null : [])));
  assert.equal(red.severity, "crit");
  assert.match(red.summary, /cannot be saved on TCG Prices: no REPORTS_GITHUB_TOKEN/);
  assert.match(red.summary, /Not read: FabCompare/);
  assert.doesNotMatch(red.summary, /SWUCompare/);
  assert.ok(!/never-shown|vercel-key/.test(JSON.stringify(red)), "no value ever leaves the check");

  assert.equal((await reportFormsCheck(deps(PROJECTS, (p) => (p === "fabcompare" ? null : [])))).severity, "warn");
  assert.equal((await reportFormsCheck(deps(PROJECTS, () => [], {}))).severity, "unknown");
});
