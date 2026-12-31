// Draws our own booster wrapper on a 2D canvas: a two-colour foil, crimp bands, a tear line and the set's name. It is
// the WebGL pack's colour map, and (as a data URL) the fallback pack when WebGL or animations are off.
export interface ArtSpec {
  game: string;
  set: string;
  cards: number;
  a: string;
  b: string;
  /** The back of the wrapper: whose opener this is. */
  back: string;
  site: string;
}

/** Where the tear line sits, as a share of the height from the top (the WebGL pack splits its geometry here). */
export const TEAR_V = 0.115;
/** The crimped seal at each end, as a share of the height. */
export const CRIMP_V = 0.06;

function fit(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 900): number {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    if (ctx.measureText(text).width <= max) break;
    s -= 4;
  } while (s > 20);
  return s;
}

function lines(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > max && cur) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}

export function drawPackArt(cv: HTMLCanvasElement, s: ArtSpec, side: "front" | "back" = "front"): HTMLCanvasElement {
  const W = (cv.width = 768);
  const H = (cv.height = 1280);
  const ctx = cv.getContext("2d")!;
  // Ground: a diagonal two-colour sweep.
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, s.a);
  g.addColorStop(0.55, s.a);
  g.addColorStop(1, s.b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Burst behind the title.
  ctx.save();
  ctx.translate(W / 2, H * 0.47);
  for (let i = 0; i < 36; i++) {
    ctx.rotate((Math.PI * 2) / 36);
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-40, -H);
    ctx.lineTo(40, -H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Fine diagonal print lines.
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 2;
  for (let x = -H; x < W; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + H, H);
    ctx.stroke();
  }

  // Crimp bands.
  const cH = H * CRIMP_V;
  for (const y0 of [0, H - cH]) {
    const cg = ctx.createLinearGradient(0, y0, 0, y0 + cH);
    cg.addColorStop(0, "rgba(255,255,255,0.35)");
    cg.addColorStop(0.5, "rgba(255,255,255,0.12)");
    cg.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = cg;
    ctx.fillRect(0, y0, W, cH);
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 2;
    for (let x = 4; x < W; x += 9) {
      ctx.beginPath();
      ctx.moveTo(x, y0 + 3);
      ctx.lineTo(x, y0 + cH - 3);
      ctx.stroke();
    }
  }

  if (side === "front") {
    // Tear here.
    const ty = H * TEAR_V;
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(28, ty);
    ctx.lineTo(W - 28, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.moveTo(0, ty - 16);
    ctx.lineTo(22, ty);
    ctx.lineTo(0, ty + 16);
    ctx.fill();
    ctx.font = `800 22px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("TEAR HERE", 34, ty - 14);

    // Game, set, kind.
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    fit(ctx, s.game.toUpperCase(), W - 140, 44, 800);
    ctx.fillText(s.game.toUpperCase(), W / 2, H * 0.27);
    const size = fit(ctx, s.set.toUpperCase(), (W - 110) * 1.6, 118);
    const ls = lines(ctx, s.set.toUpperCase(), W - 110).slice(0, 3);
    const lh = size * 1.02;
    let y = H * 0.47 - ((ls.length - 1) * lh) / 2;
    for (const l of ls) {
      const sz = fit(ctx, l, W - 110, size);
      ctx.font = `900 ${sz}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.strokeText(l, W / 2, y);
      ctx.fillStyle = "#fff";
      ctx.fillText(l, W / 2, y);
      y += lh;
    }
    ctx.font = `800 34px system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillText("BOOSTER PACK", W / 2, y + 24);

    // Card count badge.
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    const bw = 220, bh = 64, bx = W / 2 - bw / 2, by = H * 0.82;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 32);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `800 30px system-ui, sans-serif`;
    ctx.fillText(`${s.cards} CARDS`, W / 2, by + 43);
  } else {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `900 64px system-ui, sans-serif`;
    ctx.font = `900 ${fit(ctx, s.back, W - 110, 64)}px system-ui, sans-serif`;
    ctx.fillText(s.back, W / 2, H * 0.45);
    ctx.font = `600 28px system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText("Every card priced at today's market", W / 2, H * 0.52);
    ctx.fillText(s.site, W / 2, H * 0.56);
  }
  return cv;
}

/** A crease and crinkle height map turned into a tangent-space normal map. */
export function drawCrinkles(cv: HTMLCanvasElement, seed = 3): HTMLCanvasElement {
  const N = 256;
  cv.width = cv.height = N;
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const h = new Float32Array(N * N);
  // Long soft creases.
  for (let k = 0; k < 18; k++) {
    const x0 = rnd() * N, y0 = rnd() * N, ang = rnd() * Math.PI, len = 60 + rnd() * 180, amp = (rnd() - 0.5) * 1.2, wid = 4 + rnd() * 9;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const px = x - x0, py = y - y0;
        const along = px * dx + py * dy;
        if (along < -len / 2 || along > len / 2) continue;
        const across = -px * dy + py * dx;
        const fall = Math.exp(-(across * across) / (wid * wid)) * (1 - Math.abs(along) / (len / 2));
        h[y * N + x] += amp * fall;
      }
  }
  // Fine grain.
  for (let i = 0; i < h.length; i++) h[i] += (rnd() - 0.5) * 0.08;
  const ctx = cv.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2;
      const ny = (at(x, y - 1) - at(x, y + 1)) * 2;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return cv;
}
