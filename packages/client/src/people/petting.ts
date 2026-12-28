/**
 * Petting the dog, start to finish: reach over, let him smell the hand, palm down on his head, one long stroke, then the
 * fingers dig in and scratch hard between the ears, behind the one, behind the other, a ruffle, two pats, and away.
 * Only the choreography: where the hand is on his head and what every finger does. hand.ts and dog.ts carry it out.
 */
import * as THREE from 'three';
import { SHAPES, mix, type Curl, type HandShape } from './arm.ts';

const v = () => new THREE.Vector3(), TAU = Math.PI * 2;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** What hand.ts needs. tips: 0 the palm lies on the mark, 1 the fingertips do. mean: the shape without the quick finger work, so that the wrist stays quiet under it. */
export interface PetHand { at: THREE.Vector3; fwd: THREE.Vector3; back: THREE.Vector3; k: number; shape: HandShape; mean: HandShape; tips: number }
/** What dog.ts feels: x -1..1 to which side his head is pushed, press 0..1, rub 0..1 how hard he is being scratched, sniff 0..1. */
export interface Felt { x: number; /** the same without the quick rubbing */ side: number; press: number; rub: number; sniff: number; nod: number }

// fingers hooked, tips together in a loose rake, thumb on the side of his head
const CLAW: HandShape = { index: [30, 46, 28, 6], middle: [32, 48, 30, 1], ring: [34, 50, 30, 3], pinky: [32, 48, 28, 10], thumb: [[0.58, -0.5, 0.64], [0.72, -0.56, 0.4], [0.76, -0.6, 0.2]] };
const PALM: HandShape = { ...SHAPES.flat, index: [14, 14, 8, 6], middle: [13, 15, 8, 0], ring: [15, 16, 9, 4], pinky: [18, 17, 10, 10] };
const OFFER: HandShape = { ...SHAPES.relaxed, index: [26, 34, 18, 2], middle: [32, 38, 20, 0], ring: [36, 42, 22, 1], pinky: [38, 44, 24, 5] };

/** Seconds at which each part begins. */
const T = { sniff: 0.55, land: 1.35, stroke: 1.65, dig: 2.75, ruffle: 6.05, pats: 6.75, away: 7.65, end: 8.2 } as const;
/** Where the scratching goes: seconds after `dig`, along the head (0 brow .. 1 neck), and to the side in metres (+ = his left, away from the player's arm). */
const PATH: ReadonlyArray<[number, number, number]> = [[0, 0.30, 0], [0.55, 0.34, 0.008], [1.0, 0.27, 0.052], [1.75, 0.29, 0.060], [2.2, 0.32, 0], [2.6, 0.27, -0.048], [3.3, 0.29, -0.056], [3.6, 0.30, 0]];
/** Half the width of his skull: the hand goes round it, not through it. */
const ROUND = 0.078;

export class Petting {
  readonly hand: PetHand = { at: v(), fwd: v(), back: v(), k: 0, shape: PALM, mean: PALM, tips: 0 };
  readonly felt: Felt = { x: 0, side: 0, press: 0, rub: 0, sniff: 0, nod: 0 };
  private t = -1; private more = 0; private clock = 0; private side = 0;
  get active() { return this.t >= 0; }
  /** Still time to ask for more. */
  start() { if (this.t < 0) { this.t = 0; this.more = 0; this.clock = 0; } else if (this.t < T.ruffle) this.more = Math.min(this.more + 2.4, 7); else if (this.t < T.away) { this.t = T.dig + 0.3; this.more = 0; } }
  stop() { if (this.t >= 0 && this.t < T.away) this.t = T.away; }

