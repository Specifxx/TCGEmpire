// Live test: one marked wrong-price report per site named in run.txt, through the public form's own route.
import { readFileSync } from "node:fs";
const SITES = { tcgprices: "https://tcgprices.app", fabcompare: "https://www.fabcompare.app", swucompare: "https://swucompare.com" };
for (const n of readFileSync("oneoff/run.txt", "utf8").trim().split(/\s+/).filter((x) => SITES[x])) {
  const r = await fetch(`${SITES[n]}/api/report`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SITES[n] }, body: JSON.stringify({ kind: "wrong-price", page: "/", product: "TEST ONLY", store: "TEST ONLY", note: "Our own check that this form saves. Nothing to fix." }) });
  console.log(`NAMES ${n}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
}
