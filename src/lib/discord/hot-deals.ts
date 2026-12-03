// #hot-deals and "Spotted by" (growth plan, 2026-12-03: "votes, not commission, decide #hot-deals" and "start 'Spotted
// by @name' credit on restocks and deals"). Pure, so it is tested without Discord; scripts/discord-hot-deals.ts reads the
// forums and posts.
//
// Deal Planet: a forum post (a member's or the bot's) from the last HOT_WINDOW_H hours with at least HOT_MIN 👍 is
// reposted once in #hot-deals, linking the post and crediting who spotted it by display name (never a ping).
// Hub: the day's member posts in #restock-sightings go into ONE "Spotted today" roundup with the same credit.

export const HOT_WINDOW_H = 48;
export const HOT_MIN = 2;
export const HOT_PER_RUN = 5;
/** The hub's way into Deal Planet: its own "hub-announce" invite (data/discord/deal-planet-invites.json). */
export const HUB_TO_DEAL_PLANET = "https://discord.gg/MRVevS4zWJ";

export type Thread = {
  id: string;
  name: string;
  parent_id: string;
  owner_id: string;
  created: number;
  votes: number;
  /** the author's display name, already made safe, or null for the bot */
  by: string | null;
};

/** A name shown as plain text: no mention, markdown or link, at most 32 characters. */
export function safeName(h: string): string {
  return h
    .replace(/[\u0000-\u001f\u200b-\u200f\u2028\u2029]/g, "")
    .replace(/[@#<>*_~`|\\[\]()]/g, "")
    .replace(/https?:\/\/\S*/gi, "")
    .trim()
    .slice(0, 32);
}

export const threadUrl = (guild: string, id: string) => `https://discord.com/channels/${guild}/${id}`;

/** Which posts go to #hot-deals now: voted, recent, not already reposted, most votes first. */
export function pickHot(threads: Thread[], alreadyLinked: Set<string>, now = Date.now()): Thread[] {
  const since = now - HOT_WINDOW_H * 3600_000;
  return threads
    .filter((t) => t.created >= since && t.votes >= HOT_MIN && !alreadyLinked.has(t.id))
    .sort((a, b) => b.votes - a.votes || a.created - b.created)
    .slice(0, HOT_PER_RUN);
}

export function hotMessage(guild: string, t: Thread, region: string | null): string {
  const credit = t.by ? `Spotted by **${safeName(t.by) || "a member"}**` : "Checked by the Deal Planet bot";
  return [`🔥 **${t.name.replace(/[*_~`|]/g, "")}**`, `${region ? `${region} · ` : ""}👍 ${t.votes} · ${credit}`, threadUrl(guild, t.id)].join("\n");
}

/** The hub's daily roundup of member sightings, or null when there were none. */
export function spottedRoundup(guild: string, threads: Thread[], now = Date.now()): string | null {
  const since = now - 24 * 3600_000;
  const mine = threads.filter((t) => t.by && t.created >= since).sort((a, b) => b.votes - a.votes || a.created - b.created).slice(0, 10);
  if (!mine.length) return null;
  return [
    `👀 **Spotted today** by members in #restock-sightings`,
    ...mine.map((t) => `• ${t.name.replace(/[*_~`|]/g, "").slice(0, 90)} — spotted by **${safeName(t.by!) || "a member"}** · ${threadUrl(guild, t.id)}`),
    `Seen a restock? Post it in #restock-sightings and get the credit.`,
    `More deals beyond cards (LEGO, figures, tech, beauty), voted up by shoppers: <${HUB_TO_DEAL_PLANET}>`,
  ].join("\n");
}
