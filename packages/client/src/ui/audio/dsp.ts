/**
 * Modal synthesis of the board sounds. Pure functions: same code runs in the browser and in the level checks.
 *
 * Every knock is a contact pulse (half sine, Hertz-like: harder hits are shorter, so brighter) driving a set of damped
 * modes. Real 32 mm maple discs ring above hearing range, so what the ear gets is the pulse itself plus the board; the
 * mode tables below are voiced by judgement to that picture, they are not measurements.
 */
export type Rand = () => number;
export type HitKind = 'disc' | 'peg' | 'hole' | 'rim' | 'ditch' | 'rail' | 'flick' | 'down';
/** What the interface sounds like: tap = a finger on a wooden button, count = a wooden bead pushed against the next one. */
export type TickKind = 'tap' | 'count';
type Mode = readonly [freq: number, decay: number, amp: number];

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/** Board under the disc: a big thin plate, heavily damped. */
const BOARD_MODES: Mode[] = [[172, 0.05, 0.5], [287, 0.042, 0.6], [418, 0.034, 0.65], [655, 0.026, 0.7], [980, 0.019, 0.6]];
const DISC_MODES: Mode[] = [[1340, 0.017, 0.9], [2070, 0.013, 1], [3180, 0.0095, 0.85], [4650, 0.0065, 0.7], [6900, 0.0045, 0.5], [9800, 0.003, 0.3]];
const PEG_MODES: Mode[] = [[164, 0.04, 0.4], [272, 0.036, 0.8], [455, 0.027, 1], [720, 0.017, 0.8], [1150, 0.009, 0.5]];
const TROUGH_MODES: Mode[] = [[158, 0.06, 0.6], [262, 0.05, 0.9], [410, 0.038, 1], [640, 0.026, 0.8], [1040, 0.015, 0.6], [1720, 0.009, 0.45]];
const RAIL_MODES: Mode[] = [[204, 0.06, 0.8], [392, 0.048, 1], [705, 0.032, 0.85], [1180, 0.022, 0.7], [1890, 0.014, 0.5], [3100, 0.008, 0.35]];
/** The cup of the 20: warmer and a little more tuned than anything else on the board (root, fifth, octave, tenth). Short: a full, low knock and no ringing after it. */
const CUP_MODES: Mode[] = [[196, 0.075, 1], [294, 0.07, 1], [441, 0.05, 0.75], [588, 0.04, 0.5], [741, 0.028, 0.35], [1176, 0.02, 0.5], [1960, 0.012, 0.45], [3300, 0.007, 0.35]];

/** Magnitude of a unit half-sine pulse of length tau at frequency f. */
function pulseGain(f: number, tau: number): number {
  const x = 2 * f * tau;
  return Math.abs(x - 1) < 1e-3 ? Math.PI / 4 : Math.abs(Math.cos((Math.PI * x) / 2) / (1 - x * x));
}

function addModes(out: Float32Array, sr: number, at: number, modes: Mode[], tau: number, gain: number, pitch: number, rand: Rand, damp = 1): void {
  const start = Math.round(at * sr);
  const rise = Math.max(2, tau * sr);
  for (const [f0, d, a] of modes) {
    const f = f0 * pitch * (1 + (rand() - 0.5) * 0.05);
    if (f > sr * 0.45) continue;
    const amp = gain * a * pulseGain(f, tau) * (0.72 + rand() * 0.56);
    const decay = Math.exp(-1 / (d * damp * sr));
    const c = 2 * Math.cos((TAU * f) / sr);
    const phase = rand() * 0.5;
    let y1 = Math.sin(phase), y2 = Math.sin(phase - (TAU * f) / sr), env = amp;
    const n = Math.min(out.length - start, Math.ceil(d * damp * sr * 7));
    for (let i = 0; i < n; i++) {
      out[start + i]! += y1 * env * (i < rise ? i / rise : 1);
      const y = c * y1 - y2; y2 = y1; y1 = y; env *= decay;
    }
  }
}

