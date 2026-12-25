const get = async (u) => { const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; CompareEmpireCheck/1.0)" }, signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; };
for (const site of ["https://dexcompare.io", "https://mtgcompare.app"]) {
  const [, xml] = await get(`${site}/sitemap.xml`);
  const locs = [...xml.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
  const guides = locs.filter((l) => /\/guides\/[^/]+$/.test(l) && !/best-.*-to-buy/.test(l));
  console.log(site, "entries", locs.length, "guides", guides.length);
  for (const g of guides.slice(0, 2)) for (const c of ["us", "uk", "au"]) {
    const u = g.replace(/\/(us|uk|au|ca|nz|eu|sg)\//, `/${c}/`);
    const [st, h] = await get(u);
    console.log(" ", st, u, "->", h.match(/<link rel="canonical" href="([^"]+)"/)?.[1]);
  }
}
