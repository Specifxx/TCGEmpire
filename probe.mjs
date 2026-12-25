import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const T = () => ({ signal: AbortSignal.timeout(25000) });
const UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const h = process.env.PART, site = "sc-domain:" + h;
const G = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site);
const rows = []; for (let st = 0; ; st += 25000) { const j = await (await fetch(`${G}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify({ rowLimit: 25000, startRow: st, dataState: "all", startDate: day(90), endDate: day(1), dimensions: ["page"] }) })).json(); rows.push(...(j.rows ?? [])); if ((j.rows ?? []).length < 25000) break; }
const m = {};
for (const r of rows) { const [, g, k, slug] = new URL(r.keys[0]).pathname.match(/^\/(us|uk|au|ca|nz|eu|sg)\/(p|guides|type|sets|pokemon)\/([^/]+)$/) ?? []; if (!g) continue; const e = (((m[k] ??= {})[slug] ??= {})[g] ??= [0, 0, 0]); e[0] += r.clicks; e[1] += r.impressions; e[2] += r.position * r.impressions; }
for (const v of Object.values(m)) for (const x of Object.values(v)) for (const e of Object.values(x)) e[2] = Math.round(e[2] / e[1]);
for (const k of Object.keys(m)) { const by = {}; for (const v of Object.values(m[k])) for (const [g, a] of Object.entries(v)) { const e = (by[g] ??= [0, 0, 0, 0]); e[0]++; e[1] += a[0]; e[2] += a[1]; if (a[0]) e[3]++; } console.log("KIND", k, JSON.stringify(by), "(pages, clicks, impr, pages with a click)"); }
for (const k of Object.keys(m)) for (const [slug, v] of Object.entries(m[k])) { const c = Object.values(v).reduce((a, x) => a + x[0], 0); const i = Object.values(v).reduce((a, x) => a + x[1], 0); if (k === "guides" || c > 0 || i >= 150) console.log("ROW", k, slug, Object.entries(v).map(([g, a]) => g + ":" + a.join("/")).join(" ")); }

// Which sitemap pages plain links reach from the front page, and in how many clicks (US copy).
const sm = []; for (const i of [0, 2]) sm.push(...[...(await (await fetch(`https://${h}/sitemap/${i}.xml`, T())).text()).matchAll(/<loc>([^<]+)</g)].map((x) => new URL(x[1]).pathname).filter((p) => p.startsWith("/us")));
const depth = new Map([["/", 0], ["/us", 0]]); let front = ["/", "/us"]; let fetched = 0; const inl = {};
for (let d = 1; d <= 4 && front.length; d++) { const next = []; const q = front.slice(0, 700); await Promise.all(Array.from({ length: 24 }, async () => { while (q.length) { const p = q.shift(); const b = await fetch(`https://${h}${p}`, { headers: { "user-agent": UA }, ...T() }).then((r) => r.text()).catch(() => ""); fetched++; for (const x of new Set([...b.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<a [^>]*href="(\/us[^"#?]*)"/g)].map((y) => y[1]))) { inl[x] = (inl[x] ?? 0) + 1; if (!depth.has(x)) { depth.set(x, d); if (!/\/(go|api)\b/.test(x)) next.push(x); } } } })); console.log("CRAWL depth", d, "pages read", fetched, "new links", next.length); front = next; if (fetched > 900) break; }
const kind = (p) => p.split("/")[2] ?? "home"; const dd = {}; for (const p of sm) { const e = (dd[kind(p)] ??= {}); const k = depth.get(p) ?? "none"; e[k] = (e[k] ?? 0) + 1; }
console.log("DEPTH of sitemap pages", JSON.stringify(dd)); console.log("UNREACHED", sm.filter((p) => !depth.has(p)).slice(0, 60).join(" "));
const all = {}; for (const p of depth.keys()) all[kind(p)] = (all[kind(p)] ?? 0) + 1; console.log("LINKED US PAGES", JSON.stringify(all));
for (const p of (process.env.INS ?? "").split(",").filter((x) => x.startsWith("/us/p"))) console.log("LINKS TO", p, inl[p] ?? 0, "depth", depth.get(p));
