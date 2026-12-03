// One Deal Planet invite per place we share it (growth plan, 2026-12-03: "add invite-link source tracking so we see which
// channel brings members"). Discord counts each invite's uses; scripts/discord-deals-invites.ts makes the missing ones
// ("make") and reads the counts by source ("read"). Codes live in data/discord/deal-planet-invites.json, which the
// make run prints for a commit. The first invite (MXZBQudnxc, made at setup) is "setup": the TCG Prices footer and the
// hub's first announcement share it until they move to their own.

export const INVITE_CHANNEL = "1577865911405121616"; // #welcome

export const SOURCES = [
  "tcgprices-footer",
  "tcgprices-drops-page",
  "drops-embed",
  "hub-announce",
  "hub-rooms",
  "price-email",
  "x",
  "instagram",
  "reddit",
  "partner-swap",
  "directory-disboard",
  "directory-discadia",
  "directory-discordservers",
  "deal-card",
  "member-invite",
  "scent",
  "kaeyoung",
  "figure",
  "brick",
] as const;
export type Source = (typeof SOURCES)[number] | "setup";

export type InviteMap = Record<string, string>; // source -> code

/** Which sources still need an invite. */
export const missing = (have: InviteMap): string[] => SOURCES.filter((s) => !have[s]);

/** Uses per source from Discord's invite list, biggest first; codes we never mapped are "other". */
export function bySource(map: InviteMap, invites: { code: string; uses?: number }[]): { source: string; uses: number }[] {
  const of = new Map(Object.entries(map).map(([s, c]) => [c, s]));
  const t = new Map<string, number>();
  for (const i of invites) {
    const s = of.get(i.code) ?? "other";
    t.set(s, (t.get(s) ?? 0) + (i.uses ?? 0));
  }
  return [...t].map(([source, uses]) => ({ source, uses })).sort((a, b) => b.uses - a.uses || a.source.localeCompare(b.source));
}
