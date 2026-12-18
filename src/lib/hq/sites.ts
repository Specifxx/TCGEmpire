// EMPIRE HQ: every site of the family in one list (owner, 2026-11-02, the
// control tower: "one Monday email", one page with a row per site). DECISIONS.md,
// "Empire HQ and the one Monday report".
//
// Each site is joined to the three things HQ reads about it:
//   host     its Search Console property (Google clicks, growth:gsc snapshot)
//   tags     its affiliate-tag prefixes (eBay customid, TCGplayer sharedid)
//   health   either its own monitor's status file on the repo's public
//            `ops-status` branch, or, for a site without a monitor yet, a probe of
//            its home page and its import workflows' latest runs (read from
//            GitHub Actions by RiftCompare's ops monitor, which then mails on red).
//
// PURE data. Adding a site: one row here, a tag prefix in earnings/sites.ts SITES,
// and either a monitor that publishes ops-status (see GundamCompare's
// ops-monitor.yml) or `jobs` to watch.

export interface HqJob {
  /** Workflow file in the site's repo. */
  file: string;
  label: string;
  /** The newest run older than this is late (warn), twice this (or `critH`) is stopped (crit). */
  maxAgeH: number;
  /** Red sooner than twice maxAgeH: a daily job that has missed one run is already losing revenue (owner, 2026-12-02). */
  critH?: number;
}

export interface HqSite {
  key: string;
  label: string;
  url: string;
  /** Search Console host, normalised (no scheme, no www). */
  host: string;
  /** GitHub repo under Specifxx (or under `owner`). */
  repo: string;
  /** The repo's owner when it is not Specifxx (BrickCompare lives in the compare-empire organisation). */
  owner?: string;
  /** Affiliate-tag prefixes whose earnings belong to this site. */
  tags: string[];
  /** Its own monitor publishes ops-status/status.json; null for RiftCompare (HQ reads its report directly) and sites without one. */
  monitor: { workflow: string; everyH: number } | null;
  /** For a site without a monitor: the workflows that keep its prices fresh. */
  jobs?: HqJob[];
  /**
   * Where its committed public data lives (path inside the repo, on main): HQ then counts real eBay and TCGplayer
   * coverage from it (coverage.ts), not just whether the import ran. `tcg` names the TCGplayer price file when it has one.
   */
  coverage?: { dir: string; tcg?: boolean } | { snapshot: true } | { state: string };
  /** RiftCompare holds the target "hold"; everyone else is a sister (+15%/week). */
  rift?: boolean;
}

export const OWNER_REPO = "Specifxx";

