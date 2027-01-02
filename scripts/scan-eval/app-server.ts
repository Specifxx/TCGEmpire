// The scanner apps' second look on localhost, for scanner-accuracy.yml: the same readAppCard the website runs (src/lib/scan/read.ts).
import http from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { readAppCard, scanCostUsd, type AppScanGame } from "../../src/lib/scan/read";

const client = new Anthropic({ maxRetries: 4, timeout: 25_000 });
let n = 0, cost = 0, failed = 0;
http
  .createServer(async (req, res) => {
    const parts: Buffer[] = [];
    for await (const c of req) parts.push(c as Buffer);
    try {
      const { image, game } = JSON.parse(Buffer.concat(parts).toString()) as { image: string; game: AppScanGame };
      const r = await readAppCard(client, image, game);
      n++;
      cost += scanCostUsd(r.usage);
      if (n % 50 === 0) console.log(`READER ${n} reads, US$${cost.toFixed(4)}, last ${r.ms} ms`);
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ reading: r.reading }));
    } catch (e) {
      if (failed++ < 3) console.log(`READER failed: ${e instanceof Error ? e.message.slice(0, 200) : e}`);
      res.writeHead(502).end();
    }
  })
  .listen(8787, "127.0.0.1", () => console.log("READER ready"));
