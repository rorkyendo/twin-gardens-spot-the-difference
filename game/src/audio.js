'use strict';
(() => {
// Tiny synthesized sound effects with WebAudio: no audio files, works offline.
// The context is created lazily on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.12, slideTo = null) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const sound = {
  get muted() { return muted; },
  toggle() { muted = !muted; return muted; },
  unlock() { ensure(); },
  click() { tone(660, 0, 0.07, 'triangle', 0.06); },
  found(combo = 1) {
    const base = 523 * Math.pow(1.059, Math.min(combo - 1, 8));
    tone(base, 0, 0.16, 'sine', 0.14);
    tone(base * 1.5, 0.07, 0.2, 'sine', 0.12);
    tone(base * 2, 0.14, 0.26, 'triangle', 0.08);
  },
  wrong() { tone(180, 0, 0.22, 'sawtooth', 0.05, 120); },
  hint() { tone(880, 0, 0.14, 'sine', 0.08, 1320); },
  tick() { tone(1046, 0, 0.05, 'square', 0.03); },
  levelClear() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle', 0.11));
  },
  gameOver() {
    [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.34, 'triangle', 0.1));
  },
  fanfare() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.13, 0.36, 'triangle', 0.11));
  },
};

window.TwinAudio = { sound };
})();
