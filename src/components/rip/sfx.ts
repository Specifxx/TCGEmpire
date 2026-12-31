// Small synthesised sounds (no audio files): foil crackle while tearing, a card flick, a chime for a hit. Made only
// after a tap (browsers allow sound only then), silent when the visitor turns sound off.
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let on = true;

export function setSound(v: boolean) { on = v; }

function ac(): AudioContext | null {
  if (!on || typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      const len = ctx.sampleRate;
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.25);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Start the audio on the tap that opens a pack. Starting it on the first crackle froze the tear for a moment. */
export function prime() { ac(); }

function burst(c: AudioContext, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = "bandpass") {
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.5;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t, Math.random() * 0.5, dur + 0.05);
}

/** A crackle for `amount` (0..1) of tear progress. */
export function tear(amount: number) {
  const c = ac();
  if (!c) return;
  const n = Math.min(4, 1 + Math.floor(amount * 40));
  for (let i = 0; i < n; i++) burst(c, 0.05 + Math.random() * 0.07, 2500 + Math.random() * 4500, 0.9, 0.22);
}

export function rip() {
  const c = ac();
  if (!c) return;
  burst(c, 0.35, 1800, 0.6, 0.45);
  burst(c, 0.22, 5200, 0.8, 0.3, "highpass");
}

export function flick() {
  const c = ac();
  if (!c) return;
  burst(c, 0.09, 3200, 1.4, 0.28);
}

export function chime(level: 1 | 2) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const notes = level === 2 ? [784, 988, 1175, 1568, 1976] : [880, 1319, 1760];
  notes.forEach((hz, i) => {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = hz;
    const g = c.createGain();
    const s = t + i * 0.07;
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(0.12, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.9);
    o.connect(g).connect(c.destination);
    o.start(s);
    o.stop(s + 1);
  });
}
