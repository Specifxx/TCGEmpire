// The hub's layout, read and tidied (owner, 2026-12-01: "tidy up our discord and make it much nicer and modern").
// MODE=read (default) prints the server's categories, channels (name, type, topic, position), roles and settings.
// MODE=icon sets the server icon from social/hub-icon/<ICON>.png (owner, 2026-12-01: "I need an icon for the discord
// server"; plain, or santa until 27 Dec).
// MODE=apply sets the layout in lib/discord/hub-layout.ts: names, topics, categories and order. It only renames,
// re-describes and moves rooms; it never deletes a channel, a message or a role. Dispatch-only (discord-hub-tidy.yml).
import fs from "node:fs";
import { HUB_GUILD, HUB_LAYOUT, planLayout, type HubChannel } from "../src/lib/discord/hub-layout";

const API = "https://discord.com/api/v10";

async function call(token: string, method: string, path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  for (let tries = 0; tries < 4; tries++) {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Hub tidy (discord-hub-tidy.ts)" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 429) {
      const j = (await r.json().catch(() => ({}))) as { retry_after?: number };
      await new Promise((res) => setTimeout(res, Math.ceil((j.retry_after ?? 2) * 1000) + 250));
      continue;
    }
    const text = await r.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text.slice(0, 300);
    }
    return { status: r.status, json };
  }
  return { status: 429, json: null };
}

const TYPE: Record<number, string> = { 0: "text", 2: "voice", 4: "category", 5: "announcement", 13: "stage", 15: "forum", 16: "media" };

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) return console.log("hub-tidy: no bot token");
  const mode = (process.env.MODE ?? "read").trim();
  if (mode === "invite") {
    // A permanent invite to #welcome, so one site surface can be counted on its own
    // (each invite's uses are the join count; the 8 Dec read compares them).
    const r = await call(token, "POST", `/channels/1573094931805773835/invites`, { max_age: 0, max_uses: 0, unique: true });
    const code = (r.json as { code?: string } | null)?.code;
    console.log(`invite: HTTP ${r.status} https://discord.gg/${code ?? "?"}`);
    if (r.status >= 300 || !code) process.exitCode = 1;
    return;
  }
  if (mode === "icon") {
    const name = (process.env.ICON ?? "plain").trim();
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error("ICON must be a file name in social/hub-icon");
    const png = fs.readFileSync(`social/hub-icon/hub-icon-${name}.png`).toString("base64");
    const r = await call(token, "PATCH", `/guilds/${HUB_GUILD}`, { icon: `data:image/png;base64,${png}` });
    console.log(`icon ${name}: HTTP ${r.status}${r.status < 300 ? "" : ` ${JSON.stringify(r.json)}`}`);
    if (r.status >= 300) process.exitCode = 1;
    return;
  }
  const g = await call(token, "GET", `/guilds/${HUB_GUILD}?with_counts=true`);
  const guild = g.json as { name?: string; description?: string | null; icon?: string | null; banner?: string | null; splash?: string | null; features?: string[]; approximate_member_count?: number; system_channel_id?: string | null; rules_channel_id?: string | null; premium_tier?: number } | null;
  console.log(`guild: HTTP ${g.status} ${JSON.stringify({ name: guild?.name, description: guild?.description, icon: !!guild?.icon, banner: !!guild?.banner, features: guild?.features, members: guild?.approximate_member_count, system: guild?.system_channel_id, rules: guild?.rules_channel_id, boost: guild?.premium_tier })}`);
  const c = await call(token, "GET", `/guilds/${HUB_GUILD}/channels`);
  if (!Array.isArray(c.json)) throw new Error(`channels: HTTP ${c.status} ${JSON.stringify(c.json)}`);
  const channels = c.json as HubChannel[];
  const byId = new Map(channels.map((x) => [x.id, x]));
  const cats = channels.filter((x) => x.type === 4).sort((a, b) => a.position - b.position);
  const show = (x: HubChannel) => `  ${x.position}\t${TYPE[x.type] ?? x.type}\t#${x.name}\t${x.id}${x.topic ? `\t“${x.topic.replace(/\n/g, " ").slice(0, 140)}”` : ""}`;
  for (const cat of [{ id: null, name: "(no category)", position: -1, type: 4 } as unknown as HubChannel, ...cats]) {
    console.log(`\n[${cat.name}] ${cat.id ?? ""}`);
    for (const x of channels.filter((y) => y.type !== 4 && (y.parent_id ?? null) === cat.id).sort((a, b) => a.position - b.position)) console.log(show(x));
  }
  const roles = await call(token, "GET", `/guilds/${HUB_GUILD}/roles`);
  if (Array.isArray(roles.json)) console.log(`\nroles: ${(roles.json as { name: string; position: number }[]).sort((a, b) => b.position - a.position).map((r) => r.name).join(", ")}`);
  const me = await call(token, "GET", `/users/@me`);
  console.log(`bot: ${(me.json as { username?: string } | null)?.username ?? "?"}`);

  const plan = planLayout(channels, HUB_LAYOUT);
  console.log(`\nplan: ${plan.edits.length} channel edits, ${plan.create.length} categories to create, ${plan.missing.length} rooms not found${plan.missing.length ? ` (${plan.missing.join(", ")})` : ""}`);
  for (const e of plan.edits) console.log(`  #${byId.get(e.id)?.name ?? e.id} -> ${JSON.stringify(e.patch)}`);
  for (const k of plan.create) console.log(`  create category ${k}`);
  for (const [id, name] of Object.entries(plan.renames)) console.log(`  rename category ${byId.get(id)?.name} -> ${name}`);
  if (mode !== "apply") return;

  // categories first (create the missing ones), then each room's name, topic and parent, then the order
  const catIds: Record<string, string> = { ...plan.categoryIds };
  for (const name of plan.create) {
    const r = await call(token, "POST", `/guilds/${HUB_GUILD}/channels`, { name, type: 4 });
    if (r.status >= 300) throw new Error(`create category ${name}: HTTP ${r.status} ${JSON.stringify(r.json)}`);
    catIds[name] = (r.json as { id: string }).id;
    console.log(`created category ${name}`);
  }
  for (const [id, name] of Object.entries(plan.renames)) {
    const r = await call(token, "PATCH", `/channels/${id}`, { name });
    console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status}`} category ${name}`);
  }
  for (const e of plan.edits) {
    const patch = { ...e.patch } as Record<string, unknown>;
    if (e.category) patch.parent_id = catIds[e.category];
    const r = await call(token, "PATCH", `/channels/${e.id}`, patch);
    console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status}`} #${byId.get(e.id)?.name} ${r.status < 300 ? "" : JSON.stringify(r.json)}`);
  }
  // every room was moved under its category above, one PATCH each: Discord takes only one parent change per bulk call
  const order = plan.order(catIds).map(({ id, position }) => ({ id, position }));
  const r = await call(token, "PATCH", `/guilds/${HUB_GUILD}/channels`, order);
  console.log(`order: HTTP ${r.status} ${r.status < 300 ? "" : JSON.stringify(r.json)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
