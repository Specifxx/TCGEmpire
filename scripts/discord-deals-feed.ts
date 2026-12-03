// Posts the day's checked TCG deals into Deal Planet's region forums (lib/discord/deals-feed.ts says which and why).
// Reads TCG Prices' public data from GitHub (no store is visited here: every deal was checked at the store by TCG Prices'
// Sealed Sniper). Creates forum posts only; never edits or deletes. DRY=1 prints instead of posting.
import { DEALS_GUILD, pickFeed, type Drop, type Product, type Store, type Summary } from "../src/lib/discord/deals-feed";

const API = "https://discord.com/api/v10";
const RAW = "https://raw.githubusercontent.com/Specifxx/tcgcompare/main/data/public";

async function call(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json: any }> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${p}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Deal Planet feed" },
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

const bare = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "").replace(/・/g, "").trim().toLowerCase();

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const dry = process.env.DRY === "1";
  if (!token && !dry) return console.log("deals feed: no bot token");
  const guild = (process.env.GUILD ?? "").trim() || DEALS_GUILD;

  const [log, storeList, catalog, summary] = await Promise.all([
    raw<{ drops: Drop[] }>("sniper-drops.json"),
    raw<Store[]>("stores.json"),
    raw<{ products: Product[] }>("catalog.json"),
    raw<Record<string, Summary>>("summary.json"),
  ]);
  const stores = new Map(storeList.map((s) => [s.key, s]));
  const products = new Map(catalog.products.map((p) => [p.id, p]));

  // the region forums and their tags, and every post name already there (active and recently archived)
  const forums = new Map<string, { id: string; tags: Map<string, string> }>();
  const posted = new Set<string>();
  if (token) {
    const chans = ((await call(token, "GET", `/guilds/${guild}/channels`)).json ?? []) as any[];
    for (const c of chans.filter((c) => c.type === 15)) {
      forums.set(bare(c.name), { id: c.id, tags: new Map((c.available_tags ?? []).map((t: any) => [String(t.name).toLowerCase(), t.id])) });
      const arch = await call(token, "GET", `/channels/${c.id}/threads/archived/public?limit=100`);
      for (const t of arch.json?.threads ?? []) posted.add(String(t.name).toLowerCase());
    }
    const active = await call(token, "GET", `/guilds/${guild}/threads/active`);
    for (const t of active.json?.threads ?? []) posted.add(String(t.name).toLowerCase());
  }

  const picks = pickFeed(log.drops ?? [], stores, products, summary, posted);
  console.log(`deals feed: ${log.drops?.length ?? 0} logged, ${picks.length} to post, ${posted.size} posts already there`);
  let failed = 0;
  for (const p of picks) {
    if (dry || !token) {
      console.log(`[dry] ${p.region}: ${p.name}\n${p.content}\n`);
      continue;
    }
    const forum = forums.get(p.region);
    if (!forum) {
      console.log(`no forum ${p.region}`);
      continue;
    }
    const tags = ["trading cards", "checked by bot"].map((n) => forum.tags.get(n)).filter(Boolean);
    const r = await call(token, "POST", `/channels/${forum.id}/threads`, {
      name: p.name,
      applied_tags: tags,
      message: { content: p.content, embeds: [p.embed], allowed_mentions: { parse: [] } },
    });
    console.log(`${r.status >= 200 && r.status < 300 ? "ok" : `HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`} ${p.region}: ${p.name}`);
    if (r.status >= 300) failed++;
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("discord-deals-feed.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
