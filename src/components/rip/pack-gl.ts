// The WebGL booster pack: a puffed foil pillow with crimped ends, a jagged tear line, a top strip that peels back under
// the finger and flies off, and foil sparks along the tear. Loaded only in the browser (dynamic import), only when
// animations are on. Our own wrapper design (pack-art.ts), never the publisher's.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CRIMP_V, TEAR_V, drawCrinkles, drawPackArt, type ArtSpec } from "./pack-art";

const W = 2.0;
const H = 3.3;
const PUFF = 0.17;
const NU = 56;

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const tri = (x: number) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2 - 0.5;

/** The tear line, in v (0 bottom, 1 top), jagged like torn foil. */
const vTear = (u: number) =>
  1 - TEAR_V + 0.009 * Math.sin(u * 97) + 0.006 * Math.sin(u * 251 + 1.3) + 0.004 * Math.sin(u * 613 + 0.4);

function surface(u: number, v: number, side: 1 | -1, out: THREE.Vector3) {
  const x = (u - 0.5) * W;
  let y = (v - 0.5) * H;
  const across = Math.pow(Math.max(0, 1 - (2 * u - 1) ** 2), 0.55);
  const env = smooth(CRIMP_V, CRIMP_V + 0.13, v) * smooth(CRIMP_V, CRIMP_V + 0.13, 1 - v);
  let z = PUFF * across * env;
  z += 0.012 * Math.sin(u * 13 + v * 7) * Math.sin(v * 19 - u * 5) * env * across;
  if (v < CRIMP_V || v > 1 - CRIMP_V) z += 0.0035 * Math.sin(u * 260);
  if (v >= 0.9999) y += 0.03 * tri(u * 34);
  if (v <= 0.0001) y -= 0.03 * tri(u * 34);
  out.set(x, y, side * (z + 0.002));
  return out;
}

/** A panel between two v edges that may vary with u (the tear line). */
function panel(lo: (u: number) => number, hi: (u: number) => number, rows: number, side: 1 | -1) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const uu: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      const v = lo(u) + ((hi(u) - lo(u)) * j) / rows;
      surface(u, v, side, p);
      pos.push(p.x, p.y, p.z);
      uv.push(side === 1 ? u : 1 - u, v);
      uu.push(u);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
      if (side === 1) idx.push(a, b, d, a, d, c);
      else idx.push(a, d, b, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.rest = Float32Array.from(pos);
  g.userData.u = Float32Array.from(uu);
  return g;
}

export interface PackGL {
  /** Tear progress 0..1 along the line, from the left (1) or the right (-1). */
  setTear(p: number, dir: 1 | -1): void;
  /** Tear the rest of the way by itself. */
  autoTear(ms?: number): Promise<void>;
  /** Slide the opened pack down, out of the way of the cards. */
  pullDown(ms?: number): Promise<void>;
  /** Pointer position over the stage, -1..1, for the tilt and the glint. */
  pointer(nx: number, ny: number): void;
  /** The pack's width in CSS pixels and its tear line's y within the canvas. */
  metrics(): { width: number; tearY: number; top: number; bottom: number };
  /** Seal the pack again for the next one: the canvas and the renderer are kept for the whole visit. */
  reset(): void;
  /** A small shake when the finger first catches the edge. */
  nudge(): void;
  setActive(on: boolean): void;
  dispose(): void;
  torn: boolean;
  progress: number;
}

