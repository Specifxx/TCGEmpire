// The owner's extra Vercel teams (VERCEL_EXTRA_TEAMS, `slug=team_…`, comma-separated): On Devil holds CamCompare.
// Read by the cost line (costs.ts) and, since 2026-12-13, by the Web Analytics readers (analytics/vercel.ts), so
// Cam's visits and buy clicks reach the reports. No database here.
export function extraVercelTeams(env: string | undefined): { slug: string; id: string }[] {
  return (env ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const [a, b] = x.includes("=") ? x.split("=") : ["", x];
      const id = (b ?? "").trim();
      return { slug: (a || id).trim().toLowerCase(), id };
    })
    .filter((t) => /^team_[A-Za-z0-9]+$/.test(t.id));
}
