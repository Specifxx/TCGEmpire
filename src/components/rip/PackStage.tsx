"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { drawPackArt, TEAR_V, type ArtSpec } from "./pack-art";
import type { PackGL } from "./pack-gl";
import * as sfx from "./sfx";

export interface PackStageApi {
  tear(): Promise<void>;
  pullDown(): Promise<void>;
}

/** The sealed pack, on top of the card stack. Drag across it (or press Tear) to rip the top off. WebGL when it can;
 *  a flat drawn pack when WebGL is missing.
 *
 *  It is mounted once and kept for the visit: `pack` counts the packs (a new number seals it again), `show` says when
 *  it is on stage and `live` when its render loop should run. Measured on the live site (12-13 Dec 2026): the moment
 *  the WebGL loop stops drawing, the tab gets no frame for about a quarter of a second, whether the canvas is removed,
 *  hidden or left alone. So the loop runs on through the card reveal (the pack has dropped out of view by then) and is
 *  stopped only once the opened pack has been laid out and nothing is moving. */
export const PackStage = forwardRef<PackStageApi, { spec: ArtSpec; pack: number; show: boolean; live: boolean; onTorn: () => void }>(function PackStage(
  { spec, pack, show, live, onTorn },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const gl = useRef<PackGL | null>(null);
  const [mode, setMode] = useState<"loading" | "gl" | "flat">("loading");
  const [flat, setFlat] = useState({ p: 0, dir: 1 as 1 | -1, torn: false, down: false, art: "" });
  const fired = useRef(false);
  const drag = useRef<{ x: number; dir: 0 | 1 | -1; p: number; id: number } | null>(null);
  const [hint, setHint] = useState(true);

  const torn = () => {
    if (fired.current) return;
    fired.current = true;
    sfx.rip();
    onTorn();
  };

  useEffect(() => {
    let alive = true;
    const cv = canvas.current!;
    import("./pack-gl")
      .then(({ createPackGL }) => {
        if (!alive) return;
        const api = createPackGL(cv, spec, (amt) => sfx.tear(amt));
        if (!api) throw new Error("no webgl");
        gl.current = api;
        setMode("gl");
      })
      .catch(() => {
        if (!alive) return;
        setFlat((f) => ({ ...f, art: drawPackArt(document.createElement("canvas"), spec).toDataURL("image/jpeg", 0.85) }));
        setMode("flat");
      });
    return () => {
      alive = false;
      gl.current?.dispose();
      gl.current = null;
    };
    // The pack is drawn once per mount; a new pack remounts the stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new pack: seal it again.
  const first = useRef(pack);
  useEffect(() => {
    if (first.current === pack) return;
    first.current = pack;
    fired.current = false;
    drag.current = null;
    gl.current?.reset();
    setFlat((f) => ({ ...f, p: 0, dir: 1, torn: false, down: false }));
    setHint(true);
  }, [pack]);

  // The render loop: on while a pack is in play, off a little after (see above), and off while off screen.
  const seen = useRef(true);
  const want = useRef(live);
  useEffect(() => {
    want.current = live;
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      seen.current = e.isIntersecting;
      gl.current?.setActive(want.current && seen.current);
    });
    io.observe(el);
    if (live) {
      gl.current?.setActive(seen.current);
      return () => io.disconnect();
    }
    const t = setTimeout(() => gl.current?.setActive(false), 1600);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [mode, live]);

  const width = () => (mode === "gl" ? gl.current!.metrics().width : (wrap.current?.querySelector(".rp-flatpack") as HTMLElement | null)?.offsetWidth ?? 200);

  const setP = (p: number, dir: 1 | -1) => {
    if (mode === "gl") {
      gl.current?.setTear(p, dir);
      if (gl.current?.torn) torn();
    } else {
      setFlat((f) => {
        if (f.torn) return f;
        const np = Math.max(f.p, Math.min(1, p));
        if (np > f.p) sfx.tear(np - f.p);
        if (np >= 1) setTimeout(torn, 0);
        return { ...f, p: np, dir, torn: np >= 1 };
      });
    }
  };

  useImperativeHandle(ref, () => ({
    async tear() {
      setHint(false);
      if (mode === "gl" && gl.current) {
        await gl.current.autoTear(620);
        torn();
      } else {
        for (let k = 1; k <= 10; k++) {
          await new Promise((r) => setTimeout(r, 40));
          setP(k / 10, 1);
        }
      }
    },
    async pullDown() {
      if (mode === "gl" && gl.current) await gl.current.pullDown(850);
      else {
        setFlat((f) => ({ ...f, down: true }));
        await new Promise((r) => setTimeout(r, 650));
      }
    },
  }));

  const down = (e: React.PointerEvent) => {
    if (fired.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, dir: 0, p: mode === "gl" ? gl.current?.progress ?? 0 : flat.p, id: e.pointerId };
    setHint(false);
    gl.current?.nudge();
  };
  const move = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    gl.current?.pointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    const d = drag.current;
    if (!d || d.id !== e.pointerId || fired.current) return;
    const dx = e.clientX - d.x;
    d.x = e.clientX;
    if (!d.dir) {
      if (Math.abs(dx) < 1) return;
      d.dir = dx > 0 ? 1 : -1;
    }
    const gain = (dx * d.dir) / (width() * 0.82);
    if (gain <= 0) return;
    d.p = Math.min(1, d.p + gain);
    setP(d.p, d.dir);
  };
  const up = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };
  const leave = () => gl.current?.pointer(0, 0);

  const capStyle: React.CSSProperties = {
    transform: flat.torn
      ? `translate(${flat.dir * 60}%, -120%) rotate(${flat.dir * 24}deg)`
      : `rotate(${flat.dir * -flat.p * 9}deg) translateY(${-flat.p * 14}px)`,
    transformOrigin: flat.dir > 0 ? "100% 100%" : "0 100%",
    opacity: flat.torn ? 0 : 1,
  };

  return (
    <div
      ref={wrap}
      className={`rp-packstage ${mode} ${show ? "" : "hid"}`}
      aria-hidden={!show}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={leave}
      role="img"
      aria-label={`${spec.set} booster pack. Drag across it to tear it open.`}
    >
      <canvas ref={canvas} className={mode === "flat" ? "off" : ""} />
      {mode === "flat" && flat.art && (
        <div className={`rp-flatpack ${flat.down ? "down" : ""}`}>
          <div className="rp-fp-body" style={{ backgroundImage: `url(${flat.art})`, clipPath: `inset(${TEAR_V * 100}% 0 0 0)` }} />
          <div className="rp-fp-cap" style={{ backgroundImage: `url(${flat.art})`, clipPath: `inset(0 0 ${(1 - TEAR_V) * 100}% 0)`, ...capStyle }} />
        </div>
      )}
      {hint && mode !== "loading" && (
        <div className="rp-tearhint" aria-hidden>
          <span className="rp-finger" />
          <span className="rp-txt">Swipe across the top to tear it open</span>
        </div>
      )}
    </div>
  );
});
