// Everything the checks need from the outside world, as one injectable bundle. The
// real implementations live in real-deps.ts; the tests pass fakes. Nothing in
// checks.ts imports a database client, reads the environment or calls fetch directly.
import type { InboxCounts } from "./types";
import type { TransferSample } from "./thresholds";
import type { FetchLike } from "./neon";

export interface MarketFreshness {
  country: string;
  newest: Date | null;
  inStock: number;
}

export interface WorkflowRun {
  status: string;
  conclusion: string | null;
  createdAt: Date;
}

export interface OpsDeps {
  now: Date;
  /** Names to values. Checks read only the names they document. */
  env: Record<string, string | undefined>;
  fetch: FetchLike;
  sleep(ms: number): Promise<void>;

  /** The operational database, or null where the caller has no connection to it. */
  db: null | {
    /** Resolves when `SELECT 1` answers; rejects with the driver's error otherwise. */
    ping(): Promise<void>;
    priceFreshness(): Promise<MarketFreshness[]>;
    sealedNewest(): Promise<Date | null>;
    auctions(): Promise<{ newestUpdate: Date | null; count: number }>;
    ebayAdsNewest(): Promise<Date | null>;
    /** Member check-ins (LoyaltyDay) and the free Premium days claimed: the last day's, and the week's. */
    loyalty?(): Promise<{ newest: Date | null; checkins7d: number; members7d: number; claims7d: number }>;
    /** Members' featured listings (lib/featured/): the oldest still waiting for its eBay check. Optional: older deps lack it. */
    featuredOldestPending?(): Promise<Date | null>;
    /** Sister sites' paid featured listings (lib/sister-ads/): the oldest paid one still waiting for the owner's approval. Optional. */
    sisterAdOldestPending?(): Promise<Date | null>;
    storeHealthNewest(): Promise<Date | null>;
    inbox(): Promise<InboxCounts>;
    /** Stores plans (lib/store-plan.ts): how many exist, and the paid ones not yet linked to a tracked store. */
    /** The one-off Premium passes' tallies (lib/premium-pass.ts): Founder seats taken and Day, Week and Month Passes sold. */
    premiumPasses?: () => Promise<{ founderSeats: number; daySold: number; weekSold: number; monthSold: number }>;
    /** Premium deal alerts (lib/deal-alerts-run.ts): active alerts and the run's last stamp. */
    dealAlerts?: () => Promise<{ active: number; lastRun: Date | null }>;
    /** The partner programme (lib/partners): partners, visits counted in 7 days, and payout requests waiting. */
    partners?: () => Promise<{ active: number; visits7d: number; shoppers7d: number; openPayouts: { code: string; amountCents: number; requestedAt: Date }[] }>;
    storePlans?(): Promise<{ total: number; unlinked: { storeName: string; createdAt: Date; activeUntil: Date | null }[] }>;
    /** TCGplayer Riftbound sets the sealed import could not map to SETS (lib/sealed-import.ts, recordUnknownSets); null before the first import wrote the row. */
    unknownSets?(): Promise<{ checkedAt: Date | null; sets: { setName: string; sample: string }[] } | null>;
  };

  /** Files from a checkout of the repository; absent on the website. */
  repo?: {
    newestHistoryDay(): string | null;
    publicSnapshotAt(): Date | null;
  };

  /** The GitHub API for this repository; absent when there is no token. */
  github?: {
    /** Newest runs of one workflow file, newest first. */
    runs(workflowFile: string): Promise<WorkflowRun[]>;
    /** State of the newest Production deployment: "success", "failure", "in_progress" … */
    productionDeploy(): Promise<{ state: string; description: string; createdAt: Date } | null>;
  };

  /** Connection strings, used only to find the Neon project. Never logged. */
  databaseUrls: { operational: string | null; history: string | null };

  /** Carried between runs. */
  state: { neonProjects: Record<string, string>; samples: Record<string, TransferSample[]> };
}

export const SITE = "https://riftcompare.com";
