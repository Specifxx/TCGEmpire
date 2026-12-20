// RELEASE VERIFY (read-only, 20 Dec 2026, owner's recovery brief): production deployments and their Git SHAs for a few projects,
// the firewall rules each project runs (names, actions, on/off; no secrets), and bounded plain-HTTP checks of live pages. Writes nothing.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, teamId) {
  const sep = path.includes("?") ? "&" : "?";
  const r = await fetch(`https://api.vercel.com${path}${sep}teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const teams = [team];
try { const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
const projects = [];
for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
const WANT = (process.env.PROJECTS || "riftcompare").split(",");
for (const name of WANT) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`\n## ${name}: project not found`); continue; }
  console.log(`\n######## ${name}`);
  try {
    const d = await get(`/v6/deployments?projectId=${p.id}&target=production&limit=6`, p.teamId);
    for (const x of d.deployments ?? []) console.log(`deploy ${new Date(x.created).toISOString()} ${String(x.state ?? x.readyState).padEnd(9)} sha=${(x.meta?.githubCommitSha ?? "").slice(0, 8)} "${String(x.meta?.githubCommitMessage ?? "").split("\n")[0].slice(0, 90)}" ${x.url}`);
  } catch (e) { console.log(`deployments failed ${e.message}`); }
  if (process.env.FIREWALL === "1") {
    try {
      const c = await get(`/v1/security/firewall/config/active?projectId=${p.id}`, p.teamId);
      console.log(`firewall enabled=${c.firewallEnabled} version=${c.version} updated=${c.updatedAt ?? ""}`);
      for (const r of c.rules ?? []) {
        const conds = (r.conditionGroup ?? []).map((g) => (g.conditions ?? []).map((k) => `${k.type}${k.key ? "[" + k.key + "]" : ""} ${k.op}${k.neg ? "!" : ""} ${JSON.stringify(k.value ?? "").slice(0, 160)}`).join(" AND ")).join(" || ");
        console.log(`rule active=${r.active} action=${r.action?.mitigate?.action}${r.action?.mitigate?.rateLimit ? " rl=" + JSON.stringify(r.action.mitigate.rateLimit) : ""} "${r.name}" :: ${conds}`);
        for (const g of r.conditionGroup ?? []) for (const k of g.conditions ?? []) if ((k.op === "re" || k.op === "sub") && typeof k.value === "string") {
          const v = k.value;
          if (/\|\||^\||\|$|\(\||\|\)/.test(v) || v === "") console.log(`  !! EMPTY ALTERNATIVE in regex of "${r.name}": matches everything`);
          try { const re = new RegExp(v, "i"); for (const ua of ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"]) if (k.type === "user_agent" && re.test(ua)) console.log(`  !! "${r.name}" regex matches a real browser UA: ${ua.slice(0, 60)}`); } catch {}
        }
      }
      const m = c.managedRules ?? {};
      for (const [k, v] of Object.entries(m)) console.log(`managed ${k} active=${v?.active} action=${v?.action ?? ""}`);
      for (const k of ["crs", "ips"]) if (c[k]) console.log(`${k} ${JSON.stringify(c[k]).slice(0, 300)}`);
    } catch (e) { console.log(`firewall failed ${e.message}`); }
  }
  await sleep(300);
}
// Plain HTTP (no browser): status, final URL, size and a few markers.
const UA = "Mozilla/5.0 (compatible; CompareEmpireReleaseCheck/1.0; ops)";
async function http(url, opts = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { redirect: opts.redirect ?? "follow", headers: { "user-agent": UA, accept: opts.accept ?? "text/html,application/json" }, signal: AbortSignal.timeout(20000) });
    const body = opts.head ? "" : await r.text();
    return { s: r.status, u: r.url, b: body, ms: Date.now() - t0, h: r.headers };
  } catch (e) { return { s: 0, u: url, b: "", ms: Date.now() - t0, e: String(e.message).slice(0, 80) }; }
}
for (const base of (process.env.SITES ?? "https://riftcompare.com").split(",").filter(Boolean)) {
  console.log(`\n######## HTTP ${base}`);
  const home = await http(base + "/");
  console.log(`home ${home.s} ${home.ms}ms ${home.b.length}B x-vercel-id=${home.h?.get("x-vercel-id") ?? ""} age=${home.h?.get("age") ?? ""} ${home.e ?? ""}`);
  const card = (home.b.match(/href="(\/card\/[a-z0-9-]+)"/) ?? [])[1];
  const sealed = (home.b.match(/href="(\/sealed\/[a-z0-9-]+)"/) ?? [])[1];
  for (const path of [card, sealed, "/sealed", "/search?q=box", "/card/zzzz-not-a-card-zzzz", "/robots.txt", "/sitemap.xml"].filter(Boolean)) {
    const r = await http(base + path);
    console.log(`${path.padEnd(48)} ${r.s} ${r.ms}ms ${r.b.length}B ${r.e ?? ""}`);
  }
  if (card) {
    const slug = card.split("/").pop();
    const api = await http(`${base}/api/card/${slug}`, { accept: "application/json" });
    let note = "";
    try { const j = JSON.parse(api.b); note = `retailerPrices=${Array.isArray(j.retailerPrices) ? j.retailerPrices.length : "missing"} inStock=${(j.retailerPrices ?? []).filter((x) => x.inStock).length}`; } catch { note = "not JSON"; }
    console.log(`/api/card/${slug} ${api.s} ${note}`);
    const miss = await http(`${base}/api/card/zzzz-not-a-card-zzzz`, { accept: "application/json" });
    console.log(`/api/card/<unknown> ${miss.s}`);
  }
  // Which markers are in the shipped JS (bounded: the chunks the home page names, at most 80).
  const markers = (process.env.MARKERS || "").split(",").filter(Boolean);
  if (markers.length) {
    const chunks = [...new Set([...home.b.matchAll(/(\/_next\/static\/[^"' ]+\.js)/g)].map((m) => m[1]))].slice(0, 80);
    const found = Object.fromEntries(markers.map((m) => [m, 0]));
    for (const c of chunks) { const r = await http(base + c, { accept: "*/*" }); for (const m of markers) if (r.b.includes(m)) found[m]++; }
    console.log(`js chunks read ${chunks.length}; markers ${JSON.stringify(found)}`);
  }
}
// Extra URLs (CHECK_URLS, comma-separated): status, final URL after redirects, size, robots noindex, canonical.
for (const u of (process.env.CHECK_URLS || "").split(",").filter(Boolean)) {
  const r = await http(u);
  const canon = (r.b.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/) ?? [])[1] ?? "";
  const noindex = /<meta[^>]+name="robots"[^>]+noindex/i.test(r.b);
  const hm = (process.env.HTML_MARKERS || "").split(",").filter(Boolean).map((m) => `${m}=${r.b.includes(m) ? "yes" : "no"}`).join(" ");
  console.log(`url ${u} -> ${r.s} ${r.u === u ? "" : "final=" + r.u} ${r.b.length}B ${noindex ? "NOINDEX " : ""}canonical=${canon} ${hm} ${r.e ?? ""}`);
}
// rerun 0610