/** The contact itself: a very short burst whose bandwidth falls as the contact gets longer. */
function addContact(out: Float32Array, sr: number, at: number, tau: number, gain: number, rand: Rand): void {
  const start = Math.round(at * sr), n = Math.max(8, Math.round(tau * 7 * sr)), k = clamp(1 - Math.exp(-0.9 / (tau * sr)), 0.02, 0.9);
  let lp = 0, prev = 0;
  for (let i = 0; i < n && start + i < out.length; i++) {
    lp += k * ((rand() * 2 - 1) - lp);
    const s = lp - prev * 0.6; prev = lp;
    out[start + i]! += s * gain * Math.sin((Math.PI * (i + 0.5)) / n) ** 2;
  }
}

/** 0 at rest .. 1 at the hardest shot. */
export const loudness = (speed: number) => Math.pow(clamp(speed, 0.02, 5) / 4.5, 0.72);
/** Contact time for wood on wood; exaggerates Hertz's v^-1/5 so soft touches read as soft. */
const contact = (base: number, speed: number) => base * Math.pow(clamp(speed, 0.05, 5), -0.42);

/** How strong a hit of this speed comes out, on each kind's own scale: what a rendered one has to be turned up or down by to stand for a slightly different speed. */
export function strength(kind: HitKind, speed: number): number {
  const v = clamp(Number.isFinite(speed) ? speed : 0, 0.02, 5), g = loudness(v);
  return kind === 'ditch' ? 0.24 + 0.86 * g : kind === 'flick' ? 0.04 + 0.21 * g : kind === 'down' ? 0.35 + 1.2 * g : kind === 'hole' ? 0.62 + (0.38 * loudness(clamp(v, 0.25, 1.6))) / loudness(1.6) : g;
}

function finish(out: Float32Array, sr: number): Float32Array {
  // one-pole DC block, 3 ms fade at the end
  let x1 = 0, y1 = 0; const r = 1 - (TAU * 45) / sr;
  for (let i = 0; i < out.length; i++) { const x = out[i]!; y1 = x - x1 + r * y1; x1 = x; out[i] = y1; }
  const f = Math.round(sr * 0.003);
  for (let i = 0; i < f; i++) out[out.length - 1 - i]! *= i / f;
  return out;
}

