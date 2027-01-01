import { createSign } from "node:crypto";
const UA = { "User-Agent": "compare-empire-live-check" }, S = "https://tcgprices.app", T = () => ({ signal: AbortSignal.timeout(25000) });
const get = async (u) => { const r = await fetch(u, { headers: UA, redirect: "manual", ...T() }); return [r, await r.text()]; };
let og = "", home = "";
for (const p of ["/", "/sealed", "/sealed/booster-box", "/sealed/booster-pack", "/sealed/case"]) {
  const [r, h] = await get(S + p);
  if (p === "/") { home = h; og = h.match(/property="og:image" content="([^"]+)"/)?.[1] ?? ""; }
  console.log(`${p} HTTP ${r.status} | ${h.match(/<title>([^<]*)/)?.[1]} | h1: ${h.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1]?.replace(/<[^>]+>/g, "")} | ${h.match(/name="description" content="([^"]*)/)?.[1]} | robots ${[...h.matchAll(/name="(?:robots|googlebot)" content="([^"]*)/g)].map((m) => m[1]).join(" / ") || "none"}`);
}
if (og) { const r = await fetch(og.replaceAll("&amp;", "&"), { headers: UA, ...T() }); console.log("picture", og, r.status, r.headers.get("content-type"), (await r.arrayBuffer()).byteLength); }
const [r, xml] = await get(S + "/sitemap.xml"); const urls = [...xml.matchAll(/<loc>([^<]+)</g)].map((m) => m[1]);
console.log("sitemap", r.status, urls.length, "packs/cases lists", urls.filter((u) => /\/(booster-pack|case)$/.test(u)).length);
const ok = r.status === 200 && urls.length > 270 && /Sealed Prices/.test(home.match(/<title>([^<]*)/)?.[1] ?? "");
if (!ok) { console.log("not as expected: not resubmitted"); process.exit(1); }
const sa = JSON.parse(process.env.GSC_SA_KEY), b = (x) => Buffer.from(x).toString("base64url"), now = Math.floor(Date.now() / 1000);
const head = `${b(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b(s.sign(sa.private_key))}` }) })).json()).access_token;
const P = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent("sc-domain:tcgprices.app")}/sitemaps/${encodeURIComponent(S + "/sitemap.xml")}`, H = { Authorization: `Bearer ${tok}` };
const put = await fetch(P, { method: "PUT", headers: H, ...T() }); console.log("resubmit", put.status);
console.log("google has", await (await fetch(P, { headers: H, ...T() })).text()); if (!put.ok) process.exit(1);
