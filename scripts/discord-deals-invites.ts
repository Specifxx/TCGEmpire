// Deal Planet's invite per source (lib/discord/deals-invites.ts). MODE=make creates the missing ones (never expiring,
// never deleting one) and prints the full map to commit; MODE=read prints uses by source.
import fs from "node:fs";
import { DEALS_GUILD } from "../src/lib/discord/deals-feed";
import { INVITE_CHANNEL, bySource, missing, type InviteMap } from "../src/lib/discord/deals-invites";

const FILE = "data/discord/deal-planet-invites.json";
const API = "https://discord.com/api/v10";

async function call(token: string, method: string, p: string, body?: unknown) {
  const r = await fetch(`${API}${p}`, {
    method,
    headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Deal Planet invite per source" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return { status: r.status, json: (await r.json().catch(() => null)) as any };
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) return console.log("no bot token");
  const map = JSON.parse(fs.readFileSync(FILE, "utf8")) as InviteMap;
  if ((process.env.MODE ?? "read") === "make") {
    for (const s of missing(map)) {
      const r = await call(token, "POST", `/channels/${INVITE_CHANNEL}/invites`, { max_age: 0, max_uses: 0, unique: true });
      if (r.status < 300 && r.json?.code) map[s] = r.json.code;
      console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status}`} ${s} ${r.json?.code ?? ""}`);
      await new Promise((res) => setTimeout(res, 1200));
    }
    console.log(`MAP ${JSON.stringify(map)}`);
    return;
  }
  const inv = await call(token, "GET", `/guilds/${DEALS_GUILD}/invites`);
  const g = await call(token, "GET", `/guilds/${DEALS_GUILD}?with_counts=true`);
  console.log(`members: ${g.json?.approximate_member_count ?? "?"} (${g.json?.approximate_presence_count ?? "?"} online)`);
  for (const r of bySource(map, inv.json ?? [])) console.log(`${r.source}: ${r.uses}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