/** One impact, mono. */
export function renderHit(kind: HitKind, speed: number, sr: number, rand: Rand = Math.random): Float32Array {
  const v = clamp(Number.isFinite(speed) ? speed : 0, 0.02, 5), g = loudness(v);
  const pitch = (1 + 0.075 * (g - 0.5)) * (1 + (rand() - 0.5) * 0.06);
  const buf = (sec: number) => new Float32Array(Math.ceil(sec * sr));
  switch (kind) {
    case 'disc': {
      const o = buf(0.3), tau = contact(0.00021, v);
      addContact(o, sr, 0, tau * 0.55, g * 1.05, rand);
      addModes(o, sr, 0, DISC_MODES, tau * 0.6, g * 0.27, pitch, rand);
      addModes(o, sr, 0.0002, BOARD_MODES, tau * 1.4, g * 0.095, pitch, rand);
      // the struck disc chatters on the board: one or two faint echoes on hard hits
      if (v > 0.9) for (let i = 0, t = 0.006; i < 2; i++) { t += 0.004 + rand() * 0.009; addModes(o, sr, t, DISC_MODES, tau * 1.5, g * 0.05 * rand(), pitch * 1.04, rand); }
      return finish(o, sr);
    }
    case 'peg': {
      const o = buf(0.4), tau = contact(0.00085, v);
      addModes(o, sr, 0, PEG_MODES, tau, g * 0.27, pitch, rand);
      addContact(o, sr, 0, tau * 0.8, g * 0.3, rand);
      // the post behind the rubber only speaks when hit hard
      addModes(o, sr, 0.0006, BOARD_MODES, tau * 0.45, g * g * 0.15, pitch * 1.1, rand);
      return finish(o, sr);
    }
    case 'flick': {
      // nail leaving the thumb and meeting the edge of the disc
      const o = buf(0.25), tau = contact(0.00042, v);
      // small speakers have nothing below 250 Hz, so the snap sits above it
      addContact(o, sr, 0, 0.0008, 0.06 + g * 0.2, rand);
      addModes(o, sr, 0.004, [[148, 0.022, 0.45], [310, 0.017, 0.8], [720, 0.012, 0.9], ...DISC_MODES.slice(0, 4)], tau, 0.04 + g * 0.21, pitch * 0.94, rand, 0.7);
      addContact(o, sr, 0.004, tau * 0.6, 0.05 + g * 0.5, rand);
      return finish(o, sr);
    }
    case 'rim': {
      const o = buf(0.3), tau = contact(0.0003, v);
      addModes(o, sr, 0, DISC_MODES, tau * 0.7, g * 0.2, pitch * 0.9, rand);
      addModes(o, sr, 0, CUP_MODES, tau * 2, g * 0.12, pitch, rand, 0.4);
      addContact(o, sr, 0, tau, g * 0.25, rand);
      addModes(o, sr, 0.011 + 0.012 / (1 + v), DISC_MODES, tau, g * 0.08, pitch, rand);
      return finish(o, sr);
    }
    case 'hole': {
      // edge tick, a 6 mm fall (about 36 ms), the low knock in the cup, then the disc rocking itself still, over within a third of a second
      const o = buf(0.55), h = strength(kind, v), p = 1 + (rand() - 0.5) * 0.03, t = 0.036;
      addModes(o, sr, 0, DISC_MODES, 0.00024, 0.05 * h, 0.92, rand); addContact(o, sr, 0, 0.0003, 0.1 * h, rand);
      addModes(o, sr, t, CUP_MODES, 0.00026, 0.25 * h, p, rand);
      addModes(o, sr, t, [[104, 0.06, 1], [147, 0.05, 0.7]], 0.001, 0.17 * h, p, rand);
      addContact(o, sr, t, 0.0002, 0.3 * h, rand);
      let at = t, gap = 0.07, a = 0.26 * h;
      for (let i = 0; i < 4; i++) {
        at += gap * (0.9 + rand() * 0.2);
        addModes(o, sr, at, CUP_MODES, 0.0002, 0.28 * a, p * (1.02 + i * 0.012), rand, 0.5);
        addContact(o, sr, at, 0.00024, 0.2 * a, rand);
        gap *= 0.66; a *= 0.55;
      }
      return finish(o, sr);
    }
    case 'down': {
      // set down by hand: one edge first, then flat; the finger still on it, so it is dull and over at once
      const o = buf(0.2), tau = contact(0.0011, v), k = strength(kind, v), t = 0.016 + rand() * 0.012;
      addContact(o, sr, 0, 0.0007, 0.05 * k, rand); addModes(o, sr, 0, DISC_MODES.slice(0, 3), 0.0005, 0.035 * k, pitch * 0.86, rand, 0.6);
      addModes(o, sr, t, BOARD_MODES, tau, 0.2 * k, pitch, rand, 0.8); addContact(o, sr, t, 0.0009, 0.08 * k, rand);
      return finish(o, sr);
    }
    case 'ditch': {
      const o = buf(0.55), tau = contact(0.00048, 0.7 + v * 0.3), k = strength(kind, v); // even a disc that barely tips over the edge falls 2 cm
      addModes(o, sr, 0, TROUGH_MODES, tau, 0.23 * k, pitch, rand); addContact(o, sr, 0, tau, 0.2 * k, rand);
      let at = 0, gap = 0.085 + rand() * 0.03, a = 0.45 * k;
      for (let i = 0; i < 4; i++) { at += gap; addModes(o, sr, at, TROUGH_MODES, tau * 0.8, 0.23 * a, pitch * (1.08 + rand() * 0.1), rand, 0.6); addContact(o, sr, at, tau * 0.7, 0.18 * a, rand); gap *= 0.62; a *= 0.55; }
      return finish(o, sr);
    }
    case 'rail': {
      const o = buf(0.4), tau = contact(0.00028, v);
      addModes(o, sr, 0, RAIL_MODES, tau, g * 0.24, pitch, rand); addContact(o, sr, 0, tau, g * 0.4, rand);
      return finish(o, sr);
    }
  }
}

/** The interface: struck by hand, so always much the same strength, never quite the same twice. */
export function renderTick(kind: TickKind, sr: number, rand: Rand = Math.random): Float32Array {
  const o = new Float32Array(Math.ceil(sr * 0.11)), pitch = 1 + (rand() - 0.5) * 0.05;
  if (kind === 'tap') { addModes(o, sr, 0, [[330, 0.016, 0.7], [610, 0.013, 1], [1130, 0.008, 0.6], [2250, 0.004, 0.3]], 0.0005, 0.06, pitch, rand); addContact(o, sr, 0, 0.0006, 0.02, rand); }
  else { addModes(o, sr, 0, [[860, 0.011, 0.8], [1720, 0.013, 1], [2790, 0.007, 0.6], [4300, 0.004, 0.3]], 0.00022, 0.075, pitch, rand); addContact(o, sr, 0, 0.00025, 0.045, rand); }
  return finish(o, sr);
}

