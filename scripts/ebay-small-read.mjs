// Read-only live check (21 Dec 2026): does DexCompare's eBay row get a listing in production? Fetches the US home page, its first
// product links, and /api/ebay/us?c=item:<slug> for each. No Vercel Analytics API calls.
const UA = { "user-agent": "Mozilla/5.0 (compatible; CompareEmpire-ops-check/1.0)" };
for (const [host, region] of [["https://dexcompare.io", "us"], ["https://www.mtgcompare.com", "us"]]) {
  try {
    const home = await fetch(`${host}/${region}`, { headers: UA }).then((r) => r.text());
    const slugs = [...new Set([...home.matchAll(/\/us\/p\/([a-z0-9-]+)/g)].map((m) => m[1]))].slice(0, 8);
    console.log(`== ${host} home ${home.length} bytes, ${slugs.length} product links`);
    for (const s of slugs) {
      const r = await fetch(`${host}/api/ebay/${region}?c=item:${s}`, { headers: UA });
      const j = await r.json().catch(() => null);
      console.log(`${s.slice(0, 50).padEnd(50)} ${r.status} feed=${j?.feed} items=${j?.items?.length ?? "?"} fetchedAt=${j?.fetchedAt} stale=${j?.stale ?? false} reason=${j?.reason ?? ""} cache=${r.headers.get("x-vercel-cache")} age=${r.headers.get("age")}`);
    }
  } catch (e) { console.log(`${host}: ${e.message}`); }
}
