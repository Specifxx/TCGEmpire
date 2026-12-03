import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// scripts/vercel-ignore-build.sh: at most one production build every 12 hours
// (owner, 2026-11-02, Vercel cost ceiling). A [deploy] commit within 12 hours of
// the last production deployment (VERCEL_GIT_PREVIOUS_SHA) is skipped; [urgent]
// shortens the gap to 8 hours (owner, 2026-11-19); an unknown last deployment builds (fail open).
const SCRIPT = path.resolve("scripts/vercel-ignore-build.sh");

function repo(prevAgeHours: number) {
  const dir = mkdtempSync(path.join(tmpdir(), "deploy-gap-"));
  const now = 1_800_000_000;
  const git = (args: string[], when?: number) =>
    execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com",
        ...(when ? { GIT_AUTHOR_DATE: `@${when} +0000`, GIT_COMMITTER_DATE: `@${when} +0000` } : {}),
      },
    }).trim();
  git(["init", "-q"]);
  writeFileSync(path.join(dir, "a.txt"), "a\n");
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "release [deploy]"], now - prevAgeHours * 3600);
  const prev = git(["rev-parse", "HEAD"]);
  writeFileSync(path.join(dir, "b.txt"), "b\n");
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "next"], now);
  const builds = (msg: string, extra: Record<string, string> = {}) => {
    const r = spawnSync("bash", [SCRIPT], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_MESSAGE: msg, VERCEL_GIT_PREVIOUS_SHA: prev, NOW_EPOCH: String(now), SITE_ID: "x", ...extra },
    });
    assert.ok(r.status === 0 || r.status === 1, r.stderr);
    return r.status === 1;
  };
  return { builds, done: () => rmSync(dir, { recursive: true, force: true }) };
}

// Since 2026-12-04 there is NO gap (owner: "get rid of the limit"; "the daily price releases must always ignore the limits"):
// on 3 Dec urgent code releases kept resetting the 12-hour gap and every site's price release was skipped. [deploy] still decides.
test("no gap: a [deploy] commit builds right after the last production build; without [deploy] it never does", () => {
  const r = repo(0.1);
  try {
    assert.equal(r.builds("feat: thing [deploy]"), true);
    assert.equal(r.builds("hotfix [deploy] [urgent]"), true);
    assert.equal(r.builds("feat: thing"), false, "no [deploy]: still skipped");
  } finally {
    r.done();
  }
});

test("a price release builds even when a gap is configured", () => {
  const r = repo(0.1);
  try {
    assert.equal(r.builds("feat: thing [deploy]", { MIN_GAP_HOURS: "12" }), false, "code waits for a configured gap");
    for (const subject of ["data: daily prices 2026-12-04 [deploy]", "data: prices 2026-12-04T03:59Z [deploy]", "data: weekly prices 2026-12-04 [deploy]", "Card prices: 2026-12-04T10:42Z (run 1) [deploy]", "DexCompare data: 2026-12-04T11:45Z (run 1) [deploy]", "MTG Compare data: 2026-12-04T10:58Z (run 1) [deploy]"]) {
      assert.equal(r.builds(subject, { MIN_GAP_HOURS: "12" }), true, subject);
    }
  } finally {
    r.done();
  }
});
