// Builds the global deals server (owner, 2026-12-03; lib/discord/deals-layout.ts) in the server the owner made and added
// the bot to. Dispatch-only (discord-deals-setup.yml), with the server's id. Safe to run again: it creates only what is
// missing (matched by name), never deletes, and re-posts a guide only when its room is empty.
// MODE=plan (default) prints what it would do; MODE=apply does it.
import fs from "node:fs";
import {
  ALL_CHANNELS,
  AUTOMOD,
  DEALS_DESCRIPTION,
  DEALS_LAYOUT,
  FORUM_TAGS,
  ONBOARDING_DEFAULTS,
  P,
  REGIONS,
  CATEGORIES,
  ROLES,
  T,
  WELCOME_ROOMS,
  bare,
  botInviteUrl,
  planSetup,
  type Existing,
} from "../src/lib/discord/deals-layout";

const API = "https://discord.com/api/v10";

// Onboarding prompts and options need an id; a new one may be any snowflake-shaped number (Discord assigns the real one).
let seq = 0;
const newId = (): string => String((BigInt(Date.now() - 1420070400000) << 22n) + BigInt(++seq));

async function call(token: string, method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Deal Planet setup (discord-deals-setup.ts)" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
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
const say = (what: string, r: { status: number; json: any }) => console.log(`${ok(r.status) ? "ok" : `HTTP ${r.status}`} ${what}${ok(r.status) ? "" : ` ${JSON.stringify(r.json).slice(0, 300)}`}`);

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const guild = (process.env.GUILD ?? "").trim();
  const apply = (process.env.MODE ?? "plan").trim() === "apply";
  if (!token) return console.log("deals-setup: no bot token");
  if ((process.env.MODE ?? "").trim() === "link") {
    // the link the owner clicks to add the bot to the new server (the bot's user id is its application's id)
    const me = (await call(token, "GET", "/users/@me")).json as { id: string; username: string };
    return console.log(`add ${me.username}: ${botInviteUrl(me.id)}`);
  }
  if (!/^\d{17,20}$/.test(guild)) throw new Error("GUILD must be the server's id (Server Settings > Widget, or right-click the server > Copy Server ID)");

  const g = await call(token, "GET", `/guilds/${guild}`);
  if (!ok(g.status)) throw new Error(`the bot is not in server ${guild} (HTTP ${g.status}): add it with the invite link first`);
  const me = (await call(token, "GET", "/users/@me")).json as { id: string; username: string };
  console.log(`server: ${g.json.name} (${guild}), features ${JSON.stringify(g.json.features)}; bot ${me.username}`);
  const everyone = guild; // the @everyone role's id is the server's id

  // 1. roles
  const roles = ((await call(token, "GET", `/guilds/${guild}/roles`)).json ?? []) as { id: string; name: string }[];
  const roleId: Record<string, string> = {};
  for (const spec of ROLES) {
    const found = roles.find((r) => bare(r.name) === bare(spec.name));
    if (found) roleId[spec.key] = found.id;
    else if (apply) {
      const r = await call(token, "POST", `/guilds/${guild}/roles`, { name: spec.name, color: spec.color, hoist: spec.key === "mod" || spec.key === "hunter", mentionable: false, permissions: "0" });
      say(`role ${spec.name}`, r);
      if (ok(r.status)) roleId[spec.key] = r.json.id;
    } else console.log(`would create role ${spec.name}`);
  }

  // 2. categories and channels
  const list = async () => ((await call(token, "GET", `/guilds/${guild}/channels`)).json ?? []) as Existing[];
  const plan = planSetup(await list());
  console.log(`plan: ${plan.categories.length} categories, ${plan.channels.length} channels to create`);
  if (!apply) {
    for (const k of plan.categories) console.log(`  category ${k}`);
    for (const c of plan.channels) console.log(`  #${c.name} (${c.type === T.FORUM ? "forum" : c.type === T.ANNOUNCEMENT ? "announcement" : c.type === T.VOICE ? "voice" : "text"})`);
    return;
  }
  let existing = await list();
  const catId: Record<string, string> = {};
  for (const block of DEALS_LAYOUT) {
    const found = existing.find((c) => c.type === T.CATEGORY && bare(c.name) === bare(block.name));
    if (found) catId[block.name] = found.id;
    else {
      const staff = block.channels.every((c) => c.staff);
      const r = await call(token, "POST", `/guilds/${guild}/channels`, {
        name: block.name,
        type: T.CATEGORY,
        permission_overwrites: staff
          ? [
              { id: everyone, type: 0, deny: String(P.VIEW) },
              { id: me.id, type: 1, allow: String(P.VIEW | P.SEND | P.READ_HISTORY) },
              ...(roleId.mod ? [{ id: roleId.mod, type: 0, allow: String(P.VIEW | P.SEND | P.READ_HISTORY) }] : []),
            ]
          : [],
      });
      say(`category ${block.name}`, r);
      if (ok(r.status)) catId[block.name] = r.json.id;
    }
  }
  const botCanPost = { id: me.id, type: 1, allow: String(P.VIEW | P.SEND | P.EMBED | P.ATTACH | P.READ_HISTORY | P.MANAGE_MESSAGES | P.SEND_IN_THREADS | P.CREATE_PUBLIC_THREADS | P.MANAGE_THREADS) };
  const modsCanPost = roleId.mod ? [{ id: roleId.mod, type: 0, allow: String(P.SEND | P.MANAGE_MESSAGES | P.MANAGE_THREADS) }] : [];
  // text and voice rooms first: Community needs its rules and updates rooms before forums and announcement rooms exist
  const created = new Set<string>();
  const createRooms = async (pass: "plain" | "community") => {
  for (const block of DEALS_LAYOUT) {
    for (const [position, c] of block.channels.entries()) {
      if (!plan.channels.some((x) => x.key === c.key) || created.has(c.key)) continue;
      const needsCommunity = c.type === T.FORUM || c.type === T.ANNOUNCEMENT;
      if ((pass === "plain") === needsCommunity) continue;
      created.add(c.key);
      const overwrites = c.staff
        ? [{ id: everyone, type: 0, deny: String(P.VIEW) }, botCanPost, ...modsCanPost.map((m) => ({ ...m, allow: String(BigInt(m.allow) | P.VIEW) }))]
        : c.readOnly
          ? [{ id: everyone, type: 0, deny: String(P.SEND | P.CREATE_PUBLIC_THREADS | P.SEND_IN_THREADS), allow: String(P.ADD_REACTIONS) }, botCanPost, ...modsCanPost]
          : [botCanPost];
      const body: Record<string, unknown> = { name: c.name, type: c.type, parent_id: catId[block.name], position, permission_overwrites: overwrites };
      if (c.topic && c.type !== T.VOICE) body.topic = c.topic;
      if (c.forum) {
        body.available_tags = FORUM_TAGS.map((t) => ({ name: t.name, emoji_name: t.emoji, moderated: !!t.moderated }));
        body.default_reaction_emoji = { emoji_name: "👍" };
        body.default_sort_order = 0; // latest activity
        body.default_forum_layout = 1; // list view
        body.default_thread_rate_limit_per_user = 0;
      }
      if (c.type === T.TEXT && !c.readOnly && !c.staff) body.rate_limit_per_user = 5;
      const r = await call(token, "POST", `/guilds/${guild}/channels`, body);
      say(`#${c.name}`, r);
    }
  }
  existing = await list();
  };
  await createRooms("plain");
  const id = (key: string): string | undefined => {
    const spec = ALL_CHANNELS.find((c) => c.key === key)!;
    return existing.find((c) => c.type !== T.CATEGORY && bare(c.name) === bare(spec.name))?.id;
  };

  // 3. Community (rules + updates rooms, verification, media filter), then announcement rooms where they were text
  if (!(g.json.features as string[]).includes("COMMUNITY") && id("rules") && id("mod-log")) {
    const r = await call(token, "PATCH", `/guilds/${guild}`, {
      features: [...(g.json.features as string[]), "COMMUNITY"],
      verification_level: 1,
      explicit_content_filter: 2,
      default_message_notifications: 1,
      rules_channel_id: id("rules"),
      public_updates_channel_id: id("mod-log"),
      safety_alerts_channel_id: id("mod-log"),
      description: DEALS_DESCRIPTION,
    });
    say("Community on", r);
    if (!ok(r.status)) throw new Error("Community could not be turned on, so forums and announcement rooms can't be made");
  } else say("description", await call(token, "PATCH", `/guilds/${guild}`, { description: DEALS_DESCRIPTION, system_channel_id: id("general") }));

  await createRooms("community");

  // 4. AutoMod (the bot is exempt so its own tagged links post)
  const rules = ((await call(token, "GET", `/guilds/${guild}/auto-moderation/rules`)).json ?? []) as { name: string }[];
  for (const a of AUTOMOD) {
    if (rules.some((r) => r.name === a.name)) continue;
    const actions: unknown[] = a.trigger_type === 3 ? [{ type: 1 }] : [{ type: 1, metadata: a.message ? { custom_message: a.message } : {} }];
    if (id("mod-log")) actions.push({ type: 2, metadata: { channel_id: id("mod-log") } });
    say(`AutoMod ${a.name}`, await call(token, "POST", `/guilds/${guild}/auto-moderation/rules`, { name: a.name, event_type: 1, trigger_type: a.trigger_type, trigger_metadata: a.trigger_metadata, actions, enabled: true, exempt_roles: roleId.mod ? [roleId.mod] : [] }));
  }

  // 5. the guides, each under its header card, posted and pinned in their read-only rooms (only when the room is empty);
  // #hot-deals gets its card and one line. Christmas cards until 27 Dec.
  const xmas = new Date() < new Date("2026-12-28T00:00:00Z") ? "_xmas" : "";
  for (const key of ["welcome", "rules", "how-to-post", "hot-deals"]) {
    const cid = id(key);
    if (!cid) continue;
    const last = (await call(token, "GET", `/channels/${cid}/messages?limit=1`)).json as unknown[];
    if (Array.isArray(last) && last.length) {
      console.log(`#${key} already has a post`);
      continue;
    }
    const text = key === "hot-deals" ? "The most-voted deals from every region land here. Follow this room to get them in your own server." : fs.readFileSync(`social/deals-posts/${key}.md`, "utf8").trim();
    const card = `social/discord-assets/deals/cards/${key}${xmas}.jpg`;
    const form = new FormData();
    form.append("payload_json", JSON.stringify({ content: text, allowed_mentions: { parse: [] } }));
    if (fs.existsSync(card)) form.append("files[0]", new Blob([fs.readFileSync(card)], { type: "image/jpeg" }), `${key}.jpg`);
    const r = await fetch(`${API}/channels/${cid}/messages`, { method: "POST", headers: { authorization: `Bot ${token}` }, body: form });
    const m = { status: r.status, json: await r.json().catch(() => null) };
    say(`post #${key}`, m);
    if (ok(m.status) && key !== "hot-deals") say(`pin #${key}`, await call(token, "PUT", `/channels/${cid}/pins/${m.json.id}`));
  }

  // 6. onboarding (needs Community): where you shop and what you want, then the welcome screen
  const region = REGIONS.map((r) => ({ id: newId(), title: r.name, emoji_name: r.flag, role_ids: [roleId[`region-${r.key}`]].filter(Boolean), channel_ids: [id(`deals-${r.key}`)].filter(Boolean), description: `Deals in ${r.name}` }));
  const cats = CATEGORIES.map((c) => ({ id: newId(), title: c.name, emoji_name: c.emoji, role_ids: [roleId[`cat-${c.key}`]].filter(Boolean), channel_ids: [] as string[] }));
  say(
    "onboarding",
    await call(token, "PUT", `/guilds/${guild}/onboarding`, {
      prompts: [
        { id: newId(), type: 0, title: "Where do you shop?", single_select: false, required: true, in_onboarding: true, options: region },
        { id: newId(), type: 0, title: "What deals do you want?", single_select: false, required: false, in_onboarding: true, options: cats },
      ],
      default_channel_ids: ONBOARDING_DEFAULTS.map(id).filter(Boolean),
      enabled: true,
      mode: 0,
    }),
  );
  say(
    "welcome screen",
    await call(token, "PATCH", `/guilds/${guild}/welcome-screen`, {
      enabled: true,
      description: "Deals voted up by shoppers in 7 regions. Pick your region, vote, post.",
      welcome_channels: WELCOME_ROOMS.filter((w) => id(w.key)).map((w) => ({ channel_id: id(w.key), description: w.description, emoji_name: w.emoji })),
    }),
  );

  // 7. the ids, for the feed and the hot-deals job (copy into lib/discord/deals-guild.ts)
  console.log(`\nids: ${JSON.stringify(Object.fromEntries(ALL_CHANNELS.map((c) => [c.key, id(c.key) ?? null])))}`);
  console.log(`roles: ${JSON.stringify(roleId)}`);
  const inv = await call(token, "POST", `/channels/${id("welcome")}/invites`, { max_age: 0, max_uses: 0, unique: false });
  console.log(`invite: https://discord.gg/${inv.json?.code ?? "?"}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
