// Deal Planet's #hot-deals from member votes, and the hub's daily "Spotted today" credit (lib/discord/hot-deals.ts).
// Reads forum posts and their 👍 / 🔥 counts; posts only (never edits or deletes); names shown as plain text, never a ping.
// Runs with the deals feed (discord-deals-feed.yml). DRY=1 prints instead of posting.
import { DEALS_GUILD } from "../src/lib/discord/deals-feed";
import { HUB_GUILD } from "../src/lib/discord/hub-layout";
import { SIGHTINGS_FORUM } from "../src/lib/discord/sightings";
import { DEAL_PLANET_FOLDED, hotMessage, pickHot, spottedRoundup, type Thread } from "../src/lib/discord/hot-deals";

const API = "https://discord.com/api/v10";
const HUB_ANNOUNCE = "1564578305166803054";

async function call(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json: any }> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${p}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.status === 429) {
      const j = (await r.json().catch(() => ({}))) as { retry_after?: number };
      await new Promise((res) => setTimeout(res, Math.ceil((j.retry_after ?? 2) * 1000) + 250));
      continue;
    }
    const text = await r.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: r.status, json };
  }
  return { status: 429, json: null };
}

const snowTime = (id: string) => Number((BigInt(id) >> 22n) + 1420070400000n);

/** Forum posts under these forums from the last `hours`, with their starter's vote count and author. */
async function threadsOf(token: string, guild: string, forums: Set<string>, emoji: string, hours: number): Promise<Thread[]> {
  const raw: any[] = [];
  const act = await call(token, "GET", `/guilds/${guild}/threads/active`);
  raw.push(...(act.json?.threads ?? []));
  for (const f of forums) raw.push(...((await call(token, "GET", `/channels/${f}/threads/archived/public?limit=50`)).json?.threads ?? []));
  const since = Date.now() - hours * 3600_000;
  const seen = new Set<string>();
  const out: Thread[] = [];
  for (const t of raw) {
    if (!forums.has(t.parent_id) || seen.has(t.id)) continue;
    seen.add(t.id);
    const created = snowTime(t.id);
    if (created < since) continue;
    const m = await call(token, "GET", `/channels/${t.id}/messages/${t.id}`);
    const a = m.json?.author;
    const votes = ((m.json?.reactions ?? []) as any[]).find((r) => r.emoji?.name === emoji)?.count ?? 0;
    out.push({ id: t.id, name: String(t.name), parent_id: t.parent_id, owner_id: t.owner_id, created, votes, by: a && !a.bot ? String(a.global_name ?? a.username ?? "") : null });
  }
  return out;
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) return console.log("hot deals: no bot token");
  const dry = process.env.DRY === "1";

  // Deal Planet: #hot-deals from 👍. Off since the server was folded into the hub (owner, 2026-12-08).
  const chans = DEAL_PLANET_FOLDED ? [] : (((await call(token, "GET", `/guilds/${DEALS_GUILD}/channels`)).json ?? []) as any[]);
  const hot = chans.find((c) => /hot-deals/.test(c.name));
  const forums = new Map<string, string>(chans.filter((c) => c.type === 15 && /deals-|freebies/.test(c.name)).map((c) => [c.id, c.name]));
  if (hot) {
    const recent = ((await call(token, "GET", `/channels/${hot.id}/messages?limit=100`)).json ?? []) as any[];
    const linked = new Set<string>();
    for (const m of recent) for (const x of String(m.content ?? "").matchAll(/channels\/\d+\/(\d+)/g)) linked.add(x[1]);
    const threads = await threadsOf(token, DEALS_GUILD, new Set(forums.keys()), "👍", 48);
    const picks = pickHot(threads, linked);
    console.log(`deal planet: ${threads.length} recent posts, ${picks.length} to #hot-deals`);
    for (const t of picks) {
      const region = (forums.get(t.parent_id) ?? "").replace(/^.*?deals-/, "").toUpperCase() || null;
      const content = hotMessage(DEALS_GUILD, t, region && region.length <= 3 ? region : null);
      if (dry) {
        console.log(`[dry]\n${content}`);
        continue;
      }
      const r = await call(token, "POST", `/channels/${hot.id}/messages`, { content, allowed_mentions: { parse: [] } });
      console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status}`} hot: ${t.name}`);
      if (r.status < 300 && r.json?.id) await call(token, "POST", `/channels/${hot.id}/messages/${r.json.id}/crosspost`);
    }
  }

  // Hub: one "Spotted today" roundup a day of member sightings
  const recent = ((await call(token, "GET", `/channels/${HUB_ANNOUNCE}/messages?limit=20`)).json ?? []) as any[];
  const postedToday = recent.some((m) => /Spotted today/.test(String(m.content ?? "")) && Date.now() - Date.parse(m.timestamp) < 20 * 3600_000);
  const sightings = await threadsOf(token, HUB_GUILD, new Set([SIGHTINGS_FORUM]), "🔥", 24);
  const text = spottedRoundup(HUB_GUILD, sightings);
  console.log(`hub: ${sightings.length} sightings in 24h, roundup ${text ? (postedToday ? "already posted" : "to post") : "none"}`);
  if (text && !postedToday) {
    if (dry) console.log(`[dry]\n${text}`);
    else console.log(`${(await call(token, "POST", `/channels/${HUB_ANNOUNCE}/messages`, { content: text.slice(0, 1990), allowed_mentions: { parse: [] } })).status} spotted roundup`);
  }
}

if (process.argv[1]?.endsWith("discord-hot-deals.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
