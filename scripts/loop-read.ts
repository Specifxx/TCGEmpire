// Branch only, read-only: the stored visit signals and test lines (database rows, never Vercel), written encrypted.
import { createCipheriv, publicEncrypt, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadSignals, signalLines, signalProblems } from "../src/lib/analytics/signals";
import { experimentLines, loadExperiments } from "../src/lib/earnings/experiments";

async function main() {
  const s = await loadSignals();
  const xp = await loadExperiments();
  const body = JSON.stringify({ s, lines: signalLines(s), problems: signalProblems(s, Date.now()), xp: experimentLines(xp, new Date().toISOString().slice(0, 10)), xpRaw: xp });
  const key = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(gzipSync(body)), c.final()]);
  writeFileSync("loop-read.enc.json", JSON.stringify({ k: publicEncrypt(readFileSync("scripts/loop-read.pub.txt"), key).toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), d: data.toString("base64") }));
  console.log(`stored copy: ${s ? "read" : "none"}`);
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? String(e.stack).replace(/postgres\S+/g,"") : "failed"); process.exit(1); });
