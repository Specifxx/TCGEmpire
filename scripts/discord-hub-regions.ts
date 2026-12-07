// The hub's region rooms (lib/discord/hub-regions.ts): makes any room that is missing (once), then posts the day's store-checked
// deals into the room of each deal's market. Reads TCG Prices' public data from GitHub; never visits a store, never deletes, never
// pings. DRY=1 prints instead of posting or creating.
import { HUB_GUILD } from "../src/lib/discord/hub-layout";
import { HUB_REGION_CATEGORY, HUB_REGION_ROOMS, pickHubDeals, planRegionRooms, postedDropIds } from "../src/lib/discord/hub-regions";
import type { Drop, Product, Store, Summary } from "../src/lib/discord/deals-feed";

const API = "https://discord.com/api/v10";
const RAW = "https://raw.githubusercontent.com/Specifxx/tcgcompare/main/data/public";

async function call(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json: any }> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${p}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Hub region rooms" },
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
      json = text.slice(0, 300);
    }
    return { status: r.status, json };
  }
  return { status: 429, json: null };
}

async function raw<T>(file: string): Promise<T> {
  const r = await fetch(`${RAW}/${file}`, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const dry = process.env.DRY === "1";
  if (!token) return console.log("hub regions: no bot token, nothing to do");
  const guild = (process.env.GUILD ?? "").trim() || HUB_GUILD;

  const chans = ((await call(token, "GET", `/guilds/${guild}/channels`)).json ?? []) as any[];
  const plan = planRegionRooms(chans);
  const ids: Record<string, string> = { ...plan.existing };
  let failed = 0;
  if (plan.create.length) {
    if (dry) console.log(`[dry] would make ${plan.create.map((r) => r.name).join(", ")}${plan.category ? "" : ` under a new ${HUB_REGION_CATEGORY}`}`);
    else {
      let cat = plan.category;
      if (!cat) {
        const c = await call(token, "POST", `/guilds/${guild}/channels`, { name: HUB_REGION_CATEGORY, type: 4 });
        cat = c.json?.id ?? null;
        console.log(c.status < 300 ? `made the category ${HUB_REGION_CATEGORY}` : `HTTP ${c.status} making the category: ${JSON.stringify(c.json).slice(0, 200)}`);
      }
      for (const r of plan.create) {
        const c = await call(token, "POST", `/guilds/${guild}/channels`, { name: r.name, type: 0, topic: r.topic, ...(cat ? { parent_id: cat } : {}) });
        if (c.status < 300 && c.json?.id) {
          ids[r.key] = c.json.id;
          console.log(`made ${r.name}`);
        } else {
          failed++;
          console.log(`HTTP ${c.status} making ${r.name}: ${JSON.stringify(c.json).slice(0, 200)}`);
        }
      }
    }
  }

  // What each room already has, so a drop is posted once.
  const seen: string[] = [];
  for (const r of HUB_REGION_ROOMS) {
    if (!ids[r.key]) continue;
    const m = await call(token, "GET", `/channels/${ids[r.key]}/messages?limit=100`);
    for (const x of (m.json ?? []) as any[]) seen.push(String(x.content ?? ""));
  }
  const [log, storeList, catalog, summary] = await Promise.all([
    raw<{ drops: Drop[] }>("sniper-drops.json"),
    raw<Store[]>("stores.json"),
    raw<{ products: Product[] }>("catalog.json"),
    raw<Record<string, Summary>>("summary.json"),
  ]);
  const picks = pickHubDeals(log.drops ?? [], new Map(storeList.map((s) => [s.key, s])), new Map(catalog.products.map((p) => [p.id, p])), summary, postedDropIds(seen));
  console.log(`hub regions: ${picks.length} to post`);
  for (const p of picks) {
    const room = ids[p.room];
    if (dry || !room) {
      console.log(`[${dry ? "dry" : "no room"}] ${p.room}: ${p.name}`);
      continue;
    }
    const r = await call(token, "POST", `/channels/${room}/messages`, { content: p.content, embeds: [p.embed], allowed_mentions: { parse: [] } });
    console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`} ${p.room}: ${p.name}`);
    if (r.status >= 300) failed++;
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("discord-hub-regions.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
