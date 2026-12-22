import fs from "node:fs";
const urls = fs.readFileSync("scripts/tmp-probe.txt", "utf8").trim().split("\n").filter(Boolean);
for (const line of urls) {
  const [u, ua, pat] = line.split("\t");
  const t = Date.now();
  try {
    const r = await fetch(u, { redirect: "manual", headers: { "user-agent": ua || "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, signal: AbortSignal.timeout(40000) });
    const b = await r.text();
    const h = (k) => r.headers.get(k);
    console.log(`PROBE ${r.status} ${Date.now() - t}ms ${b.length}b cache=${h("x-vercel-cache")} age=${h("age")} err=${h("x-vercel-error")} id=${h("x-vercel-id")} loc=${h("location") ?? ""} ${u}`);
    if (r.status >= 400) console.log("  BODY", b.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200), (b.match(/data-dgst="[^"]*"|"digest":"[^"]*"/) || [""])[0]);
    if (pat) for (const p of pat.split("||")) { const m = [...b.matchAll(new RegExp(p, "g"))]; console.log(`  /${p}/ x${m.length}`, JSON.stringify((m[0]?.[0] ?? "").slice(0, 300))); }
  } catch (e) { console.log("PROBE FAIL", u, String(e)); }
}
