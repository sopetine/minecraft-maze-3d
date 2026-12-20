// Tiny WebAudio sound effects (no external files).
let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slide = 0) {
  const c = ac();
  if (!c || muted) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  init() { ac(); },
  setMuted(m) { muted = m; },
  coin() {
    tone(880, 0.09, 'sine', 0.18);
    tone(1320, 0.12, 'sine', 0.14, 0.05);
  },
  unlock() {
    tone(523, 0.12, 'triangle', 0.2);
    tone(659, 0.12, 'triangle', 0.2, 0.09);
    tone(784, 0.12, 'triangle', 0.2, 0.18);
    tone(1046, 0.25, 'triangle', 0.22, 0.27);
  },
  complete() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'triangle', 0.2, i * 0.09));
  },
  step() { tone(160, 0.04, 'square', 0.03); },
  jump() { tone(240, 0.08, 'square', 0.05, 0, 120); },
};
