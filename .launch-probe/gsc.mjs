import { createSign } from "node:crypto";
const sa = JSON.parse(process.env.GSC_SA_KEY);
const b64 = (b) => Buffer.from(b).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))}`;
const s = createSign("RSA-SHA256"); s.update(head);
const tok = (await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${b64(s.sign(sa.private_key))}` }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const API = "https://www.googleapis.com/webmasters/v3/sites";
const sites = ((await (await fetch(API, { headers: H })).json()).siteEntry ?? []).map((x) => x.siteUrl);
const WANT = [
  ["riftcompare.com", "legacy|lgc|leak|spoiler|set 6|gallery"],
  ["mtgcompare.app", "nauctis|spoiler|leak|visual"],
  ["opcompare", "eb06|eb-06|eb 06|east blue|op19|spoiler|leak"],
  ["lorcanacompare.com", "inkdark|leak|spoiler|set 15|enchanted"],
  ["dexcompare.io", "flowing|fists|card list|leak|aura seeker"],
  ["tcgprices.app", "gd07|blazing|immortal|phoenix|leak|spoiler|card list"],
  ["gundamcompare.com", "gd07|blazing|leak|spoiler|card list"],
  ["swucompare.com", "skywalker|leak|spoiler"], ["fabcompare.app", "outbreak|leak|spoiler"],
];
for (const [host, re] of WANT) for (const prop of sites.filter((x) => x.includes(host))) {
  for (const dims of [["query"], ["query", "page"]]) {
    const r = await (await fetch(`${API}/${encodeURIComponent(prop)}/searchAnalytics/query`, { method: "POST", headers: H, body: JSON.stringify({ startDate: day(30), endDate: day(1), dimensions: dims, rowLimit: 60, dataState: "all", dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "includingRegex", expression: re }] }] }) })).json();
    console.log(`\n## ${prop} ${dims.join("+")} ${r.error?.message ?? ""}`);
    for (const x of r.rows ?? []) console.log(`${x.impressions}\t${x.clicks}\t${x.position.toFixed(1)}\t${x.keys.join(" | ")}`);
  }
}
