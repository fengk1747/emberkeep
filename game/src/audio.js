// Sound for Emberkeep: every effect is synthesized with WebAudio — no audio
// files, no network. A crackling fire hums underneath once the keeper first acts.

let ctx = null;
let fireGain = null;
let fireNoise = null;

/** Start the audio graph. Call from a user gesture; browsers block it before then. */
export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
    return;
  }
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  fireNoise = ctx.createBufferSource();
  fireNoise.buffer = buffer;
  fireNoise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  fireGain = ctx.createGain();
  fireGain.gain.value = 0.0;
  fireNoise.connect(filter).connect(fireGain).connect(ctx.destination);
  fireNoise.start();
}

/** How loud the fire crackles, 0..1, from how much fuel it holds. */
export function setFireLevel(level) {
  if (ctx && fireGain) fireGain.gain.setTargetAtTime(level * 0.05, ctx.currentTime, 0.4);
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol = 0.14, freq = 1800) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

/** A wood chip picked up. */
export function sfxPickup() {
  tone(620, 0.09, 'sine', 0.1, 880);
}

/** An axe bite into a tree, or a pick on stone. */
export function sfxChop() {
  noiseBurst(0.07, 0.16, 900);
  tone(180, 0.06, 'triangle', 0.1);
}

/** A swing that lands on a wolf. */
export function sfxHit() {
  noiseBurst(0.1, 0.2, 500);
  tone(140, 0.12, 'square', 0.07, 90);
}

/** The keeper is bitten. */
export function sfxHurt() {
  tone(220, 0.22, 'sawtooth', 0.12, 110);
}

/** Something was built. */
export function sfxCraft() {
  tone(520, 0.1, 'sine', 0.1);
  setTimeout(() => tone(780, 0.14, 'sine', 0.1), 90);
}

/** A distant wolf howl, two falling notes. */
export function sfxHowl() {
  tone(392, 0.9, 'sine', 0.05, 311);
  setTimeout(() => tone(311, 0.7, 'sine', 0.04, 262), 500);
}

/** Wood dropped on the fire. */
export function sfxFeed() {
  noiseBurst(0.16, 0.12, 700);
}

/** Eating: a soft pop. */
export function sfxEat() {
  tone(440, 0.08, 'sine', 0.09, 660);
}
