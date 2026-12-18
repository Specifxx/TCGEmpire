// The hub's 🎁・giveaways room (owner, 2026-12-07: "put all our giveaways on the discord"). Pure, so it is tested without Discord;
// scripts/discord-giveaways.ts reads the room and the public winners list and does what this plans, once a day:
//
//   - one board message that lists every open giveaway, kept up to date by editing it (never a new post a day)
//   - one announcement when a round opens, one last-day call, one winner post per draw (there are no redraws)
//
// Each post ends with an invisible-ish marker line (-# gw:<what>:<key>) so a post is never made twice, whatever the schedule.
// Winners are shown exactly as the public Winners spotlight shows them (their chosen name, country, ticket, drand round): never an
// email, id or address. No pings: allowed_mentions is empty on every post.
import { DISCORD_HUB_INVITE, DISCORD_POINTS, GIVEAWAY_SITES, GIVEAWAYS, giveawayState, SHARER_FROM, type Giveaway } from "../giveaway";
import { giveawayLink, openGiveaways } from "./giveaway-bot";

export const GIVEAWAYS_ROOM = "1573095082104590346";
export const BOARD_MARK = "-# gw:board";
/** A last-day call goes out once the close is under this many hours away. */
export const LAST_CALL_H = 30;

export type WinnerCard = {
  giveaway: string;
  site: string;
  title: string;
  prizeShort: string;
  name: string;
  country?: string | null;
  ticket: number;
  totalTickets: number;
  entrants: number;
  drandRound: number;
  attempt: number;
  status: string;
};

/** The month's top sharers, from /api/giveaway/sharers (short public names only). */
export type SharerBoard = { started: boolean; top: { name: string; friends: number }[]; prize?: string };

export type RoomMessage = { id: string; content: string; authorId: string };
export type Post = { mark: string; content: string; embed?: Record<string, unknown> };
export type RoomPlan = { board: { edit: string | null; content: string }; posts: Post[] };

const ts = (iso: string, style = "f") => `<t:${Math.floor(Date.parse(iso) / 1000)}:${style}>`;
const site = (g: Giveaway) => GIVEAWAY_SITES[g.site];

export function boardText(now: Date, list: Giveaway[] = GIVEAWAYS, sharers: SharerBoard | null = null): string {
  const open = openGiveaways(now, list);
  const lines = ["🎁 **Every open giveaway**", ""];
  if (!open.length) lines.push("None open right now. New rounds are announced here.");
  // The game first (owner, 2026-12-08: members look for "Pokémon", not a site's name), and a named link, never a raw tracked URL.
  for (const g of open) lines.push(`**${site(g).game}** · ${g.prizeShort} · closes ${ts(g.closesAt, "R")} · [Enter on ${site(g).name}](<${giveawayLink(g, null)}>)`);
  lines.push(
    "",
    `💜 **In this server? +${DISCORD_POINTS} points in each one.** Type \`/giveaway\` in any room here and tap the giveaway's button: the points land on your entry. Free, once per giveaway.`,
    ...sharerLines(now, sharers),
    "-# Free to enter, no purchase necessary. Each site's rules page has the full terms. Updated daily.",
    BOARD_MARK,
  );
  return lines.join("\n");
}

/** The share-to-earn lines (owner, 2026-12-18): how to share, and the month's top sharers once the monthly prize has started. */
export function sharerLines(now: Date, sharers: SharerBoard | null): string[] {
  const lines = ["", "📣 **Share and earn.** Type `/share` for your own invite link: every friend who joins with it and confirms their email adds tickets to your entry."];
  const started = now.getTime() >= Date.parse(SHARER_FROM);
  if (!started) {
    lines.push(`From ${ts(SHARER_FROM, "D")}, whoever brings the most new members each month also wins ${sharers?.prize ?? "a booster pack"}.`);
    return lines;
  }
  const top = (sharers?.top ?? []).filter((t) => t.friends > 0).slice(0, 5);
  lines.push(`**Top sharers this month** (prize: ${sharers?.prize ?? "a booster pack"})`);
  if (!top.length) lines.push("No one yet. Be the first: `/share`.");
  top.forEach((t, k) => lines.push(`${k + 1}. ${t.name} · ${t.friends} new member${t.friends === 1 ? "" : "s"}`));
  return lines;
}

