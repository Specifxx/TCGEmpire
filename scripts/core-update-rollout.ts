/**
 * CORE UPDATE ROLLOUT SWITCH — every two hours (.github/workflows/core-update-rollout.yml).
 *
 * Owner, 2026-12-10: "core update is coming soon so we need to be well prepped … when it happens we need to do whatever
 * is req". Reads Google's Search Status Dashboard and, the first run after a core update starts rolling out, opens ONE
 * issue labelled `core-update-rollout` here: GitHub emails the owner, and the project's scheduled core-update session
 * reads the label to run docs/core-update-playbook.md (day 0 freeze, daily watch, gsc-diagnose on a red site). When the
 * dashboard shows the update finished, it comments the end and the first judgement day (end + 7 full days) and closes
 * the issue. Status and dates only: this repository is public.
 *
 * Exits 1 only when the dashboard cannot be read twice in a row (the ops monitor then shows the job failing).
 * Usage: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo npx tsx scripts/core-update-rollout.ts   (no token: read and print only)
 */
import { appendFileSync } from "node:fs";
import { currentRollout, judgeFrom, type Incident, type Rollout } from "../src/lib/seo/core-rollout";

const LABEL = "core-update-rollout";
const SINCE = "2026-11-20";

async function incidents(): Promise<Incident[]> {
  let last = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch("https://status.search.google.com/incidents.json", { signal: AbortSignal.timeout(20_000) });
      if (r.ok) return (await r.json()) as Incident[];
      last = `HTTP ${r.status}`;
    } catch (e) {
      last = (e as Error).message;
    }
    await new Promise((res) => setTimeout(res, 30_000));
  }
  throw new Error(`Search Status Dashboard unreadable (${last})`);
}

async function gh(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

const marker = (r: Rollout) => `<!-- core-rollout:${r.id} -->`;

function openBody(r: Rollout): string {
  return [
    marker(r),
    `Google's Search Status Dashboard shows **${r.name}** rolling out since ${r.startedAt?.slice(0, 16).replace("T", " ")} UTC.`,
    "",
    `Latest dashboard line: "${r.latest}"`,
    "",
    "Day 0 of docs/core-update-playbook.md is now in force on every site:",
    "- Freeze: no template, URL, title-pattern, sitemap-rule, robots or internal-link change on any site until the dashboard shows the update finished. Price data, guides, bug fixes and store additions carry on.",
    "- Read the daily core update watch (core-update-watch.yml). One bad day is noise; a site is judged on three settled days.",
    "- A red site: run gsc-diagnose and gsc-pagetypes for it and write down which templates lost. Change nothing on it yet.",
    "- No indexing requests, sitemap resubmits, redirects of dropped pages, page deletions, padding text or ads moved above content.",
    "",
    "This issue closes itself when the dashboard shows the rollout finished, with the first day the result may be judged.",
  ].join("\n");
}

async function main() {
  const r = currentRollout(await incidents(), SINCE);
  const line = `${r.name || "No core update"}: ${r.state}${r.startedAt ? `, started ${r.startedAt}` : ""}${r.endedAt ? `, ended ${r.endedAt}, judge from ${judgeFrom(r.endedAt)}` : ""}`;
  console.log(line);
  if (r.latest) console.log(`Latest: ${r.latest}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Core update rollout\n\n${line}\n`);
  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_REPOSITORY) return console.log("No GitHub token: read only.");
  if (r.state !== "rolling" && r.state !== "finished") return;

  await gh("/labels", { method: "POST", body: JSON.stringify({ name: LABEL, color: "d93f0b", description: "A Google core update is rolling out (scripts/core-update-rollout.ts)" }) });
  const list = (await (await gh(`/issues?labels=${LABEL}&state=all&per_page=50`)).json()) as { number: number; state: string; body?: string | null }[];
  const mine = Array.isArray(list) ? list.find((i) => (i.body ?? "").includes(marker(r))) : undefined;

  if (r.state === "rolling" && !mine) {
    const res = await gh("/issues", { method: "POST", body: JSON.stringify({ title: `Google core update rolling out: ${r.name} (freeze in force)`, body: openBody(r), labels: [LABEL] }) });
    if (!res.ok) throw new Error(`could not open the rollout issue (${res.status})`);
    console.log(`Opened issue #${((await res.json()) as { number: number }).number}.`);
  }
  if (r.state === "finished" && mine && mine.state === "open" && r.endedAt) {
    await gh(`/issues/${mine.number}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: `The dashboard shows ${r.name} finished at ${r.endedAt.slice(0, 16).replace("T", " ")} UTC. The freeze lifts now. Judge the result from ${judgeFrom(r.endedAt)} (seven full days later) against 21 Nov to 4 Dec, then ship from the recovery kit one change at a time and re-baseline the watch.` }),
    });
    await gh(`/issues/${mine.number}`, { method: "PATCH", body: JSON.stringify({ state: "closed" }) });
    console.log(`Closed issue #${mine.number}.`);
  }
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
