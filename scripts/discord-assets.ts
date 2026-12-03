// Uploads the servers' graphics (owner, 2026-12-03: "make sure that we have the really good graphics") from
// social/discord-assets/<server>/: custom emoji, Penny stickers and (deals) the server icon. Dispatch-only
// (discord-assets.yml). SEASON=xmas until 27 Dec, plain after (auto picks by date); every asset has both.
// It adds what is missing by name. With REPLACE=yes it swaps an existing emoji or sticker of the same name for the
// season's version (the only thing it ever deletes is its own asset, to put the new one in its place).
import fs from "node:fs";
import path from "node:path";
import { HUB_GUILD } from "../src/lib/discord/hub-layout";

const API = "https://discord.com/api/v10";
type R = { status: number; json: any };

async function call(token: string, method: string, p: string, body?: unknown, form?: FormData): Promise<R> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${p}`, {
      method,
      headers: { authorization: `Bot ${token}`, ...(form ? {} : { "content-type": "application/json" }), "x-audit-log-reason": "Server graphics (discord-assets.ts)" },
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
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
const ok = (s: number) => s >= 200 && s < 300;

/** The season's file for each asset name: name -> path. */
export function seasonFiles(dir: string, season: "xmas" | "plain"): Map<string, string> {
  const out = new Map<string, string>();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /\.(png|jpg)$/.test(x))) {
    const base = f.replace(/\.(png|jpg)$/, "");
    const xmas = base.endsWith("_xmas");
    const name = base.replace(/_xmas$/, "");
    if (xmas === (season === "xmas")) out.set(name, path.join(dir, f));
  }
  return out;
}

export const pickSeason = (now: Date, asked?: string): "xmas" | "plain" =>
  asked === "xmas" || asked === "plain" ? asked : now < new Date("2026-12-28T00:00:00Z") ? "xmas" : "plain";

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) return console.log("discord-assets: no bot token");
  const server = (process.env.SERVER ?? "hub").trim();
  if (server !== "hub" && server !== "deals") throw new Error("SERVER is hub or deals");
  const guild = server === "hub" ? HUB_GUILD : (process.env.GUILD ?? "").trim();
  if (!/^\d{17,20}$/.test(guild)) throw new Error("GUILD (the deals server's id) is needed");
  const season = pickSeason(new Date(), process.env.SEASON?.trim());
  const replace = (process.env.REPLACE ?? "").trim() === "yes";
  const root = `social/discord-assets/${server}`;
  console.log(`${server} (${guild}), season ${season}${replace ? ", replacing" : ""}`);
  let failed = 0;

  // emoji (50 slots on a server with no boosts)
  const have = ((await call(token, "GET", `/guilds/${guild}/emojis`)).json ?? []) as { id: string; name: string }[];
  for (const [name, file] of seasonFiles(`${root}/emoji`, season)) {
    const old = have.find((e) => e.name === name);
    if (old && !replace) continue;
    if (old) await call(token, "DELETE", `/guilds/${guild}/emojis/${old.id}`);
    const r = await call(token, "POST", `/guilds/${guild}/emojis`, { name, image: `data:image/png;base64,${fs.readFileSync(file).toString("base64")}` });
    console.log(`${ok(r.status) ? "ok" : `HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`} :${name}:`);
    if (!ok(r.status)) failed++;
  }

  // stickers (5 slots with no boosts)
  const stickers = ((await call(token, "GET", `/guilds/${guild}/stickers`)).json ?? []) as { id: string; name: string }[];
  for (const [name, file] of seasonFiles(`${root}/stickers`, season)) {
    const old = stickers.find((s) => s.name === name);
    if (old && !replace) continue;
    if (old) await call(token, "DELETE", `/guilds/${guild}/stickers/${old.id}`);
    const form = new FormData();
    form.append("name", name);
    form.append("description", `Penny the cat: ${name.replace(/^penny-/, "").replace(/-/g, " ")}`);
    form.append("tags", "cat");
    form.append("file", new Blob([fs.readFileSync(file)], { type: "image/png" }), `${name}.png`);
    const r = await call(token, "POST", `/guilds/${guild}/stickers`, undefined, form);
    console.log(`${ok(r.status) ? "ok" : `HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`} sticker ${name}`);
    if (!ok(r.status)) failed++;
  }

  // the deals server's icon (the hub's is set by discord-hub-tidy's icon mode)
  if (server === "deals") {
    const icon = seasonFiles(`${root}/icon`, season).get("deals-icon");
    if (icon) {
      const r = await call(token, "PATCH", `/guilds/${guild}`, { icon: `data:image/png;base64,${fs.readFileSync(icon).toString("base64")}` });
      console.log(`${ok(r.status) ? "ok" : `HTTP ${r.status}`} icon`);
      if (!ok(r.status)) failed++;
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("discord-assets.ts")) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