/** Wooden bars: 'win' climbs, 'tie' stays level, 'loss' steps down once. */
export function renderPhrase(which: 'win' | 'tie' | 'loss' | 'match', sr: number, rand: Rand = Math.random): Float32Array {
  const phrases: Record<typeof which, Array<[t: number, midi: number, vel: number]>> = {
    win: [[0, 67, 0.6], [0.15, 71, 0.65], [0.3, 74, 0.75], [0.52, 79, 1], [0.52, 71, 0.5]],
    match: [[0, 62, 0.6], [0.15, 67, 0.65], [0.3, 71, 0.7], [0.45, 74, 0.8], [0.68, 71, 0.6], [0.83, 74, 0.75], [1.05, 79, 1], [1.05, 74, 0.6], [1.05, 67, 0.6]],
    tie: [[0, 67, 0.6], [0.2, 67, 0.55]],
    loss: [[0, 67, 0.5], [0.22, 62, 0.5]],
  };
  const notes = phrases[which], o = new Float32Array(Math.ceil(sr * (notes[notes.length - 1]![0] + 1.3)));
  for (const [t, m, vel] of notes) {
    const f = 440 * 2 ** ((m - 69) / 12), n0 = Math.max(0, Math.round((t + (rand() - 0.5) * 0.008) * sr));
    // tuned bar, 1 : 4 : 10, at exact pitch
    for (const [ratio, d, a] of [[1, 0.34, 0.2], [4, 0.09, 0.06], [9.9, 0.025, 0.03]] as const) {
      if (f * ratio > sr * 0.45) continue;
      for (let i = 0, n = Math.min(sr * d * 6, o.length - n0); i < n; i++)
        o[n0 + i]! += Math.sin((TAU * f * ratio * i) / sr) * Math.exp(-i / (sr * d)) * a * vel * Math.min(1, i / (sr * 0.0012));
    }
    addContact(o, sr, n0 / sr, 0.0009, 0.03 * vel, rand);
  }
  return finish(o, sr);
}

/** Seamless loop of uneven noise for the sliding disc: the grain passing under the wax. */
export function renderGrain(sr: number, seconds = 2.5, rand: Rand = Math.random): Float32Array {
  const n = Math.round(sr * seconds), x = Math.round(sr * 0.2), raw = new Float32Array(n + x), o = new Float32Array(n);
  let slow = 0;
  for (let i = 0; i < raw.length; i++) { slow += 0.004 * ((rand() * 2 - 1) - slow); raw[i] = (rand() * 2 - 1) * (0.42 + clamp(slow * 5, -0.2, 0.3)); }
  for (let i = 0; i < n; i++) o[i] = raw[i]!;
  for (let i = 0; i < x; i++) { const w = i / x; o[i] = raw[i]! * Math.sqrt(w) + raw[n + i]! * Math.sqrt(1 - w); }
  return o;
}

/** Early reflections and a short tail so the knocks sit in a room. Unit energy per side. */
export function renderRoom(sr: number, seconds: number, rand: Rand = Math.random): [Float32Array, Float32Array] {
  const side = () => {
    const o = new Float32Array(Math.ceil(sr * seconds)); let lp = 0;
    for (let i = 0; i < o.length; i++) { const t = i / sr; lp += (0.5 * Math.exp(-t * 5) + 0.06) * ((rand() * 2 - 1) - lp); o[i] = lp * Math.exp((-6.9 * t) / seconds) * Math.min(1, t / 0.004); }
    for (let k = 0; k < 7; k++) { const i = Math.round(sr * (0.004 + rand() * 0.03)); if (i < o.length) o[i]! += (rand() - 0.5) * 0.9; }
    let e = 0; for (const s of o) e += s * s; const m = 1 / Math.sqrt(e || 1);
    return o.map((s) => s * m);
  };
  return [side(), side()];
}
