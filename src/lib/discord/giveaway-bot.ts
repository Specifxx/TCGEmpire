// /giveaway in the Discord hub (owner, 2026-12-07: "put all our giveaways on the discord … joining the discord server gives you more
// entries into the giveaway"). Run INSIDE the hub, it answers privately with every open giveaway and, for each, a button to that
// site's giveaway page carrying the member's signed bonus code (lib/discord/giveaway-code.ts) in the URL's #fragment, so the code
// never reaches a server log or a referrer. Run anywhere else, it says where the hub is. Discord signs every interaction, so the
// guild and the member's id are Discord's, not the caller's.
import { DISCORD_HUB_INVITE, DISCORD_POINTS, GIVEAWAY_SITES, GIVEAWAYS, giveawayState, MAX_REFERRALS, SHARER_FROM, SHARER_PRIZE, weightsOf, type Giveaway } from "../giveaway";
import { CODE_TTL_MIN, signDiscordCode } from "./giveaway-code";
import { HUB_GUILD } from "./hub-layout";

const EPHEMERAL = 64;
const LINK_BUTTON = 5;

export const GIVEAWAY_COMMAND = {
  name: "giveaway",
  description: `Every open giveaway, and your +${DISCORD_POINTS} points for being in this server`,
  integration_types: [0],
  contexts: [0],
};

export type GiveawayInteraction = { guild_id?: string; member?: { user?: { id?: string } } };

/** The open rounds, soonest close first. */
export function openGiveaways(now: Date, list: Giveaway[] = GIVEAWAYS): Giveaway[] {
  return list.filter((g) => giveawayState(g, now) === "open").sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
}

/** The giveaway page of a round, with the bonus code in the fragment the page's box reads. */
export function giveawayLink(g: Giveaway, code: string | null): string {
  const base = `${GIVEAWAY_SITES[g.site].url}/giveaway?utm_source=discord&utm_medium=social&utm_campaign=hub-giveaway`;
  return code ? `${base}#discord=${encodeURIComponent(code)}` : base;
}

const closes = (g: Giveaway) => `<t:${Math.floor(Date.parse(g.closesAt) / 1000)}:R>`;

export function giveawayReply(i: GiveawayInteraction, secret: () => Uint8Array, now = new Date()): Record<string, unknown> {
  const open = openGiveaways(now);
  const userId = i.member?.user?.id;
  const inHub = i.guild_id === HUB_GUILD && !!userId;
  if (!inHub) {
    return {
      type: 4,
      data: {
        flags: EPHEMERAL,
        allowed_mentions: { parse: [] },
        content: `Our giveaways live in **TCG Deals & Restocks**. Join it, run \`/giveaway\` there, and every giveaway you enter gets **+${DISCORD_POINTS} points**: ${DISCORD_HUB_INVITE}`,
      },
    };
  }
  if (!open.length) {
    return {
      type: 4,
      data: { flags: EPHEMERAL, allowed_mentions: { parse: [] }, content: "No giveaway is open right now. The next ones are announced in the giveaways room." },
    };
  }
  let code: string | null = null;
  try {
    code = signDiscordCode(secret(), userId!, now.getTime());
  } catch {
    code = null;
  }
  const lines = [
    "**Open giveaways**",
    ...open.map((g) => `• **${GIVEAWAY_SITES[g.site].name}**: ${g.prizeShort}, closes ${closes(g)}`),
    "",
    code
      ? `Thanks for being here: the buttons below add **+${DISCORD_POINTS} points** (${DISCORD_POINTS} more tickets) to each giveaway you enter through them. Sign in on the page and enter; the points apply once per giveaway. The links are yours alone and work for ${CODE_TTL_MIN} minutes; run \`/giveaway\` again any time for fresh ones.`
      : "Enter on each site's page below.",
    "-# Free to enter, no purchase necessary. One Discord account counts once per giveaway.",
  ];
  const buttons = open.slice(0, 25).map((g) => ({ type: 2, style: LINK_BUTTON, label: `${GIVEAWAY_SITES[g.site].name}: enter`.slice(0, 80), url: giveawayLink(g, code) }));
  const rows: { type: 1; components: typeof buttons }[] = [];
  for (let k = 0; k < buttons.length && rows.length < 5; k += 5) rows.push({ type: 1, components: buttons.slice(k, k + 5) });
  return { type: 4, data: { flags: EPHEMERAL, allowed_mentions: { parse: [] }, content: lines.join("\n"), components: rows } };
}

