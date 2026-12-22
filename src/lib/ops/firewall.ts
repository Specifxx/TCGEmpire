// The Vercel firewall settings we decided on, in ONE place, and how the live ones compare with them.
//
// On 21 Dec 2026 the owner's card moved Bot Protection from "log" to "challenge" on three sites. Ten hours later a job that also ran
// on branch pushes put "log" back, and nobody was told (DECISIONS.md, 2026-12-22). So a setting now changes one way only: edit
// FIREWALL_WANTED, merge, then run the "Firewall settings" workflow by hand (.github/workflows/firewall-settings.yml). The ops
// monitor compares the live settings with this file every three hours (checks.ts, `firewallSettings`).
import type { FetchLike } from "./neon";

export type BotMode = "off" | "log" | "challenge" | "deny";
const STRICTNESS: Record<BotMode, number> = { off: 0, log: 1, challenge: 2, deny: 3 };

export interface FirewallWanted {
  /** The Vercel project's name. */
  project: string;
  site: string;
  /** Vercel's managed Bot Protection. "log" records and lets everything through. */
  botProtection: BotMode;
  /** What a stricter setting turns away on this site, as measured on 21 Dec: the alert says it. */
  stricterStops: string;
}

export const FIREWALL_WANTED: readonly FirewallWanted[] = [
  { project: "dexcompare", site: "DexCompare", botProtection: "log", stricterStops: "Meta's AI helper, link previews and other tools that send people here" },
  { project: "mtgcompare", site: "MTG Compare", botProtection: "log", stricterStops: "link previews and AI helpers that send people here" },
  // Never above "log" while this site answers eBay's account-deletion notices (/api/ebay/account-deletion): "challenge" stopped 4,000
  // of them in ten hours, and eBay disables a key whose endpoint stops answering (tests/firewall-settings.test.ts).
  { project: "tcgprices", site: "TCG Prices", botProtection: "log", stricterStops: "eBay's required account-deletion notices, which can cost us the eBay key" },
];

/** Custom rules taken away on purpose (owner's card, 21 Dec: "drop the log rule"). One that is back was put there by a mistake. */
export const RETIRED_RULES: readonly string[] = ["Rate limit (log): card pages"];

export interface LiveFirewall {
  firewallEnabled?: boolean;
  managedRules?: { bot_protection?: { active?: boolean; action?: string } } | null;
  rules?: { id: string; name: string; active?: boolean }[] | null;
}

export function liveBotMode(live: LiveFirewall): BotMode {
  const bp = live.managedRules?.bot_protection;
  if (live.firewallEnabled === false || !bp?.active) return "off";
  return bp.action && bp.action in STRICTNESS ? (bp.action as BotMode) : "off";
}

export interface FirewallDrift {
  live: BotMode;
  /** The live mode turns away more than we decided. */
  stricter: boolean;
  /** The live mode records or stops less than we decided. */
  looser: boolean;
  /** Retired rules that are live again. */
  retired: { id: string; name: string }[];
}

export function firewallDrift(wanted: FirewallWanted, live: LiveFirewall): FirewallDrift {
  const mode = liveBotMode(live);
  const by = STRICTNESS[mode] - STRICTNESS[wanted.botProtection];
  const retired = (live.rules ?? []).filter((r) => RETIRED_RULES.includes(r.name)).map((r) => ({ id: r.id, name: r.name }));
  return { live: mode, stricter: by > 0, looser: by < 0, retired };
}

/** The PATCH bodies that put the live settings back to what we decided; empty when nothing differs. */
export function firewallChanges(wanted: FirewallWanted, live: LiveFirewall): { action: string; id: string; value: unknown }[] {
  const d = firewallDrift(wanted, live);
  const out: { action: string; id: string; value: unknown }[] = [];
  if (d.stricter || d.looser) {
    const off = wanted.botProtection === "off";
    out.push({ action: "managedRules.update", id: "bot_protection", value: { active: !off, action: off ? "log" : wanted.botProtection } });
  }
  for (const r of d.retired) out.push({ action: "rules.remove", id: r.id, value: null });
  return out;
}

export interface VercelAccess {
  token: string;
  team?: string;
  fetch: FetchLike;
}

async function vercel<T>(v: VercelAccess, method: "GET" | "PATCH", path: string, body?: unknown): Promise<T> {
  const url = new URL(`https://api.vercel.com${path}`);
  if (v.team) url.searchParams.set("teamId", v.team);
  const res = await v.fetch(url.toString(), {
    method,
    headers: { Authorization: `Bearer ${v.token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Vercel answered HTTP ${res.status} on ${path.split("?")[0]}`);
  return (await res.json()) as T;
}

export async function readFirewall(v: VercelAccess, project: string): Promise<{ projectId: string; live: LiveFirewall }> {
  const { id } = await vercel<{ id: string }>(v, "GET", `/v9/projects/${project}`);
  return { projectId: id, live: await vercel<LiveFirewall>(v, "GET", `/v1/security/firewall/config/active?projectId=${id}`) };
}

/** Only scripts/firewall-settings.ts calls this, from the hand-run workflow. */
export async function changeFirewall(v: VercelAccess, projectId: string, change: { action: string; id: string; value: unknown }): Promise<void> {
  await vercel(v, "PATCH", `/v1/security/firewall/config?projectId=${projectId}`, change);
}
