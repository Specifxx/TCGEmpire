// /giveaway in the Discord hub (owner, 2026-12-07: "put all our giveaways on the discord … joining the discord server gives you more
// entries into the giveaway"). Run INSIDE the hub, it answers privately with every open giveaway and, for each, a button to that
// site's giveaway page carrying the member's signed bonus code (lib/discord/giveaway-code.ts) in the URL's #fragment, so the code
// never reaches a server log or a referrer. Run anywhere else, it says where the hub is. Discord signs every interaction, so the
// guild and the member's id are Discord's, not the caller's.
import { DISCORD_HUB_INVITE, DISCORD_POINTS, GIVEAWAY_SITES, GIVEAWAYS, giveawayState, type Giveaway } from "../giveaway";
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