export function createPackGL(canvas: HTMLCanvasElement, spec: ArtSpec, onSpark?: (p: number) => void): PackGL | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  scene.environment = envTex;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.5, 2, 4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const front = new THREE.CanvasTexture(drawPackArt(document.createElement("canvas"), spec, "front"));
  const back = new THREE.CanvasTexture(drawPackArt(document.createElement("canvas"), spec, "back"));
  const crinkle = new THREE.CanvasTexture(drawCrinkles(document.createElement("canvas"), spec.set.length * 7 + 3));
  for (const t of [front, back]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  crinkle.wrapS = crinkle.wrapT = THREE.RepeatWrapping;
  crinkle.repeat.set(1.4, 2.2);

  const mat = (map: THREE.Texture) =>
    new THREE.MeshPhysicalMaterial({
      map,
      metalness: 0.78,
      roughness: 0.3,
      normalMap: crinkle,
      normalScale: new THREE.Vector2(0.4, 0.4),
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
      iridescence: 0.4,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.15,
      side: THREE.FrontSide,
      transparent: true,
    });
  const mFront = mat(front);
  const mBack = mat(back);

  const pack = new THREE.Group();
  const body = new THREE.Group();
  const cap = new THREE.Group();
  const bodyF = new THREE.Mesh(panel(() => 0, vTear, 64, 1), mFront);
  const bodyB = new THREE.Mesh(panel(() => 0, vTear, 64, -1), mBack);
  const capMF = mFront.clone();
  const capMB = mBack.clone();
  const capF = new THREE.Mesh(panel(vTear, () => 1, 8, 1), capMF);
  const capB = new THREE.Mesh(panel(vTear, () => 1, 8, -1), capMB);
  body.add(bodyF, bodyB);
  cap.add(capF, capB);
  pack.add(body, cap);
  scene.add(pack);

  // Foil sparks.
  const NS = 260;
  const sPos = new Float32Array(NS * 3);
  const sCol = new Float32Array(NS * 3);
  const sVel = new Float32Array(NS * 3);
  const sLife = new Float32Array(NS);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 3));
  const sparks = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  pack.add(sparks);
  const cA = new THREE.Color(spec.a), cB = new THREE.Color(spec.b), cW = new THREE.Color("#ffffff");
  let sNext = 0;
  function spark(x: number, y: number, n: number) {
    for (let k = 0; k < n; k++) {
      const i = sNext++ % NS;
      sPos.set([x + (Math.random() - 0.5) * 0.05, y + (Math.random() - 0.5) * 0.04, PUFF * 0.6], i * 3);
      sVel.set([(Math.random() - 0.5) * 1.6, Math.random() * 1.8 + 0.3, Math.random() * 1.4], i * 3);
      const c = [cA, cB, cW][k % 3];
      sCol.set([c.r, c.g, c.b], i * 3);
      sLife[i] = 0.5 + Math.random() * 0.5;
    }
  }

  let progress = 0;
  let dir: 1 | -1 = 1;
  let torn = false;
  let detach = 0; // seconds since the strip came off
  const capVel = new THREE.Vector3();
  const capSpin = new THREE.Vector3();
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  let nudgeT = 0;
  let drop = 0, dropFrom = 0, dropTo = 0, dropT0 = 0, dropMs = 0;
  let dropDone: (() => void) | null = null;

  function peel() {
    for (const mesh of [capF, capB]) {
      const g = mesh.geometry;
      const rest = g.userData.rest as Float32Array;
      const us = g.userData.u as Float32Array;
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < us.length; i++) {
        const u = us[i];
        const along = dir > 0 ? u : 1 - u;
        const a = Math.min(1, Math.max(0, (progress * 1.18 - along) / 0.18));
        const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
        if (a <= 0) {
          pos.setXYZ(i, x, y, z);
          continue;
        }
        const yt = (vTear(u) - 0.5) * H;
        const th = a * a * 2.1;
        const dy = y - yt;
        pos.setXYZ(
          i,
          x + a * 0.04 * dir,
          yt + dy * Math.cos(th) - z * Math.sin(th) + a * 0.05,
          dy * Math.sin(th) + z * Math.cos(th) + a * 0.06,
        );
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
    }
  }

  let active = true;
  let stale = false;
  function fit() {
    // A hidden stage is not resized (the spread makes the theatre tall); it is fitted again when it is shown.
    if (!active) { stale = true; return; }
    stale = false;
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, Math.max((H * 1.12) / 2 / t, (W * 1.45) / 2 / (t * camera.aspect)));
    camera.updateProjectionMatrix();
  }
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(canvas);

  let raf = 0;
  let last = performance.now();
  const clock0 = last;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!active) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - clock0) / 1000;

    tilt.x += (tilt.tx - tilt.x) * 0.08;
    tilt.y += (tilt.ty - tilt.y) * 0.08;
    let shake = 0;
    if (nudgeT > 0) {
      nudgeT = Math.max(0, nudgeT - dt);
      shake = Math.sin(nudgeT * 60) * nudgeT * 0.25;
    }
    pack.rotation.set(-tilt.y * 0.28 + 0.04 * Math.sin(t * 0.8), tilt.x * 0.42 + 0.06 * Math.sin(t * 0.55), shake * 0.4);
    if (dropMs) {
      const k = Math.min(1, (now - dropT0) / dropMs);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      drop = dropFrom + (dropTo - dropFrom) * e;
      if (k >= 1) {
        dropMs = 0;
        dropDone?.();
        dropDone = null;
      }
    }
    pack.position.y = 0.035 * Math.sin(t * 1.3) * (torn ? 0.3 : 1) + drop;
    key.position.set(1.5 + tilt.x * 3, 2 - tilt.y * 3, 4);

    if (torn) {
      detach += dt;
      capVel.y -= 7 * dt;
      cap.position.addScaledVector(capVel, dt);
      cap.rotation.x += capSpin.x * dt;
      cap.rotation.y += capSpin.y * dt;
      cap.rotation.z += capSpin.z * dt;
      const op = Math.max(0, 1 - detach / 0.9);
      capMF.opacity = capMB.opacity = op;
      cap.visible = op > 0;
    }
    for (let i = 0; i < NS; i++) {
      if (sLife[i] <= 0) {
        sPos[i * 3 + 2] = -99;
        continue;
      }
      sLife[i] -= dt;
      sVel[i * 3 + 1] -= 4 * dt;
      for (let k = 0; k < 3; k++) sPos[i * 3 + k] += sVel[i * 3 + k] * dt;
    }
    sGeo.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  function finish() {
    if (torn) return;
    torn = true;
    capVel.set(dir * 2.2, 2.6, 1.6);
    capSpin.set(-3.2, dir * 2.4, dir * 1.6);
    spark(dir > 0 ? W / 2 : -W / 2, (vTear(dir > 0 ? 1 : 0) - 0.5) * H, 50);
  }

  const api: PackGL = {
    get torn() { return torn; },
    get progress() { return progress; },
    setTear(p, d) {
      if (torn) return;
      dir = d;
      const np = Math.min(1, Math.max(progress, p));
      if (np > progress) {
        const u = dir > 0 ? np : 1 - np;
        spark((u - 0.5) * W, (vTear(u) - 0.5) * H, Math.ceil((np - progress) * 160));
        onSpark?.(np - progress);
      }
      progress = np;
      peel();
      if (progress >= 1) finish();
    },
    autoTear(ms = 650) {
      return new Promise((res) => {
        const p0 = progress, t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / ms);
          api.setTear(p0 + (1 - p0) * (1 - Math.pow(1 - k, 2)), dir);
          if (k < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
    },
    pullDown(ms = 900) {
      return new Promise((res) => {
        dropFrom = drop;
        dropTo = -H * 1.15;
        dropT0 = performance.now();
        dropMs = ms;
        dropDone = res;
      });
    },
    pointer(nx, ny) {
      tilt.tx = Math.max(-1, Math.min(1, nx));
      tilt.ty = Math.max(-1, Math.min(1, ny));
    },
    metrics() {
      const h = canvas.clientHeight;
      const proj = (x: number, y: number) => {
        const v = new THREE.Vector3(x, y, 0).project(camera);
        return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * h };
      };
      const l = proj(-W / 2, 0), r = proj(W / 2, 0);
      return {
        width: r.x - l.x,
        tearY: proj(0, (1 - TEAR_V - 0.5) * H + drop).y,
        top: proj(0, H / 2 + drop).y,
        bottom: proj(0, -H / 2 + drop).y,
      };
    },
    reset() {
      progress = 0;
      dir = 1;
      torn = false;
      detach = 0;
      drop = 0;
      dropMs = 0;
      dropDone = null;
      cap.position.set(0, 0, 0);
      cap.rotation.set(0, 0, 0);
      cap.visible = true;
      capMF.opacity = capMB.opacity = 1;
      sLife.fill(0);
      peel();
    },
    nudge() { nudgeT = 0.35; },
    setActive(on) {
      active = on;
      last = performance.now();
      if (on && stale) fit();
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const m of [bodyF, bodyB, capF, capB]) m.geometry.dispose();
      for (const m of [mFront, mBack, capMF, capMB]) m.dispose();
      for (const t of [front, back, crinkle, envTex]) t.dispose();
      sGeo.dispose();
      (sparks.material as THREE.Material).dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
  return api;
}
