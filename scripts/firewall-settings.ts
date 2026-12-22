/**
 * Prints each site's live Vercel firewall settings beside the ones we decided on (src/lib/ops/firewall.ts) and, with APPLY=1,
 * changes only what differs, then reads them again. Run by hand from .github/workflows/firewall-settings.yml, never on a push.
 *
 * Env: VERCEL_API_TOKEN · VERCEL_TEAM_ID · APPLY=1 to change the live settings.
 */
import { FIREWALL_WANTED, changeFirewall, firewallChanges, liveBotMode, readFirewall, type LiveFirewall, type VercelAccess } from "../src/lib/ops/firewall";

const describe = (live: LiveFirewall) => `Bot Protection "${liveBotMode(live)}", rules: ${(live.rules ?? []).map((r) => (r.active === false ? `${r.name} (off)` : r.name)).join(", ") || "none"}`;

async function main() {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) throw new Error("VERCEL_API_TOKEN is not set");
  const apply = process.env.APPLY === "1";
  const v: VercelAccess = { token, team: process.env.VERCEL_TEAM_ID || undefined, fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(20_000) }) };
  for (const w of FIREWALL_WANTED) {
    const { projectId, live } = await readFirewall(v, w.project);
    console.log(`${w.site}: ${describe(live)}`);
    const changes = firewallChanges(w, live);
    if (!changes.length) {
      console.log(`  as decided ("${w.botProtection}"); nothing to change`);
      continue;
    }
    for (const c of changes) {
      console.log(`  ${apply ? "changing" : "would change"}: ${c.action} ${c.action === "rules.remove" ? live.rules?.find((r) => r.id === c.id)?.name : JSON.stringify(c.value)}`);
      if (apply) await changeFirewall(v, projectId, c);
    }
    if (!apply) continue;
    const after = (await readFirewall(v, w.project)).live;
    console.log(`  now: ${describe(after)}`);
    if (firewallChanges(w, after).length) throw new Error(`${w.site} still differs from src/lib/ops/firewall.ts after the change`);
  }
}

main().catch((e) => {
  console.error(`::error::${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