function openPost(g: Giveaway): Post {
  return {
    mark: `-# gw:open:${g.key}`,
    content: [
      `🎉 **New ${site(g).game} giveaway: ${g.prizeShort}**`,
      `${g.prize}. Free to enter until ${ts(g.closesAt)}, drawn ${g.drawOn}.`,
      `Type \`/giveaway\` here for your +${DISCORD_POINTS} Discord points, then [enter on ${site(g).name}](<${giveawayLink(g, null)}>).`,
    ].join("\n"),
    embed: { title: g.title.slice(0, 250), url: giveawayLink(g, null), color: 0xf59e0b, thumbnail: { url: g.imageUrl }, footer: { text: `${site(g).name} · free to enter, no purchase necessary` } },
  };
}

function lastCallPost(g: Giveaway): Post {
  return {
    mark: `-# gw:last:${g.key}`,
    content: `⏰ **Last day, ${site(g).game}: ${g.prizeShort}** closes ${ts(g.closesAt, "R")}. Check in today, and run \`/giveaway\` here if you haven't added your +${DISCORD_POINTS} Discord points yet. [Enter on ${site(g).name}](<${giveawayLink(g, null)}>)`,
  };
}

function winnerPost(w: WinnerCard, g: Giveaway | undefined): Post {
  const from = w.country ? ` from ${w.country}` : "";
  const where = g ? site(g).name : w.site;
  return {
    mark: `-# gw:won:${w.giveaway}:${w.attempt}`,
    content: [
      `🏆 **${where} giveaway${w.attempt > 0 ? " (redraw)" : ""}: ${w.name}${from} wins ${w.prizeShort}!**`,
      `Ticket #${w.ticket.toLocaleString("en-AU")} of ${w.totalTickets.toLocaleString("en-AU")}, ${w.entrants.toLocaleString("en-AU")} entrants, drawn with public drand round ${w.drandRound} so anyone can check it.`,
      `Winner: check your email and claim within the window. Everyone else: the next round is on the board above.`,
    ].join("\n"),
  };
}

/** What to post and edit, from the room's recent messages (newest first is fine) and the public winners list. */
export function planRoom(messages: RoomMessage[], botId: string, winners: WinnerCard[], now: Date, list: Giveaway[] = GIVEAWAYS, sharers: SharerBoard | null = null): RoomPlan {
  const mine = messages.filter((m) => m.authorId === botId);
  const seen = new Set(mine.flatMap((m) => m.content.split("\n").filter((l) => l.startsWith("-# gw:"))));
  const board = mine.find((m) => m.content.includes(BOARD_MARK));
  const posts: Post[] = [];
  for (const g of list) {
    const st = giveawayState(g, now);
    if (st !== "open") continue;
    const o = openPost(g);
    if (!seen.has(o.mark)) posts.push(o);
    const left = Date.parse(g.closesAt) - now.getTime();
    const l = lastCallPost(g);
    if (left > 0 && left <= LAST_CALL_H * 3600_000 && !seen.has(l.mark)) posts.push(l);
  }
  const byKey = new Map(list.map((g) => [g.key, g]));
  for (const w of winners) {
    if (w.status === "expired") continue;
    const p = winnerPost(w, byKey.get(w.giveaway));
    if (!seen.has(p.mark)) posts.push(p);
  }
  return { board: { edit: board?.id ?? null, content: boardText(now, list, sharers) }, posts: posts.map((p) => ({ ...p, content: `${p.content}\n${p.mark}` })) };
}

export const HUB_INVITE = DISCORD_HUB_INVITE;
