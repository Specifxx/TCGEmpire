// One-off (21 Dec 2026, web push): makes the VAPID key pair and sets it on Vercel, Production only, through the API token the repo
// already holds. riftcompare: VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (private is a "sensitive" variable, unreadable afterwards);
// dexcompare: NEXT_PUBLIC_VAPID_PUBLIC_KEY. Never prints a key. Skips when all three already exist (APPLY=0 only reports).
import { createECDH } from "node:crypto";
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
const APPLY = process.env.APPLY === "1";
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(1); }
const api = async (method, path, body) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}${team ? `teamId=${team}` : ""}`, {
    method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const projects = (await api("GET", "/v9/projects?limit=100")).body.projects ?? [];
const rift = projects.find((p) => p.name === "riftcompare");
const dex = projects.find((p) => p.name === "dexcompare");
if (!rift || !dex) { console.log("project not found:", { rift: !!rift, dex: !!dex }); process.exit(1); }
const has = async (p, key) => ((await api("GET", `/v9/projects/${p.id}/env`)).body.envs ?? []).some((e) => e.key === key && (e.target ?? []).includes("production"));
const present = [await has(rift, "VAPID_PUBLIC_KEY"), await has(rift, "VAPID_PRIVATE_KEY"), await has(dex, "NEXT_PUBLIC_VAPID_PUBLIC_KEY")];
console.log("already set (rift public, rift private, dex public):", present.join(", "));
if (present.every(Boolean)) { console.log("nothing to do"); process.exit(0); }
if (!APPLY) { console.log("dry run: would generate and set all three"); process.exit(0); }
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const pub = ecdh.getPublicKey().toString("base64url");
const priv = ecdh.getPrivateKey().toString("base64url");
const set = async (p, key, value, type) => {
  const r = await api("POST", `/v10/projects/${p.id}/env?upsert=true`, { key, value, type, target: ["production"] });
  console.log(`${p.name} ${key}: HTTP ${r.status}${r.status >= 300 ? " " + JSON.stringify(r.body.error ?? {}).slice(0, 200) : ""}`);
  return r.status < 300;
};
const ok = [
  await set(rift, "VAPID_PUBLIC_KEY", pub, "plain"),
  await set(rift, "VAPID_PRIVATE_KEY", priv, "sensitive"),
  await set(dex, "NEXT_PUBLIC_VAPID_PUBLIC_KEY", pub, "plain"),
];
process.exit(ok.every(Boolean) ? 0 : 1);