export const HQ_SITES: HqSite[] = [
  { key: "rc", label: "RiftCompare", url: "https://riftcompare.com", host: "riftcompare.com", repo: "TCGEmpire", tags: ["rc", "pkmn"], monitor: null, rift: true },
  { key: "oc", label: "OP Compare", url: "https://opcompare.app", host: "opcompare.app", repo: "OpCompare", tags: ["oc"], monitor: { workflow: "watchdog.yml", everyH: 8 }, coverage: { snapshot: true } },
  {
    key: "dex",
    label: "DexCompare",
    url: "https://dexcompare.io",
    host: "dexcompare.io",
    repo: "CompareEmpire",
    tags: ["dex"],
    monitor: null,
    coverage: { dir: "apps/dexcompare-sealed/data/public", tcg: true },
    jobs: [
      { file: "dexcompare-sealed-import.yml", label: "Sealed price import", maxAgeH: 18 },
      { file: "dexcompare-ebay-import.yml", label: "eBay import", maxAgeH: 28, critH: 40 },
    ],
  },
  {
    key: "mtg",
    label: "MTG Compare",
    url: "https://mtgcompare.app",
    host: "mtgcompare.app",
    repo: "mtgcompare",
    tags: ["mtg"],
    monitor: null,
    coverage: { dir: "data/public" },
    jobs: [
      { file: "sealed-import.yml", label: "Sealed price import", maxAgeH: 18 },
      { file: "ebay-import.yml", label: "eBay import", maxAgeH: 28, critH: 40 },
    ],
  },
  { key: "gundam", label: "Gundam Compare", url: "https://gundamcompare.com", host: "gundamcompare.com", repo: "GundamCompare", tags: ["gundam"], monitor: { workflow: "ops-monitor.yml", everyH: 3 }, coverage: { state: "data/state/ebay.json" } },
  { key: "lorcana", label: "Lorcana Compare", url: "https://lorcanacompare.com", host: "lorcanacompare.com", repo: "lorcanacompare", tags: ["lorcana"], monitor: { workflow: "ops-monitor.yml", everyH: 3 }, coverage: { state: "data/state/ebay.json" } },
  { key: "ygo", label: "YGO Compare", url: "https://ygocompare.com", host: "ygocompare.com", repo: "ygocompare", tags: ["ygo"], monitor: { workflow: "ops-monitor.yml", everyH: 3 }, coverage: { state: "data/state/ebay.json" } },
  { key: "cyberpunk", label: "Cyberpunk Compare", url: "https://cyberpunkcompare.com", host: "cyberpunkcompare.com", repo: "cyberpunkcompare", tags: ["cyberpunk"], monitor: { workflow: "ops-monitor.yml", everyH: 3 }, coverage: { state: "data/state/ebay.json" } },
  { key: "bandai", label: "BandaiCompare", url: "https://bandaicompare.com", host: "bandaicompare.com", repo: "bandaicompare", tags: ["bandai"], monitor: { workflow: "ops-monitor.yml", everyH: 3 } },
  { key: "wgc", label: "WargameCompare", url: "https://wargamecompare.com", host: "wargamecompare.com", repo: "wargamecompare", tags: ["wgc"], monitor: { workflow: "ops-monitor.yml", everyH: 168 } },
  // FigureCompare: paused 2026-12-09, back on 2026-12-18 for a 4-week trial (owner; go/no-go 15 Jan 2027). No eBay share (API4 is TCG Prices').
  { key: "figure", label: "FigureCompare", url: "https://figurecompare.com", host: "figurecompare.com", repo: "figurecompare", tags: ["figure"], monitor: { workflow: "ops-monitor.yml", everyH: 3 } },
  // KaeYoung is PAUSED (owner, 2026-12-18, Vercel cost cut: A$1.43 earned in 4 weeks): Vercel project paused, domain kept,
  // scheduled workflows disabled. Put this row back to unpause:
  // { key: "ky", label: "KaeYoung", url: "https://kaeyoung.com", host: "kaeyoung.com", repo: "kaeyoung", tags: ["ky"], monitor: { workflow: "ops-monitor.yml", everyH: 3 } },
  { key: "sc", label: "ScentCompare", url: "https://scentcompare.app", host: "scentcompare.app", repo: "scentcompare", tags: ["sc"], monitor: { workflow: "ops-monitor.yml", everyH: 3 } },
  {
    key: "cc",
    label: "CamCompare",
    url: "https://www.camcompare.app",
    host: "camcompare.app",
    repo: "Camcompare",
    tags: ["cc"],
    monitor: null,
    jobs: [{ file: "refresh-prices.yml", label: "Price refresh", maxAgeH: 12 }],
  },
  // BrickCompare (owner, 2026-11-28): sealed LEGO, launched 28 Nov. No published ops-status yet: HQ watches its price refresh.
  {
    key: "brick",
    label: "BrickCompare",
    url: "https://brickcompare.app",
    host: "brickcompare.app",
    repo: "brickcompare",
    owner: "compare-empire",
    tags: ["brick"],
    monitor: null,
    jobs: [{ file: "refresh-prices.yml", label: "Price refresh", maxAgeH: 14 }],
  },
  // TCG Release Dates (owner, 2026-12-04): SEO proof of concept. Public since launch day; HQ watches its daily sync,
  // whose data commit is the one [deploy] release a day.
  { key: "trd", label: "TCG Release Dates", url: "https://tcgreleasedates.com", host: "tcgreleasedates.com", repo: "tcgreleasedates", owner: "compare-empire", tags: ["trd"], monitor: null,
    jobs: [{ file: "sync.yml", label: "Daily prices", maxAgeH: 26 }],
  },
  // Rip the Box (owner, 2026-12-11): pack opener with real TCGplayer prices. Public like TCG Release Dates; HQ watches its
  // daily sync, whose data commit is the one [deploy] release a day.
  { key: "rtb", label: "Rip the Box", url: "https://ripthebox.com", host: "ripthebox.com", repo: "ripthebox", owner: "compare-empire", tags: ["rtb"], monitor: null,
    jobs: [{ file: "sync.yml", label: "Daily prices", maxAgeH: 26 }],
  },
  // FabCompare and SWUCompare (owner, 2026-12-18): Flesh and Blood and Star Wars: Unlimited, sealed first, data synced daily from
  // TCG Prices by TCGplayer id; HQ watches each daily sync, whose data commit is the one [deploy] release a day.
  { key: "fab", label: "FabCompare", url: "https://fabcompare.app", host: "fabcompare.app", repo: "fabcompare", tags: ["fab"], monitor: null,
    jobs: [{ file: "sync.yml", label: "Daily prices", maxAgeH: 26 }],
  },
  { key: "swu", label: "SWUCompare", url: "https://swucompare.com", host: "swucompare.com", repo: "swucompare", tags: ["swu"], monitor: null,
    jobs: [{ file: "sync.yml", label: "Daily prices", maxAgeH: 26 }],
  },
  // MotorCompare and SportsCardCompare are PAUSED (owner, 2026-12-09: "cut the sites that aren't earning"): their Vercel
  // projects are paused, domains kept, repos untouched, so HQ no longer watches them. Put a row back to unpause.
  // A private repository: Actions runs cannot be read with RiftCompare's token, so only its home page is probed.
  { key: "ce", label: "Compare Empire", url: "https://compareempire.com", host: "compareempire.com", repo: "compareempiretake2", tags: ["ce"], monitor: null, jobs: [] },
];

/** Search Console property → the host HQ_SITES uses: "https://www.x.com/" and "sc-domain:x.com" are both "x.com". */
export const normaliseHost = (prop: string): string =>
  prop
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^sc-domain:/, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");

/** Which site a tag prefix (tagGroup key) belongs to, or null. */
export function siteForTag(prefix: string): HqSite | null {
  return HQ_SITES.find((s) => s.tags.includes(prefix)) ?? null;
}

export const repoPath = (s: Pick<HqSite, "repo" | "owner">) => `${s.owner ?? OWNER_REPO}/${s.repo}`;
export const statusUrl = (s: HqSite) => `https://raw.githubusercontent.com/${repoPath(s)}/ops-status/status.json`;
export const actionsUrl = (s: HqSite, workflow: string) => `https://github.com/${repoPath(s)}/actions/workflows/${workflow}`;
