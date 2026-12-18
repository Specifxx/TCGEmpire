// Keeps the hub's 🎁・giveaways room current (lib/discord/giveaway-room.ts plans it): edits the one board message, posts each new
// round, the last-day call and each winner once. Reads the PUBLIC winners list from riftcompare.com (no database here). Never pings.
// Deletes only by hand: REPOST=1 removes the bot's own round posts that still carry a raw tracked link (8 Dec, owner's yes), so this
// run posts them again with named links. DRY=1 prints instead of posting. Run daily by .github/workflows/discord-giveaways.yml.
import { GIVEAWAYS_ROOM, planRoom, type RoomMessage, type SharerBoard, type WinnerCard } from "../src/lib/discord/giveaway-room";
import { GIVEAWAYS } from "../src/lib/giveaway";

const API = "https://discord.com/api/v10";
const WINNERS = "https://riftcompare.com/api/giveaway/winners";
const SHARERS = "https://riftcompare.com/api/giveaway/sharers";

async function call(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json: any }> {
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(`${API}${p}`, {
      method,
      headers: { authorization: `Bot ${token}`, "content-type": "application/json", "x-audit-log-reason": "Giveaways room" },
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

async function winners(): Promise<WinnerCard[]> {
  try {
    const r = await fetch(WINNERS, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "CompareEmpireBot/1.0 (+https://riftcompare.com)" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return ((await r.json()) as { winners?: WinnerCard[] }).winners ?? [];
  } catch (e) {
    console.log(`giveaways room: winners list unreadable (${String(e)}), no winner posts this run`);
    return [];
  }
}

async function sharers(): Promise<SharerBoard | null> {
  try {
    const r = await fetch(SHARERS, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "CompareEmpireBot/1.0 (+https://riftcompare.com)" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as SharerBoard;
  } catch (e) {
    console.log(`giveaways room: top sharers unreadable (${String(e)}), board shows none`);
    return null;
  }
}

async function main() {
  const token = process.env.DISCORD_BOT_TOKEN?.trim();
  const dry = process.env.DRY === "1";
  if (!token) return console.log("giveaways room: no bot token, nothing to do");
  const room = (process.env.ROOM ?? "").trim() || GIVEAWAYS_ROOM;
  const me = await call(token, "GET", "/users/@me");
  const botId = String(me.json?.id ?? "");
  const msgs = await call(token, "GET", `/channels/${room}/messages?limit=100`);
  if (msgs.status !== 200) throw new Error(`can't read the room: HTTP ${msgs.status} ${JSON.stringify(msgs.json).slice(0, 200)}`);
  let recent: RoomMessage[] = (msgs.json as any[]).map((m) => ({ id: m.id, content: String(m.content ?? ""), authorId: String(m.author?.id ?? "") }));
  if (process.env.REPOST === "1" && !dry) {
    const stale = recent.filter((m) => m.authorId === botId && m.content.includes("-# gw:open:") && /(^|[^(])<https?:\/\/[^>]*utm_/.test(m.content));
    for (const m of stale) {
      const d = await call(token, "DELETE", `/channels/${room}/messages/${m.id}`);
      console.log(`${d.status < 300 ? "deleted" : `HTTP ${d.status}`} old post ${m.id}`);
    }
    const gone = new Set(stale.map((m) => m.id));
    recent = recent.filter((m) => !gone.has(m.id));
  }
  const plan = planRoom(recent, botId, await winners(), new Date(), GIVEAWAYS, await sharers());
  console.log(`giveaways room: ${plan.posts.length} to post, board ${plan.board.edit ? "edit" : "new"}`);
  if (dry) {
    console.log(`[board]\n${plan.board.content}\n`);
    for (const p of plan.posts) console.log(`[post]\n${p.content}\n`);
    return;
  }
  let failed = 0;
  // New rounds and winners first, so the board stays the newest message when it is first made.
  for (const p of plan.posts.slice(0, 8)) {
    const r = await call(token, "POST", `/channels/${room}/messages`, { content: p.content, embeds: p.embed ? [p.embed] : [], allowed_mentions: { parse: [] } });
    console.log(`${r.status < 300 ? "ok" : `HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`} ${p.mark}`);
    if (r.status >= 300) failed++;
  }
  const body = { content: plan.board.content, allowed_mentions: { parse: [] }, flags: 4 /* no link previews */ };
  const b = plan.board.edit ? await call(token, "PATCH", `/channels/${room}/messages/${plan.board.edit}`, body) : await call(token, "POST", `/channels/${room}/messages`, body);
  console.log(`${b.status < 300 ? "ok" : `HTTP ${b.status} ${JSON.stringify(b.json).slice(0, 200)}`} board`);
  if (b.status >= 300) failed++;
  else if (!plan.board.edit && b.json?.id) {
    const pin = await call(token, "PUT", `/channels/${room}/pins/${b.json.id}`);
    console.log(pin.status < 300 ? "pinned the board" : `couldn't pin the board (HTTP ${pin.status}); it still works unpinned`);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("discord-giveaways.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