  /** mark(u, at, along, up): the middle line of his head, from brow to neck, as it is now. nose: where he smells. slow: calmer for people who want less motion. */
  update(dt: number, mark: (u: number, at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3) => void, nose: THREE.Vector3, slow = false): void {
    const h = this.hand, f = this.felt; if (this.t < 0) { h.k = 0; f.press = f.rub = f.sniff = f.nod = f.x = 0; return; }
    let step = dt; const last = T.dig + 3.25; if (this.t < last && this.t + dt >= last && this.more > 0) { this.more -= PATH[6]![0] - PATH[1]![0]; step = -(PATH[6]![0] - PATH[1]![0]) + dt; } // once more round both ears
    this.t += step; this.clock += dt; const t = this.t, c = this.clock; if (t >= T.end) { this.t = -1; h.k = 0; f.press = f.rub = f.sniff = f.nod = f.x = 0; return; }

    h.k = t < T.sniff ? ease(t / T.sniff) : t > T.away ? 1 - ease((t - T.away) / (T.end - T.away)) : 1;
    const land = ease((t - T.land) / (T.stroke - T.land)), dig = ease((t - T.dig + 0.12) / 0.28) * (1 - ease((t - T.ruffle) / 0.3)), ruffle = ease((t - T.ruffle) / 0.2) * (1 - ease((t - T.pats) / 0.2));
    // where on his head
    let u = 0.06, s = 0, lift = 0;
    if (t < T.dig) u = lerp(0.03, 0.34, ease((t - T.stroke) / 0.85)); 
    else if (t < T.ruffle) { const a = t - T.dig; let i = 0; while (i < PATH.length - 2 && a > PATH[i + 1]![0]) i++; const p = PATH[i]!, q = PATH[i + 1]!, k = ease((a - p[0]) / (q[0] - p[0])); u = lerp(p[1], q[1], k); s = lerp(p[2], q[2], k); const back = 1 - ease(a / 0.3); u = lerp(u, 0.34, back); lift = 0.015 * Math.sin(Math.PI * Math.min(1, a / 0.3)); }
    else { const k = ease((t - T.ruffle) / 0.35); u = lerp(PATH[6]![1], 0.14, k); s = lerp(PATH[6]![2], 0, k); }
    const hz = slow ? 1.6 : 1, w = (n: number, o = 0) => Math.sin((c * n / hz + o) * TAU);
    // the whole hand works from side to side, not quite evenly, and to and fro a little: fast in the scratch, wide in the ruffle
    const saw = w(3.4) * 0.85 + w(5.3, 0.3) * 0.15; s += dig * 0.013 * saw + ruffle * 0.034 * w(2.9); u += dig * 0.035 * w(2.6, 0.2) + ruffle * 0.03 * w(5.8, 0.25);
    // two pats at the end
    let pat = 0; for (const at of [T.pats + 0.12, T.pats + 0.44]) { const x = (t - at) / 0.32; if (x > 0 && x < 1) pat = Math.sin(Math.PI * x); } lift += 0.05 * pat * (t > T.pats ? 1 : 0);

    mark(Math.min(0.98, Math.max(0, u)), h.at, h.fwd, h.back); const side = v().crossVectors(h.back, h.fwd).normalize(), a = s / ROUND, up = h.back.clone();
    h.at.addScaledVector(side, ROUND * Math.sin(a)).addScaledVector(up, ROUND * (Math.cos(a) - 1)); h.back.multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
    // the hand comes from the player's right, so it lies a little across; the wrist follows the rubbing
    const yaw = 0.46 + dig * (0.34 + 0.18 * saw) + ruffle * 0.3 * w(2.9, 0.1); h.fwd.addScaledVector(h.back, -h.fwd.dot(h.back)).normalize().applyAxisAngle(h.back, yaw);
    const tilt = 0.10 + 0.42 * dig + 0.15 * ruffle - 0.25 * pat, right = v().crossVectors(h.fwd, h.back).normalize(); h.fwd.applyAxisAngle(right, -tilt); h.back.applyAxisAngle(right, -tilt);
    h.at.addScaledVector(up, lift + 0.018 * (1 - dig) + 0.006 * dig); h.tips = dig;

    // before that he smells the back of the fingers
    if (land < 1) { const from = nose.clone().add(v().set(-0.055, -0.005, 0.02)), fw = v().set(0.86, -0.12, -0.42).normalize(), bk = v().set(0.10, 0.98, 0.02).normalize(); from.y += 0.006 * w(1.1); const arch = 0.07 * Math.sin(Math.PI * land); h.at.lerpVectors(from, h.at, land); h.at.y += arch; h.fwd.lerpVectors(fw, h.fwd, land).normalize(); h.back.lerpVectors(bk, h.back, land).normalize(); }

    // every finger by itself: they rake in turn, little finger last
    const base = mix(mix(OFFER, PALM, land), CLAW, dig); let mean = ruffle > 0 ? mix(base, CLAW, 0.45 * ruffle) : base; mean = pat > 0 ? mix(mean, PALM, 0.6 * pat) : mean;
    const rake = (x: Curl, i: number): Curl => { const p = -i * 0.14, q = w(4.6, p), amp = dig + 0.5 * ruffle; return [x[0] + amp * 7 * q, x[1] + amp * 17 * q, x[2] + amp * 13 * w(4.6, p - 0.06), x[3] + amp * 3 * w(2.3, i * 0.2)]; };
    h.mean = mean; h.shape = { index: rake(mean.index, 0), middle: rake(mean.middle, 1), ring: rake(mean.ring, 2), pinky: rake(mean.pinky, 3), thumb: mean.thumb.map((d, i) => [d[0] + dig * 0.10 * i * w(3.4, 0.1), d[1], d[2] + dig * 0.12 * i * w(3.4, 0.35)]) as unknown as HandShape['thumb'] };

    // and what he feels
    this.side += ((s - dig * 0.013 * saw) / 0.05 * (1 - ruffle) - this.side) * (1 - Math.exp(-dt * 4));
    f.sniff = (t > 0.35 ? 1 : 0) * (1 - land) * h.k; f.press = land * h.k * (1 - 0.8 * pat); f.rub = Math.max(dig, 0.9 * ruffle); f.side = this.side; f.x = this.side + 0.35 * f.rub * saw + ruffle * 0.6 * w(2.9); f.nod = (t > T.pats ? 0.5 * (1 - pat) : 0) * h.k * (t < T.away ? 1 : 0);
  }
}