// /share (owner, 2026-12-18: "leverage [the Discord] to get people to share our websites … give them entries"). Answers privately,
// with no database read: each open giveaway's page opens on its "Invite friends" box, where the signed-in member's own invite link
// is. Only a friend who joins with that link and confirms their email earns anything (lib/giveaway.ts REFERRAL_POINTS and the
// monthly SHARER_PRIZE), so clicks, self-clicks and bots earn nothing. It asks members not to post the link where it is spam.
export const SHARE_COMMAND = {
  name: "share",
  description: "Your own invite link for each giveaway, and what sharing earns",
  integration_types: [0],
  contexts: [0],
};

export function shareLink(g: Giveaway): string {
  return `${GIVEAWAY_SITES[g.site].url}/giveaway?utm_source=discord&utm_medium=social&utm_campaign=hub-share#invite`;
}

export function shareReply(i: GiveawayInteraction, now = new Date()): Record<string, unknown> {
  const inHub = i.guild_id === HUB_GUILD && !!i.member?.user?.id;
  if (!inHub) {
    return {
      type: 4,
      data: { flags: EPHEMERAL, allowed_mentions: { parse: [] }, content: `Sharing rewards live in **TCG Deals & Restocks**. Join it and run \`/share\` there: ${DISCORD_HUB_INVITE}` },
    };
  }
  const open = openGiveaways(now);
  if (!open.length) {
    return { type: 4, data: { flags: EPHEMERAL, allowed_mentions: { parse: [] }, content: "No giveaway is open right now, so there is nothing to share yet. New rounds are announced in the giveaways room." } };
  }
  const w = weightsOf(open[0]);
  const monthly = now.getTime() >= Date.parse(SHARER_FROM) ? "this month" : `each month from <t:${Math.floor(Date.parse(SHARER_FROM) / 1000)}:D>`;
  const lines = [
    "**Share the giveaways, earn tickets**",
    "Each button opens that giveaway on the **Invite friends** box. Sign in and enter, and your own invite link is there to copy.",
    `• Every friend who joins with your link and confirms their email: **+${w.referral} points** (${w.referral} tickets), up to ${MAX_REFERRALS} friends per giveaway. Clicks alone earn nothing.`,
    `• Whoever brings the most new members ${monthly} also wins ${SHARER_PRIZE}.`,
    `• Your own public post (X, Instagram, TikTok, Threads, Bluesky, YouTube or Facebook) with the link and #giveaway: paste it in the **Share it** box on the page for more points.`,
    "**Please share it with people who'd want it:** friends, your own socials, your own blog. Not in Reddit threads, other Discord servers or DMs to strangers. Reddit and Discord links never earn points.",
    "-# Free, no purchase necessary. Full terms on each site's giveaway page.",
  ];
  const buttons = open.slice(0, 25).map((g) => ({ type: 2, style: LINK_BUTTON, label: `${GIVEAWAY_SITES[g.site].name}: my link`.slice(0, 80), url: shareLink(g) }));
  const rows: { type: 1; components: typeof buttons }[] = [];
  for (let k = 0; k < buttons.length && rows.length < 5; k += 5) rows.push({ type: 1, components: buttons.slice(k, k + 5) });
  return { type: 4, data: { flags: EPHEMERAL, allowed_mentions: { parse: [] }, content: lines.join("\n"), components: rows } };
}
