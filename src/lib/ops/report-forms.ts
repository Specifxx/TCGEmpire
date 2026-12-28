// Every site's "report a wrong price" and feedback form files through one GitHub token, REPORTS_GITHUB_TOKEN (lib/reports-github.ts):
// one shared variable of the Vercel team, linked to each site's project. A site not linked to it answers every report with a 503 and nobody hears: TCG Prices from its
// launch, FabCompare and SWUCompare from theirs, until 28 Dec 2026. An empty inbox looks the same as a happy one, so the ops
// monitor asks Vercel which projects hold the variable (checks.ts, `reportFormsCheck`). A new site gets a line here.

export const REPORTS_TOKEN_KEY = "REPORTS_GITHUB_TOKEN";

/** SITE_REPOS key -> the Vercel project that must hold the token. */
export const REPORT_FORM_PROJECTS: Record<string, { site: string; project: string }> = {
  riftcompare: { site: "RiftCompare", project: "riftcompare" },
  opcompare: { site: "OP Compare", project: "opcompare" },
  mtgcompare: { site: "MTG Compare", project: "mtgcompare" },
  dexcompare: { site: "DexCompare", project: "dexcompare" },
  gundamcompare: { site: "Gundam Compare", project: "gundam-compare" },
  lorcanacompare: { site: "Lorcana Compare", project: "lorcana-compare" },
  ygocompare: { site: "YGO Compare", project: "ygocompare" },
  cyberpunkcompare: { site: "Cyberpunk Compare", project: "cyberpunkcompare" },
  compareempire: { site: "Compare Empire", project: "compareempiretake2" },
  wargamecompare: { site: "WargameCompare", project: "wargamecompare" },
  figurecompare: { site: "FigureCompare", project: "figurecompare" },
  tcgpricescompare: { site: "TCG Prices", project: "tcgprices" },
  scentcompare: { site: "ScentCompare", project: "scentcompare" },
  fabcompare: { site: "FabCompare", project: "fabcompare" },
  swucompare: { site: "SWUCompare", project: "swucompare" },
};

/** Sites that file reports but are not checked, and why. */
export const REPORT_FORMS_NOT_CHECKED: Record<string, string> = {
  bandaicompare: "merged into TCG Prices: every page redirects there",
  camcompare: "its Vercel project is in another team, which our key cannot read",
  kaeyoung: "paused",
  waxcompare: "paused",
  motorcompare: "paused",
};

export interface ProjectEnv {
  key?: string;
  target?: string[] | string;
}
export interface SharedEnv extends ProjectEnv {
  projectId?: string[];
}

const isToken = (e: ProjectEnv) => e.key === REPORTS_TOKEN_KEY && [e.target].flat().includes("production");

/** The projects the team's shared token is linked to (GET /v1/env). Names and ids only, never a value. */
export const reportsTokenProjects = (shared: SharedEnv[]): Set<string> => new Set(shared.filter(isToken).flatMap((e) => e.projectId ?? []));

/** Does a project's OWN list (GET /v9/projects/<project>/env, which leaves shared variables out) give production the token? */
export const hasReportsToken = (envs: ProjectEnv[]): boolean => envs.some(isToken);
