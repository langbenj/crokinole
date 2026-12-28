/** Cafe comedy: a waiter and too many boxes, a rulebook that settles nothing, a dog who can play. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { easeBack, easeIn, easeOut, mix, smooth, track, type Gag } from './gags.ts';
import { gag } from './baked.ts';
import { contact, loadBeast, part, type Turn } from './beast.ts';
import { blend, type ActorPose } from './people.ts';
import { talk, wander } from './life.ts';
import { breathe, drift, gate, hip, lin, own, person, shake, sit, stand, walk, type V3 } from './crowd.ts';

const RULE = [1.72, -2.52] as const, CHESS = [1.75, 2.0] as const; // tools/blender/rooms-b/cafe.py

export async function cafeGags(ctx: RoomCtx, probe: (k: string) => AmbientCube): Promise<{ stare(k: number): void; jolt(): void; gags: Gag[]; update(dt: number, t: number): void }> {
  const lift = (c: AmbientCube) => c.map((v) => v.map((x) => x * 1.7)) as unknown as AmbientCube, light = probe; probe = (k) => lift(light(k));
  const { kit, root } = ctx, dir = 'models/rooms/cafe/', P = Math.PI, H = (h: number) => FLOOR + h, TOP = H(0.74);
  const [props, waiter, theo, nadia, man, dog] = await Promise.all([
    kit.glb(`${dir}props${kit.high ? '' : '-low'}.glb`),
    person(ctx, 'cafe', 'waiter', lift(probe('walk')), -3, -3, 0), person(ctx, 'cafe', 'theo', probe('rule'), RULE[0] - 0.78, RULE[1], P / 2), person(ctx, 'cafe', 'nadia', probe('rule'), RULE[0] + 0.78, RULE[1], -P / 2),
    person(ctx, 'cafe', 'chessman', probe('chess'), CHESS[0] + 0.68, CHESS[1], -P / 2),
    loadBeast(kit, `${dir}dog`, ['pawL', 'pawR'], probe('chess')),
  ]);
  const get = (n: string, p: string) => part(kit, props.scene, n, probe(p));
  waiter.root.add(contact(kit, 0.6, 0.5, 0.5));
  let skip = 0; const busy = new Set<'waiter' | 'rules' | 'chess'>();

  // ------------------------------------------------ the waiter
  const N = 14, TINY = 6, stack = Array.from({ length: N }, (_, i) => { const g = get(`box${i === N - 1 ? TINY : (i * 5 + 1) % 6}`, 'walk'); root.add(g); return g; });
  const HT = [0.07, 0.06, 0.075, 0.055, 0.065, 0.06, 0.04], hOf = (i: number) => HT[i === N - 1 ? TINY : (i * 5 + 1) % 6]!, twist = (i: number) => 0.16 * Math.sin(i * 12.9);
  /** Trips along one line close behind the opponent: few boxes, more boxes, far too many. */
  const L: [number, number] = [-2.5, -1.35], R: [number, number] = [3.4, -1.9];
  const legs = [{ a: 0.2, b: 4.8, from: L, to: R, n: 3 }, { a: 6.4, b: 11.4, from: R, to: L, n: 7 }, { a: 12.8, b: 24.4, from: L, to: R, n: 13 }] as const;
  const FALL = 25.6;
  // third trip: starts well, stops, waits for the tower, two quick steps to stay under it, stops where we can see him
  const third = (t: number) => track(t, [[12.8, 0], [15.0, 0.235, lin], [16.4, 0.235], [17.5, 0.55, easeOut], [18.5, 0.535], [18.95, 0.592, easeOut], [24.4, 0.592]]);
  const waiterGag = gag({ id: 'waiter-stack', duration: 34, side: -1, cues: ['win', 'miss'], show: [waiter.root, ...stack], play(t) {
    const i = t < 5.6 ? 0 : t < 12.1 ? 1 : 2, g = legs[i]!;
    const line = (u: number): [number, number] => { const v = i === 1 ? 1 - u : u; return [mix(g.from[0], g.to[0], u), mix(g.from[1], g.to[1], u) - 0.10 * Math.exp(-(((v - 0.592) / 0.12) ** 2))]; };
    const along = (q: number) => (i === 2 ? third(q) : track(q, [[g.a, 0], [g.b, 1, lin]]));
    const u = along(t), [x, z] = line(u);
    const speed = lin(Math.abs(along(t + 0.05) - along(t - 0.05)) * 32);
    const dirYaw = Math.atan2(g.to[0] - g.from[0], g.to[1] - g.from[1]), yaw = dirYaw;
    waiter.root.position.set(x, FLOOR, z); waiter.root.rotation.y = yaw;
    // sway of the tower: a slow lean that he chases
    const s = i === 2 ? track(t, [[13, 0], [15.0, 0.05], [15.8, -0.10], [16.5, 0.14], [17.5, -0.09], [18.4, 0.16], [19.3, -0.06], [20.4, 0.02], [21.8, 0]]) + 0.012 * Math.sin(t * 6) : 0.010 * (i + 1) * Math.sin(t * 5.2) * speed;
    const gone = t > FALL, n = g.n, hands: V3 = [0, 1.02, 0.36];
    const peek = i === 2 ? track(t, [[14.0, 0], [14.6, 0.6], [16.2, 0.6], [16.9, -0.6], [18.8, 0.6], [20.4, 0.6], [21.2, 0]]) : 0;
    const carry: ActorPose = { leftHand: [0.13 + s * 0.3, hands[1], hands[2]], rightHand: [-0.13 + s * 0.3, hands[1], hands[2]], leftPoint: [-0.2, 0.1, 1], rightPoint: [0.2, 0.1, 1], leftPalm: [0, 1, 0], rightPalm: [0, 1, 0], leftGrip: 0.12, rightGrip: 0.12, leftElbow: [0.5, -1, -0.3], rightElbow: [-0.5, -1, -0.3], lean: -0.05 - 0.05 * i, bend: 0.02, sway: s * 0.7 + peek * 0.35, look: [peek * 0.5, 0.08, peek * 0.25] };
    const w = walk((u * Math.hypot(g.to[0] - g.from[0], g.to[1] - g.from[1])) / (i === 2 ? 1.0 : 1.3), speed, hip(waiter), carry);
    w.hips = [w.hips![0] + s * 0.25, w.hips![1] - (i === 2 ? 0.03 + 0.03 * Math.abs(s) * 5 : 0), 0];
    // the last tiny box
    const freeze = i === 2 && t > 19.4 ? 1 : 0; if (freeze) w.look = [0, track(t, [[21.6, 0.05], [22.4, -0.45], [23.4, -0.45], [24.0, 0.05]]), 0];
    const relief = gate(t, 24.1, 25.3, 0.35); if (relief) { w.shrug = 0; w.bend = 0.02 - 0.05 * relief; w.look = [0.5 * relief, 0.1, 0.1 * relief]; }
    const after = track(t, [[FALL + 0.12, 0], [FALL + 0.3, 1, easeOut]]);
    const p = blend(w, stand(t, 3, { leftHand: [0.17, 1.02, 0.36], rightHand: [-0.17, 1.02, 0.36], leftPalm: [0, 1, 0], rightPalm: [0, 1, 0], leftGrip: 0.1, rightGrip: 0.1, look: [track(t, [[27.4, 0], [28.2, 0.75], [30, 0.75], [30.6, 0]]), track(t, [[FALL + 0.4, 0.05], [FALL + 1.0, 0.65], [27.4, 0.65], [28.2, 0.0]]), 0], shrug: 0.4 * shake(t - FALL - 0.1, 9, 2.5) + 0.05 }, hip(waiter)), after);
    if (t > 31) p.look = [0, 0.7, 0];
    waiter.pose(p);
    const c = Math.cos(yaw), sn = Math.sin(yaw); let y = H(hands[1] + 0.028);
    stack.forEach((b, k) => {
      const tiny = k === N - 1, on = tiny ? i === 2 && t > 19.9 : k < n; b.visible = on; if (!on) return;
      const hh = hOf(k), rel = y - H(hands[1]), off = s * rel * rel * 1.5 + s * 0.3 + 0.006 * Math.sin(k * 7.7), lz = hands[2] + 0.05 + 0.006 * Math.cos(k * 5.1);
      let px = x + off * c + lz * sn, pz = z - off * sn + lz * c, py = y; y += hh; let rx = 0, ry = yaw + twist(k), rz = -s * rel * 2.2;
      if (tiny) { // Theo adds it as he stands there: arrives in his hand, is set down very gently
        const q = track(t, [[19.9, 0], [20.9, 0.8], [21.5, 1]]), hx = RULE[0] - 0.42, hz = RULE[1] + 0.30; px = mix(hx, px, q); pz = mix(hz, pz, q); py = mix(TOP + 0.45, py, q) + 0.16 * Math.sin(q * P); }
      if (gone) { // goes from the top down, each a little later
        const T = Math.max(0, t - FALL - 0.018 * (N - k)), v = 0.5 + rel * 1.35, a = Math.sin(k * 3.7) * 0.9, floorY = H(0.02 + 0.045 * ((k * 5) % 4)), fallT = Math.sqrt(Math.max(0, 2 * (py - floorY + 0.10)) / 9.81), q = Math.min(T, fallT), land = lin((T - fallT) / 0.25);
        px += v * q * Math.cos(a) * 0.55 * (k % 2 ? 1 : -0.7) + 0.05 * land * Math.cos(a); pz += v * q * (0.55 + 0.3 * Math.sin(a)); py = Math.max(floorY, py + 0.25 * q - 4.905 * q * q) + 0.05 * Math.sin(land * P);
        rx = (T > 0 ? 1 : 0) * mix(q * (2 + (k % 3)), Math.round((fallT * (2 + (k % 3))) / P) * P, land); rz += mix(q * 1.5 * Math.sin(k), (k % 4 === 0 ? 0.35 : 0), land); }
      b.position.set(px, py, pz); b.rotation.set(rx, ry, rz, 'YXZ');
    });
    // Theo reaches over with the tiny box; both look up when it all comes down
    const give = gate(t, 19.3, 21.7, 0.5), look = gate(t, FALL + 0.35, 31, 0.3), tb = stack[N - 1]!.position;
    if (give > 0 || look > 0) {
      const base = theoIdle(t), tx = own(theo, tb.x, tb.y + 0.03, tb.z - 0.05);
      theo.pose(blend(blend(base, { ...base, hips: [-0.04, 0.78, 0.04], lean: 0.12, turn: -0.75, bend: 0.05, rightHand: tx, rightGrip: 0.4, look: [-0.5, -0.3, 0] }, give), { ...base, twist: -0.3, look: [-0.9, 0.15, 0], bend: 0.12, jaw: 0.15 }, look));
      nadia.pose(blend(nadiaIdle(t), { ...nadiaIdle(t), look: [0.6, 0.1, 0], bend: 0.12, jaw: 0.1 }, Math.max(look, give * 0.8))); busy.add('waiter');
    } else busy.delete('waiter');
  }, reset() { busy.delete('waiter'); } });

  // ------------------------------------------------ the rulebook
  const book = new THREE.Group(), left = get('bookL', 'rule'), right = get('bookR', 'rule'), leaf = get('leaf', 'rule'); leaf.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.side = THREE.DoubleSide; });
  book.name = 'rulebook'; book.add(left, right, leaf); book.position.set(RULE[0], TOP + 0.001, RULE[1]); book.rotation.y = P / 2; root.add(book); leaf.position.y = 0.054;
  /** They read; now and then one of them has something to say about it, and the other looks up. */
  const reader = (t: number, seed: number, o: ActorPose, sign: number): ActorPose => {
    const b = sit(t, seed, 0.26, o), says = smooth(wander(t, 91, 0.13) * sign * 3 - 0.7), hears = smooth(-wander(t, 91, 0.13) * sign * 3 - 0.9), look = b.look!;
    return { ...blend(b, talk({ ...b, look: [0, 0.12, 0.04] }, t, seed, 0.9), says), look: [look[0] * (1 - hears), look[1] + (0.02 - look[1]) * Math.max(says * 0.8, hears), 0.08 * hears * Math.sin(t * 1.7)] };
  };
  function theoIdle(t: number): ActorPose { return reader(t, 3, { look: [0.05 * drift(t, 1), 0.42 + 0.03 * drift(t, 4), 0], rightHand: [-0.10, 0.83, 0.42], leftHand: [0.08, 1.03, 0.30], leftPoint: [-0.3, 1, -0.2], leftPalm: [-0.3, 0, -1], leftElbow: [0.5, -1, 0.2], leftGrip: 0.7 }, 1); }
  function nadiaIdle(t: number): ActorPose { return reader(t, 6, { look: [0.05 * drift(t, 2), 0.40 + 0.03 * drift(t, 7), 0], leftHand: [0.12, 0.83, 0.42] }, -1); }
  const point = (h: V3, tap: number, k: 'left' | 'right'): ActorPose => ({ lean: 0.24, bend: 0.36, [`${k}Hand`]: [h[0], h[1] + 0.05 * tap, h[2]], [`${k}Point`]: [0, -0.35, 1], [`${k}Palm`]: [0, -1, 0], [`${k}Grip`]: 0.55 });
  const rules = gag({ id: 'rulebook', duration: 34, side: -1, cues: ['miss', 'twenty'], play(t) {
    busy.add('rules');
    // turns: each says his piece, faster every time, until both talk at once
    const T = [1.0, 4.2, 6.8, 8.8, 10.3, 11.4], who = (k: number) => k % 2;
    let a = theoIdle(t), b = nadiaIdle(t), flip = -1;
    for (let k = 0; k < T.length; k++) {
      const s = T[k]!, e = T[k + 1] ?? 13.4, on = gate(t, s, e - 0.25, 0.22), heat = k / 5; if (on <= 0) continue;
      const talk = Math.max(0, Math.sin(t * 13)) * 0.12, tap = Math.max(0, Math.sin(t * (9 + 5 * heat))), wave = Math.sin(t * (4 + 4 * heat));
      const say: ActorPose = { ...point([who(k) ? 0.04 : -0.04, 0.83, 0.47], tap, 'right'), look: [0, 0.12 + 0.25 * lin(1 - (t - s) / 1.2), 0], jaw: talk, leftHand: [0.26, 1.0 + 0.10 * wave * heat, 0.34], leftPalm: [-0.3, 1, 0.2], leftGrip: 0.12, shrug: 0.3 * heat };
      const hear: ActorPose = { lean: -0.04, bend: 0.10, look: [0, 0.02, 0.12 * Math.sin(t * 7) * heat], leftHand: [-0.12, 1.0, 0.13], rightHand: [0.12, 0.93, 0.16], leftElbow: [1, -0.7, 0.25], rightElbow: [-1, -0.7, 0.25], leftPoint: [-1, 0.25, -0.1], rightPoint: [1, 0.1, 0], leftPalm: [0, 0, -1], rightPalm: [0, 0, -1], shrug: 0.15 * heat };
      if (who(k)) { b = blend(b, { ...b, ...say }, on); a = blend(a, { ...a, ...hear }, on); } else { a = blend(a, { ...a, ...say }, on); b = blend(b, { ...b, ...hear }, on); }
      if (t > s + 0.1 && t < s + 0.75) flip = (t - s - 0.1) / 0.65; if (flip >= 0 && !who(k)) flip = 1 - flip;
    }
    const both = gate(t, 13.0, 15.2, 0.2), rise = (x: ActorPose, s: number): ActorPose => ({ ...x, hips: [0, 0.74, 0.10], lean: 0.32, bend: 0.12, jaw: 0.14 * Math.max(0, Math.sin(t * 12 + s)), look: [0, -0.05, 0], leftHand: [0.27, 0.80, 0.33], rightHand: [-0.08, 1.12 + 0.05 * Math.sin(t * 9 + s), 0.52], rightPoint: [0.1, 0.4, 1], rightGrip: 0.6, shrug: 0.4 });
    a = blend(a, rise(a, 0), both); b = blend(b, rise(b, 2), both);
    // then both see the same line at the same moment, and read it. Twice.
    const read = gate(t, 15.4, 20.0, 0.5), eyes = Math.sin((t - 15.4) * 2.6) * 0.22;
    const lean: ActorPose = { hips: [0, 0.57, 0.02], lean: 0.42, bend: 0.55, look: [eyes, 0.42, 0], leftHand: [0.25, 0.795, 0.34], rightHand: [-0.06, 0.84, 0.46], rightPoint: [0, -0.3, 1], rightGrip: 0.5 };
    a = blend(a, { ...a, ...lean }, read); b = blend(b, { ...b, ...lean, look: [-eyes, 0.42, 0] }, read);
    const meet = gate(t, 18.4, 19.9, 0.3); a = blend(a, { ...a, look: [0, -0.15, 0] }, meet); b = blend(b, { ...b, look: [0, -0.15, 0] }, meet);
    // Nadia shuts the book with one hand. They settle it the old way.
    const shut = track(t, [[21.0, 0], [21.9, 1, easeIn]]), open = track(t, [[31.6, 0], [32.6, 1]]), k = shut * (1 - open);
    left.rotation.z = -k * P * 0.985; left.position.y = 0.104 * k; leaf.visible = flip >= 0 && t < 13; leaf.rotation.z = flip * P;
    book.position.x = RULE[0] + 0.0 + 0.10 * k; book.position.y = TOP + 0.001 + 0.006 * Math.abs(shake(t - 21.9, 40, 9));
    const hinge = own(nadia, RULE[0], TOP + 0.10 + 0.25 * Math.sin(k * P), RULE[1] + 0.20 * Math.cos(k * P)); b = blend(b, { ...b, lean: 0.2, rightHand: hinge, rightPalm: [0, -1, 0], rightGrip: 0.1, look: [0, 0.3, 0] }, gate(t, 20.7, 22.6, 0.25));
    const jump = shake(t - 21.9, 12, 5) * 0.3; if (t > 21.9) { a.shrug = (a.shrug ?? 0) + Math.abs(jump); }
    const rps = gate(t, 24.0, 30.4, 0.4), cyc = (t - 24.6) % 2.9, beat = t > 24.6 && t < 30.4 ? (cyc < 1.35 ? Math.abs(Math.sin((cyc * P) / 0.45)) : 0) : 0, show = cyc > 1.35 && t > 24.6, round = t > 27.5 ? 1 : 0;
    const fist = (h: number): ActorPose => ({ hips: [0, 0.56, 0], lean: 0.16, bend: 0.2, look: [0, 0.22, 0], leftHand: [0.14, 0.93, 0.36], leftPalm: [0, 1, 0], leftGrip: 0.08, rightHand: [0.02, 0.985 + 0.10 * beat, 0.38], rightPoint: [0.1, 0, 1], rightPalm: [0.6, -0.8, 0], rightGrip: show ? h : 1 });
    a = blend(a, { ...a, ...fist(0.95) }, rps); b = blend(b, { ...b, ...fist(round ? 0.05 : 0.95) }, rps); // rock-rock, then paper
    const lose = gate(t, 29.4, 32.4, 0.3); a = blend(a, { ...a, look: [0, 0.6, 0.1], bend: 0.5, shrug: 0 }, lose); b = blend(b, { ...b, hips: [0, 0.55, -0.03], lean: -0.1, bend: 0.02, look: [0, -0.1, 0.1], leftHand: [0.22, 1.32, 0.12], rightHand: [-0.22, 1.32, 0.12], leftGrip: 1, rightGrip: 1, leftPoint: [0, 1, 0], rightPoint: [0, 1, 0], jaw: 0.12 }, gate(t, 29.6, 31.4, 0.15));
    theo.pose(a); nadia.pose(b);
  }, reset() { busy.delete('rules'); left.rotation.z = 0; left.position.y = 0; leaf.visible = false; book.position.set(RULE[0], TOP + 0.001, RULE[1]); } });
  leaf.visible = false;

  // ------------------------------------------------ the dog
  const DX = CHESS[0] - 0.62 - 0.02, SEAT = H(0.452); root.add(dog.root); dog.root.add(contact(kit, 0.4, 0.5, 0.5)); dog.place(DX, SEAT, CHESS[1], P / 2);
  const B = H(0.757), sq = (a: number, b: number) => new THREE.Vector3(CHESS[0] + a, B, CHESS[1] + b), king = get('king', 'chess'), bishop = get('bishop', 'chess'), queen = get('queen', 'chess'); root.add(king, bishop, queen);
  const KS = sq(0.1575, 0.0225), B0 = sq(0.0675, -0.0225), B1 = sq(-0.0225, 0.0675), Q0 = sq(-0.1575, -0.0225), Q1 = sq(0.0675, -0.0225);
  const home = () => { king.position.copy(KS); king.rotation.set(0, 0, 0); bishop.position.copy(B0); queen.position.copy(Q0); }; home();
  const dogPose = (t: number, look: Turn, paw = 0, push = 0, extra: Record<string, Turn> = {}) => {
    const b = breathe(t, 0.33), ear = Math.max(0, Math.sin(t * 0.9)) ** 24;
    // resting mesh looks to its left; -0.38 brings the head to straight ahead
    dog.pose({ chest: [0.012 * b], spine: [0.008 * b], neck: [look[0] * 0.4, (look[1] ?? 0) * 0.45 - 0.16, 0], head: [look[0] * 0.6, (look[1] ?? 0) * 0.55 - 0.22, look[2] ?? 0], earL: [0, 0, 0.35 * ear], earR: [0, 0, -0.3 * ear],
      tail1: [0, 0.16 * Math.sin(t * 6) * (0.3 + 0.7 * lin(Math.sin(t * 0.5) + 0.2))], armL: [-1.25 * paw - 0.42 * push, -0.12 * paw, 0], foreL: [0.55 * paw - 0.45 * push], pawL: [0.55 * paw - 0.1 * push], ...extra }, { grounded: false });
  };
  const DOG_YAW = 0, idleDog = (t: number) => dogPose(t, [0.10 + 0.06 * drift(t, 2, 0.05), DOG_YAW + 0.5 * smooth(Math.sin(t * 0.21) * 3 - 1.4), 0]);
  const think = (t: number): ActorPose => sit(t, 7, 0.30, { lean: 0.16, bend: 0.40, look: [0, 0.30, 0.05], leftHand: [0.05, 1.045, 0.34], leftPoint: [-0.35, 1, -0.15], leftPalm: [-0.3, 0, -1], leftElbow: [0.5, -1, 0.2], leftGrip: 0.65 });
  const chess = gag({ id: 'chess-dog', duration: 36, side: 1, cues: ['twenty', 'win'], play(t) {
    busy.add('chess');
    // he hovers, thinks better of it, hovers, and at last moves
    const hover = gate(t, 1.6, 3.0, 0.4) * 0.8 + gate(t, 4.0, 5.0, 0.35) * 0.9 + gate(t, 5.8, 8.6, 0.4), carry = track(t, [[6.6, 0], [7.8, 1]]);
    bishop.position.lerpVectors(B0, B1, carry); bishop.position.y += 0.05 * Math.sin(carry * P);
    const at = own(man, bishop.position.x + 0.02, B + 0.065 + 0.05 * Math.sin(carry * P) + 0.05 * (t < 5.6 ? 1 : 1 - smooth((t - 5.8) / 0.6)), bishop.position.z);
    let p = blend(think(t), { ...think(t), lean: 0.24, rightHand: at, rightPoint: [0.05, -0.5, 1], rightGrip: 0.6 }, lin(hover));
    const smug = gate(t, 8.9, 13.6, 0.5); p = blend(p, sit(t, 7, 0.30, { lean: -0.14, bend: 0.03, look: [0, 0.05, 0.08], leftHand: [-0.13, 0.98, 0.10], rightHand: [0.12, 0.91, 0.13], leftElbow: [1, -0.7, 0.25], rightElbow: [-1, -0.7, 0.25], leftPoint: [-1, 0.25, -0.1], rightPoint: [1, 0.1, 0], leftPalm: [0, 0, -1], rightPalm: [0, 0, -1] }), smug);
    // the dog looks at the board, at him, at the board. One push.
    const down = gate(t, 9.6, 11.2, 0.3) + gate(t, 12.4, 15.6, 0.3), paw = gate(t, 13.3, 16.0, 0.35), push = track(t, [[14.2, 0], [14.9, 1, easeOut], [15.6, 1], [16.0, 0]]);
    queen.position.lerpVectors(Q0, Q1, track(t, [[14.25, 0], [14.9, 1, easeOut]]));
    const away = gate(t, 18.6, 25.4, 0.7), tilt = track(t, [[16.6, 0], [16.9, 1, easeBack], [18.0, 1], [18.3, 0]]), shakePaw = gate(t, 30.4, 33.4, 0.35);
    dogPose(t, [mix(0.08, 0.62, down) - 0.15 * away, 1.0 * away, 0.38 * tilt], Math.max(paw, shakePaw * 1.15), push * 0.8, {});
    // it takes him a while
    const lean = gate(t, 16.2, 21.2, 0.4), scan = Math.sin((t - 16.4) * 2.4); p = blend(p, { ...p, hips: [0, 0.57, 0.03], lean: 0.36, bend: 0.5, look: [0.22 * scan, 0.36, 0], leftHand: [0.26, 0.795, 0.40], rightHand: [-0.24, 0.795, 0.40], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.1, rightGrip: 0.1 }, lean);
    const up = gate(t, 19.4, 21.3, 0.25); p = blend(p, { ...p, look: [0, -0.10, 0], jaw: 0.14 }, up);
    const grief = gate(t, 21.6, 27.4, 0.5); p = blend(p, sit(t, 7, 0.30, { lean: 0.26, bend: 0.52, look: [0.05 * Math.sin(t * 3), 0.55, 0], leftHand: [0.095, 0.985, 0.40], rightHand: [-0.095, 0.985, 0.40], leftPoint: [-0.15, 1, -0.45], rightPoint: [0.15, 1, -0.45], leftPalm: [-0.3, -0.2, -1], rightPalm: [0.3, -0.2, -1], leftElbow: [0.6, -1, 0.3], rightElbow: [-0.6, -1, 0.3], leftGrip: 0.25, rightGrip: 0.25 }), grief);
    const fell = track(t, [[28.3, 0], [28.6, 0.25], [28.95, 1.02, easeIn], [29.1, 0.96], [29.2, 1]]); king.position.copy(KS); king.position.y += 0.007 * lin(fell); king.rotation.z = -fell * P / 2;
    const tap = gate(t, 27.7, 29.0, 0.35); p = blend(p, { ...p, look: [0, 0.35, 0], rightHand: own(man, KS.x + 0.05 - 0.03 * lin(fell), B + 0.055, KS.z), rightPoint: [0, -0.3, 1], rightGrip: 0.6 }, tap);
    if (shakePaw > 0) { const d = dog.bones['pawL']!.getWorldPosition(new THREE.Vector3()); p = blend(p, { ...p, lean: 0.42, bend: 0.22, look: [0, 0.12, 0], rightHand: own(man, d.x + 0.10, d.y - 0.01 + 0.02 * Math.sin(t * 9), d.z), rightPoint: [0.1, 0, 1], rightPalm: [0.3, 1, 0], rightGrip: 0.45 }, shakePaw); }
    man.pose(p);
  }, reset() { busy.delete('chess'); home(); } });

  // the second one for that side: a bishop goes missing while he looks out of the window
  const S = sq(-0.1125, -0.0675), loot = get('bishop', 'chess'); loot.visible = false; loot.rotation.set(0.2, 0, 1.45); dog.hold('head', loot, [0.135, 0.553, 0.35]); loot.scale.setScalar(1.35);
  const theft = gag({ id: 'missing-bishop', duration: 25, side: 1, cues: ['miss'], play(t) {
    busy.add('chess');
    const put = track(t, [[1.3, 0], [2.3, 1]]), took = t > 6.75 && t < 16.0; bishop.visible = !took; loot.visible = took;
    bishop.position.lerpVectors(B0, S, put); bishop.position.y += 0.05 * Math.sin(put * P);
    const hand = own(man, bishop.position.x + 0.02, B + 0.07 + 0.05 * Math.sin(put * P), bishop.position.z);
    let p = blend(think(t), { ...think(t), hips: [0, 0.57, 0.03], lean: 0.30, rightHand: hand, rightPoint: [0.05, -0.5, 1], rightGrip: 0.6 }, gate(t, 0.6, 2.4, 0.4));
    p = blend(p, sit(t, 7, 0.30, { lean: -0.08, bend: 0.08, twist: 0.35, look: [0.95, -0.02, 0], leftHand: [0.2, 0.62, 0.25], rightHand: [-0.2, 0.795, 0.36] }), gate(t, 3.3, 9.2, 0.6));
    // comes back to the board; something is not right
    const stare = gate(t, 10.0, 14.6, 0.4), scan = 0.25 * Math.sin((t - 10) * 2.8) * (1 - gate(t, 12.6, 14.6, 0.15));
    p = blend(p, { ...p, hips: [0, 0.57, 0.03], lean: 0.30, bend: 0.42, look: [scan, 0.36, 0], twist: 0, leftHand: [0.26, 0.795, 0.40], rightHand: [-0.12 + 0.08 * Math.sin((t - 10) * 5.6), 0.93, 0.50], rightPoint: [0, -0.5, 1], rightGrip: 0.6 }, stare);
    p = blend(p, { ...p, lean: 0.12, bend: 0.2, look: [0, 0.02, 0] }, gate(t, 12.9, 14.6, 0.2)); // looks at the dog. The dog is busy with the view.
    p = blend(p, { ...p, hips: [0.03, 0.55, -0.02], lean: 0.35, tip: 0.55, sway: 0.5, bend: 0.4, look: [-0.1, 0.4, 0.2], leftHand: [0.42, 0.42, 0.26], rightHand: [-0.16, 0.795, 0.38] }, gate(t, 14.6, 17.6, 0.5)); // under the table, then
    p = blend(p, { ...p, hips: [0, 0.57, 0.03], tip: 0, sway: 0, lean: 0.28, bend: 0.36, look: [0, 0.34, 0], leftHand: [0.26, 0.795, 0.40], rightHand: [-0.26, 0.795, 0.40] }, gate(t, 17.9, 20.0, 0.35));
    p = blend(p, { ...p, lean: 0.06, bend: 0.14, look: [0, 0.03, 0], leftHand: [0.26, 0.795, 0.36], rightHand: [-0.26, 0.795, 0.36] }, gate(t, 19.8, 22.6, 0.25));
    man.pose(p);
    const dip = gate(t, 6.0, 6.95, 0.42) + gate(t, 15.5, 16.2, 0.35), away = gate(t, 8.4, 15.2, 0.5) + gate(t, 16.8, 19.6, 0.4), check = gate(t, 4.4, 5.4, 0.15), tilt = track(t, [[20.3, 0], [20.6, 1, easeBack], [22.0, 1], [22.3, 0]]);
    dogPose(t, [0.08 + 0.25 * gate(t, 5.4, 6.0, 0.15) - 0.12 * away, 0.95 * away - 0.0 * check, 0.38 * tilt], 0, 0, dip > 0 ? { spine: [0.18 * dip], chest: [0.30 * dip], neck: [0.10 + 0.34 * dip, -0.16, 0], head: [0.10 + 0.20 * dip, -0.22 + 0.05 * dip, 0] } : {});
  }, reset() { busy.delete('chess'); home(); bishop.visible = true; loot.visible = false; } });

  /** Greta has hit the table from below: they jump, look at her, and Nadia points out what is in her hair. */
  let joltAt = -99, lastT = 0; const jolted = (p: ActorPose, t: number, yaw: number, points: boolean): ActorPose => {
    const u = t - joltAt; if (u < 0 || u > 7) return p; const k = gate(u, 0.05, 6.4, 0.25), up = shake(u, 7, 3); let q = blend(p, { ...p, look: [yaw, -0.18, 0.05], lean: 0.02, bend: 0.12 }, k); q = { ...q, shrug: (q.shrug ?? 0) + Math.abs(up), jaw: 0.14 * gate(u, 0.05, 1.2, 0.15) };
    return points ? blend(q, { ...q, rightHand: [-0.07, 1.36 + 0.02 * Math.sin(u * 9), 0.10], rightPoint: [0.5, 0.8, -0.2], rightPalm: [0.4, -0.3, -0.8], rightElbow: [-1, -0.2, 0.2], rightGrip: 0.55 }, gate(u, 2.0, 5.4, 0.4)) : q;
  };
  let stared = 0; // how much they are looking at you
  const life = (t: number) => {
    if (!busy.has('rules') && !busy.has('waiter')) { lastT = t; const a = jolted(theoIdle(t), t, -0.83, false), b = jolted(nadiaIdle(t), t, 0.70, true); theo.pose(blend(a, { ...a, twist: -0.6, look: [-1.2, 0.02, 0] }, stared)); nadia.pose(blend(b, { ...b, twist: 0.25, look: [0.72, 0.02, 0] }, stared)); }
    if (!busy.has('chess')) { idleDog(t); man.pose(think(t)); }
  };
  life(0); waiter.root.visible = false;
  waiterGag.uses = ['waiter', 'theo', 'nadia', 'lane']; rules.uses = ['theo', 'nadia']; chess.uses = ['chessman', 'dog']; theft.uses = ['chessman', 'dog'];
  return { stare(k: number) { stared = k; }, jolt() { joltAt = lastT; }, gags: [waiterGag, rules, chess, theft], update(_dt, t) { if (kit.high || busy.size || skip++ % 2 === 0) life(t); } };
}
