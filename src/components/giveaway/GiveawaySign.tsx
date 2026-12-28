import Link from "next/link";
import { NavIcon } from "@/components/NavIcon";
import { currentGiveaway, giveawayState, sydneyDate } from "@/lib/giveaway";

// The giveaway's small sign at the hero's top right (owner, 2026-12-28: "dont make our givaway take up the entire top - just have a small
// signage in the top right hand corner"), a small pill above the headline on phones. It replaces the wide band under the hero of
// 2026-11-22. Server-rendered from the render's date, so a cached home page can show it for up to a day after the close; the /giveaway
// page itself says when entries have closed. For a month after a round closes with no new one open it points at the winner (owner,
// 2026-12-03: winners "in the spotlight").
const WINNER_WINDOW_MS = 30 * 86_400_000;

export function GiveawaySign({ now = new Date() }: { now?: Date }) {
  const G = currentGiveaway(now);
  const state = giveawayState(G, now);
  const won = state === "closed" && now.getTime() - Date.parse(G.closesAt) <= WINNER_WINDOW_MS;
  if (state !== "open" && !won) return null;
  const prize = G.prizeShort.replace(/^an? /, "");
  return (
    <Link href={won ? "/giveaway#winners" : "/giveaway"} prefetch={false} className="give-sign" data-giveaway-sign>
      <NavIcon name={won ? "trophy" : "gift"} className="h-4 w-4 flex-none" />
      <span className="give-words">
        <b>{won ? "Giveaway winner" : "Giveaway"}</b>
        <span>{prize}</span>
      </span>
      {!won && <span className="give-date">ends {sydneyDate(G.closesAt).replace(/ 20\d\d$/, "")}</span>}
    </Link>
  );
}
