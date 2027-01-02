// Copies this game's local events (Specifxx/tcgcompare, `events` branch, one file a game, written daily by its "Local
// events" job) to data/events.json. The same file on every single-game site. Never fatal: a bad or missing file keeps the
// last one, and the page hides the local list by itself once it is a week old (lib/events/kit.ts STALE_DAYS).
//   npx tsx scripts/events-sync.ts <game> [out]
import fs from "node:fs";

const [game, out = "data/events.json"] = process.argv.slice(2);
type File = { game: string; updated: string; shops: Record<string, unknown>; events: { s: string; d: string }[] };

async function main() {
  const r = await fetch(`https://raw.githubusercontent.com/Specifxx/tcgcompare/events/${game}.json`, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const f = (await r.json()) as File;
  const ok = f.game === game && Number.isFinite(Date.parse(f.updated)) && Array.isArray(f.events) && f.events.length > 0 && f.events.every((e) => /^\d{4}-\d\d-\d\d$/.test(e.d) && e.s in f.shops);
  if (!ok) throw new Error("not a whole events file");
  const had = fs.existsSync(out) ? (JSON.parse(fs.readFileSync(out, "utf8")) as File) : null;
  if (had && Date.parse(had.updated) >= Date.parse(f.updated)) return console.log(`events: already have ${had.updated}`);
  fs.writeFileSync(out, JSON.stringify(f) + "\n");
  console.log(`events: ${f.events.length} ${game} dates at ${Object.keys(f.shops).length} shops, read ${f.updated}`);
}
main().catch((e) => console.log(`events: kept the last file (${(e as Error).message})`));
