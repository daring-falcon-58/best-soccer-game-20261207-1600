// Floodlight Cup — all sound is synthesized with WebAudio.
// One job: kick thumps, whistles, crowd noise and a goal horn, made from
// oscillators and filtered noise. No audio files, no network, nothing to
// load. The AudioContext starts on the first user gesture, as browsers
// require; until then every call is a safe no-op.
let ctx = null;
let muted = false;
let crowdGain = null;
let crowdFilter = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // The crowd bed: looped brown-ish noise through a low-pass, kept quiet
  // and swelled on goals. It starts once the context exists.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  crowdFilter = ctx.createBiquadFilter();
  crowdFilter.type = 'lowpass';
  crowdFilter.frequency.value = 420;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.0;
  src.connect(crowdFilter);
  crowdFilter.connect(crowdGain);
  crowdGain.connect(ctx.destination);
  src.start();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo) {
  const c = ensure();
  if (!c || muted) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, freq) {
  const c = ensure();
  if (!c || muted) return;
  const t = c.currentTime;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(t);
}

/** Call from the first click / keypress so sound is allowed. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (crowdGain && !muted) crowdGain.gain.linearRampToValueAtTime(0.05, c.currentTime + 1.5);
}

export function toggleMute() {
  muted = !muted;
  if (ctx) ctx.resume();
  if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.05;
  return muted;
}

export function isMuted() {
  return muted;
}

/** Short boot thump when a foot meets the ball. */
export function kickSound(power) {
  noiseBurst(0.09, 0.25 + power * 0.35, 300);
  tone(120, 0.1, 'sine', 0.35, 55);
}

/** A pass is a softer kick. */
export function passSound() {
  noiseBurst(0.06, 0.18, 500);
  tone(180, 0.07, 'sine', 0.2, 90);
}

/** Two-tone pea whistle: one blast, or three for full time. */
export function whistleSound(blasts) {
  for (let i = 0; i < blasts; i += 1) {
    const delay = i * 0.45;
    setTimeout(() => tone(2350, 0.35, 'square', 0.12, 2100), delay * 1000);
  }
}

/** Goal horn + crowd swell. */
export function goalSound() {
  tone(220, 0.9, 'sawtooth', 0.16, 220);
  tone(277, 0.9, 'sawtooth', 0.14, 277);
  tone(330, 0.9, 'sawtooth', 0.14, 330);
  const c = ensure();
  if (c && crowdGain && !muted) {
    crowdGain.gain.cancelScheduledValues(c.currentTime);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, c.currentTime);
    crowdGain.gain.linearRampToValueAtTime(0.34, c.currentTime + 0.25);
    crowdGain.gain.linearRampToValueAtTime(0.05, c.currentTime + 3.2);
  }
}

/** A near miss or a big save gets a short crowd gasp. */
export function oohSound() {
  const c = ensure();
  if (c && crowdGain && !muted) {
    crowdGain.gain.cancelScheduledValues(c.currentTime);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, c.currentTime);
    crowdGain.gain.linearRampToValueAtTime(0.16, c.currentTime + 0.15);
    crowdGain.gain.linearRampToValueAtTime(0.05, c.currentTime + 1.4);
  }
}

/** Soft UI click for menus. */
export function clickSound() {
  tone(660, 0.05, 'sine', 0.12, 520);
}
