import assert from "node:assert/strict";
import test from "node:test";
import { routeQuery } from "../src/lib/analytics/vercel";

// Owner, 2026-12-13: CamCompare's Vercel project is on the On Devil team, so its visits and buy clicks were in no report.
test("a query naming an extra team's project goes to that team with its token; others are left alone", () => {
  const map = new Map([["prj_cam", { team: "team_ONDEVIL", token: "t2" }]]);
  const cam = routeQuery({ teamId: "team_MAIN", projectId: "prj_cam", since: "a" }, "t1", map);
  assert.deepEqual(cam, { q: { teamId: "team_ONDEVIL", projectId: "prj_cam", since: "a" }, token: "t2" });
  const rift = routeQuery({ teamId: "team_MAIN", projectId: "prj_rift" }, "t1", map);
  assert.deepEqual(rift, { q: { teamId: "team_MAIN", projectId: "prj_rift" }, token: "t1" });
  assert.deepEqual(routeQuery({ teamId: "team_MAIN" }, "t1", map).token, "t1");
});
