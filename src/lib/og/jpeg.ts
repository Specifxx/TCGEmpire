// A link picture as a JPEG. next/og draws PNG only, and a PNG of real card art weighs 600 KB to 1 MB. WhatsApp asks for less than
// 600 KB, or the link may go out without its picture (https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews,
// read 23 December 2026). The same picture as a JPEG is about a quarter of that and looks the same.
// All JavaScript on purpose: there is no program file the build could forget to pack with a picture.
import { inflateSync } from "node:zlib";
import { encode } from "jpeg-js";

const QUALITY = 88;

/** The pixels of a PNG as next/og writes it: 8 bits a channel, with or without see-through, not interlaced. See-through lies on white. */
export function pngPixels(png: Buffer): { width: number; height: number; data: Buffer } {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const channels = png[25] === 6 ? 4 : 3;
  if (png.readUInt32BE(0) !== 0x89504e47 || png[24] !== 8 || (png[25] !== 6 && png[25] !== 2) || png[28] !== 0) throw new Error("not a PNG as next/og writes it");
  const parts: Buffer[] = [];
  for (let i = 8; i + 8 <= png.length; i += 12 + png.readUInt32BE(i)) {
    if (png.toString("latin1", i + 4, i + 8) === "IDAT") parts.push(png.subarray(i + 8, i + 8 + png.readUInt32BE(i)));
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const data = Buffer.alloc(width * height * 4, 255);
  let above: Uint8Array = new Uint8Array(stride);
  for (let y = 0, d = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const row = raw.subarray(start + 1, start + 1 + stride);
    // Each byte is stored as its difference from its neighbours (PNG specification, "Filter types").
    for (let x = 0; x < stride && filter; x++) {
      const left = x >= channels ? row[x - channels] : 0;
      const up = above[x];
      let guess = filter === 1 ? left : filter === 2 ? up : (left + up) >> 1;
      if (filter === 4) {
        const corner = x >= channels ? above[x - channels] : 0;
        const [dl, du, dc] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
        guess = dl <= du && dl <= dc ? left : du <= dc ? up : corner;
      }
      row[x] = (row[x] + guess) & 255;
    }
    for (let x = 0; x < stride; x += channels, d += 4) {
      const alpha = channels === 4 ? row[x + 3] : 255;
      for (let c = 0; c < 3; c++) data[d + c] = alpha === 255 ? row[x + c] : Math.round((row[x + c] * alpha + 255 * (255 - alpha)) / 255);
    }
    above = row;
  }
  return { width, height, data };
}

/** The drawn picture as a JPEG, under the same headers. It rejects when the picture cannot be drawn. */
export async function asJpeg(drawn: Response): Promise<Response> {
  const png = Buffer.from(await drawn.arrayBuffer());
  const headers = new Headers(drawn.headers);
  headers.set("content-type", "image/jpeg");
  return new Response(new Uint8Array(encode(pngPixels(png), QUALITY).data), { headers });
}
