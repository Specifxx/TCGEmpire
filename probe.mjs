import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const T = () => ({ signal: AbortSignal.timeout(25000) });
const UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const API = "https://www.googleapis.com/webmasters/v3/sites";
for (const h of ["gundamcompare.com", "lorcanacompare.com"]) {
  const base = `${API}/${encodeURIComponent("sc-domain:" + h)}/sitemaps`, old = `https://www.${h}/sitemap.xml`;
  const r = await fetch(old, { redirect: "manual", ...T() });
  if (r.status !== 308) { console.log(`${old}: HTTP ${r.status}, left alone`); continue; }
  console.log(`drop ${old}: HTTP ${(await fetch(`${base}/${encodeURIComponent(old)}`, { method: "DELETE", headers: H, ...T() })).status}`);
  console.log("now listed: " + ((await (await fetch(base, { headers: H, ...T() })).json()).sitemap ?? []).map((m) => m.path).join(" "));
}
