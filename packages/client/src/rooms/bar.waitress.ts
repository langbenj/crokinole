/**
 * Ines at work. She does one job properly instead of ten in passing: empties off the couple's table, over to the counter, a word with the barman while he
 * pulls the pint (his own work, bar.counter.ts), and the full glass back to whoever ran dry. In between she wipes the free table, watches the match, or is
 * out of sight for a while. Every glass she moves is really picked up, carried and set down.
 */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarShared } from './bar.shared.ts';
import { FLOOR } from './kit.ts';
import { blend, type ActorPose } from './people.ts';
import { during, ease, inHand, laughing, listen, mouth, standing, talk, wander, type Face, type Person, type Place, type V3 } from './life.ts';
import type { Glass } from './bar.floor.kit.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, mix = (a: number, b: number, k: number) => a + (b - a) * k, mixV = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const facing = (x: number, z: number, tx: number, tz: number): Place => ({ x, z, yaw: Math.atan2(tx - x, tz - z) });
export interface Guest { who: Person; glass: Glass; rest(): THREE.Vector3; busy(): boolean }
const COUNTER = new THREE.Vector3(-1.28, H(1.074), -2.40);
const TRAY: ActorPose = { leftHand: [0.25, 1.10, 0.27], leftPoint: [-0.12, 0.05, 1], leftPalm: [0, 1, 0], leftGrip: 0.06, leftElbow: [0.55, -1, -0.15] };
/** Where the two glasses stand on the tray, her own metres from its middle. */
const SLOT: V3[] = [[-0.065, 0, 0.055], [0.070, 0, -0.03]];

export function waitress(ctx: RoomCtx, shared: BarShared, ines: Person, tray: THREE.Object3D, glasses: [Glass, Glass], cloth: THREE.Object3D, guests: Guest[], attend: (p: Person, at: THREE.Vector3, sec: number) => void, dog: { head(): THREE.Vector3; at: Place; petted(on: boolean): void }) {
  void ctx; const { busy, actors } = shared, counter = shared.counter!, [full, empty] = glasses; full.on = true; full.level = 0.95; empty.on = false;
  const at: Record<'bar' | 'table' | 'wipe' | 'watch' | 'offL' | 'offR' | 'dog', Place> = { dog: facing(dog.at.x - 0.50, dog.at.z + 0.30, dog.at.x, dog.at.z + 0.10), bar: facing(-1.50, -1.93, -1.60, -3.3), table: facing(0.47, -2.62, 1.06, -2.95), wipe: facing(2.04, -1.80, 2.50, -2.22), watch: facing(-1.95, -1.66, 0, 0), offL: { x: -2.45, z: 0.12, yaw: 0 }, offR: { x: 2.45, z: 0.12, yaw: 0 } };
  const lane = -1.46, BOARD = new THREE.Vector3(), V = new THREE.Vector3(), T = new THREE.Vector3();
  /** From one spot to another: out to the lane between the counter and the players, along it, and in again. */
  const way = (a: Place, b: Place): [number, number][] => { const w: [number, number][] = []; if (a.z < -1.6) w.push([a.x + (b.x > a.x ? 0.28 : -0.28), lane - 0.1]); else if (a.z > -1) w.push([Math.sign(a.x) * 1.95, -1.05]); if (b.z < -1.6) w.push([b.x + (a.x < b.x ? -0.28 : 0.28), lane - 0.1]); else if (b.z > -1) w.push([Math.sign(b.x) * 1.95, -1.05]); return w; };
  const go = (to: Place, speed = 1.02) => ines.walk({ via: way(ines.place, to), to, speed, round: 0.55 });
  /** A glass in her right hand just now. */
  let held: Glass | null = null, wiping = false, step: 'collect' | 'order' | 'wait' | 'bring' | 'about' = 'about', target: Guest = guests[0]!, waited = 0, chores = 1;
  const barman = () => actors.bartender.world('head', T).add(V.set(0, 0.06, 0)).clone(), face = (p: Person) => p.actor.world('head', T).add(V.set(0, 0.06, 0)).clone();
  const smile = (k = 0.55): Face => ({ smile: k });
  const trayGrip = (i: number): V3 => [TRAY.leftHand![0] - 0.02 + SLOT[i]![0] - 0.045, 1.10 + 0.105, TRAY.leftHand![2] + 0.105 + SLOT[i]![2]];
  const roomGrip = (p: THREE.Vector3): V3 => { const q = ines.own(p.x, p.y, p.z); return [q[0] - 0.045, q[1] + 0.07, q[2] - 0.02]; };
  /** The right hand through a list of places at given times; reach = how far she bends for each. */
  const hand = (t: number, u: number, keys: { t: number; p: V3 | null; bow?: number }[], look: ActorPose['look']): ActorPose => {
    const b = standing(ines, t), home: V3 = b.rightHand!; let i = 0; while (i < keys.length - 2 && u > keys[i + 1]!.t) i++; const a = keys[i]!, c = keys[i + 1]!, k = ease((u - a.t) / (c.t - a.t)), pa = a.p ?? home, pc = c.p ?? home, h = mixV(pa, pc, k), far = Math.hypot(pa[0] - pc[0], pa[1] - pc[1], pa[2] - pc[2]); h[1] += 0.16 * far * Math.sin(PI * k);
    const on = mix(a.p ? 1 : 0, c.p ? 1 : 0, k), bow = mix(a.bow ?? 0, c.bow ?? 0, k);
    return { ...b, lean: 0.03 + 0.42 * bow, bend: 0.05 + 0.22 * bow, hips: [0, b.hips![1] - 0.02 * bow, -0.10 * bow], twist: -0.10 * on, look, rightHand: h, ...(on > 0.02 ? blend({ rightPoint: [0.2, -0.3, 1], rightPalm: [0, -1, 0], rightGrip: 0.35 }, { rightPoint: [0.25, 0.02, 1], rightPalm: [1, 0, 0.12], rightGrip: 0.5, rightElbow: [-0.7, -0.9, -0.1] }, on) : {}) };
  };
  const at_ = (u: number, was: number, moment: number) => was < moment && u >= moment;
  const act = (dur: number, f: (u: number, t: number, was: number) => [ActorPose, Face?]) => { let was = -1; ines.perform(dur, (u, t) => { const [pose, face_] = f(u, t, was); was = u; return { ...ines.place, pose, ...(face_ ? { face: face_ } : {}) }; }); };

  const dryest = () => guests.reduce((a, b) => (b.glass.level < a.glass.level ? b : a));
  const say = (me: Person, sec: number, warm: number) => { me.next(() => { for (const g of guests) if (g.who.free) attend(g.who, face(ines), sec); }); act(sec, (u, t) => { const b = talk({ ...standing(ines, t), look: [0.15 + 0.35 * wander(t, 7, 0.25), 0.22, 0.04] }, t, 7, 0.7 * during(u, 0, sec * 0.6, 0.5)); return [laughing(listen(b, t, 7), t, 7, warm * during(u, sec * 0.45, sec, 0.6)), { ...mouth(t, 7, during(u, 0, sec * 0.55, 0.4)), smile: 0.5 }]; }); };

  const plan = () => {
    if (step === 'collect') { // an empty glass off the table, and a question
      target = dryest(); go(at.table); ines.next(() => { for (const g of guests) if (g.who.free) attend(g.who, face(ines), 4); }); say(ines, 3.4, 0.25);
      act(4.0, (u, t, was) => { const spot = target.rest(), g = roomGrip(spot), s = trayGrip(1);
        if (at_(u, was, 1.15) && !target.busy()) { target.glass.on = false; empty.on = true; empty.level = target.glass.level; held = empty; } if (at_(u, was, 2.55)) held = null;
        return [hand(t, u, [{ t: 0.1, p: null }, { t: 1.1, p: g, bow: 1 }, { t: 1.35, p: g, bow: 1 }, { t: 2.5, p: s }, { t: 2.8, p: s }, { t: 3.8, p: null }], [0.15, 0.45 - 0.25 * during(u, 2.6, 4, 0.4), 0]), smile(0.4 + 0.3 * during(u, 2.6, 4))]; });
      ines.next(() => { step = empty.on ? 'order' : 'about'; chores = 1; });
    } else if (step === 'order') {
      go(at.bar); ines.next(() => ines.look(barman()));
      act(3.6, (u, t, was) => { const s = trayGrip(1), c = roomGrip(COUNTER); if (at_(u, was, 0.85)) held = empty; if (at_(u, was, 2.05)) { held = null; empty.on = false; counter.put(empty.level); counter.pour(); }
        return [hand(t, u, [{ t: 0.1, p: null }, { t: 0.8, p: s }, { t: 1.0, p: s }, { t: 2.0, p: c, bow: 0.35 }, { t: 2.3, p: c, bow: 0.35 }, { t: 3.3, p: null }], [0, 0.25 * during(u, 0.6, 2.4, 0.4), 0]), smile(0.35)]; });
      ines.next(() => { step = 'wait'; waited = 0; });
    } else if (step === 'wait') { // leans on the counter; he talks, she talks, they both look at the match
      if (counter.full) {
        ines.look(null); act(3.4, (u, t, was) => { const s = trayGrip(0), c = roomGrip(COUNTER); if (at_(u, was, 1.05)) { counter.take(); full.on = true; full.level = 1; held = full; } if (at_(u, was, 2.35)) held = null;
          return [hand(t, u, [{ t: 0.1, p: null }, { t: 1.0, p: c, bow: 0.35 }, { t: 1.2, p: c, bow: 0.35 }, { t: 2.3, p: s }, { t: 2.55, p: s }, { t: 3.3, p: null }], [0, 0.35 * during(u, 0.3, 2.6, 0.4), 0]), smile(0.6 * during(u, 2.0, 3.4))]; });
        ines.next(() => { step = 'bring'; }); return;
      }
      if (waited > 45) { counter.take(); step = 'about'; return; }
      waited += 4; const chat = ines.rnd() < 0.65; ines.look(chat ? barman() : BOARD); if (!chat) counter.pour();
      act(4, (u, t) => { const b = standing(ines, t), w = during(u, 0, 4, 0.8), on: ActorPose = { ...b, hips: [-0.05 * w, b.hips![1] - 0.02 * w, 0.02], tip: 0.05 * w, sway: -0.06 * w, lean: 0.12 * w, rightHand: mixV(b.rightHand!, [-0.24, 1.135, 0.34], w), rightPoint: [0.55, 0, 0.8], rightPalm: [0, -1, 0], rightGrip: 0.3, rightElbow: [-0.9, -0.5, 0] }; return [chat ? laughing(listen(on, t, 7), t, 7, 0.55 * during(u, 1.6, 3.6, 0.5) * (waited % 8 ? 1 : 0)) : on, chat ? { ...mouth(t, 7, during(u, 0.2, 2, 0.3)), smile: 0.45 } : { smile: 0.2 }]; });
    } else if (step === 'bring') {
      target = dryest(); if (target.glass.on) { const spare = guests.find((g) => !g.glass.on); if (spare) target = spare; }
      go(at.table, 0.92); ines.next(() => { if (target.who.free) attend(target.who, face(ines), 6); });
      act(4.2, (u, t, was) => { const s = trayGrip(0), g = roomGrip(target.rest()); if (at_(u, was, 0.9)) held = full; if (at_(u, was, 2.35)) { held = null; full.on = false; target.glass.on = true; target.glass.level = 0.97; target.who.react('twenty', 0.15); }
        return [hand(t, u, [{ t: 0.1, p: null }, { t: 0.85, p: s }, { t: 1.05, p: s }, { t: 2.3, p: g, bow: 1 }, { t: 2.6, p: g, bow: 1 }, { t: 3.7, p: null }], [0.12, 0.42 * during(u, 0.3, 3.0, 0.4), 0]), smile(0.4 + 0.4 * during(u, 2.6, 4.2))]; });
      say(ines, 3.8, 0.5); ines.next(() => { step = 'about'; chores = 2; });
    } else {
      const thirsty = dryest().glass.level < 0.42 || guests.some((g) => !g.glass.on), r = ines.rnd(); if (thirsty && chores <= 0 && !guests.some((g) => g.busy())) { step = 'collect'; ines.loiter(0.1); return; } chores--;
      if (r < 0.30) { go(at.wipe); act(7.5, (u, t) => { const w = during(u, 0.5, 7.0, 0.7), a = u * 4.6, p = ines.own(2.42 + 0.13 * Math.cos(a), H(0.785), -2.14 + 0.09 * Math.sin(a) + 0.05 * Math.sin(a * 0.31)); wiping = w > 0.6; const b = hand(t, 1, [{ t: 0, p: [p[0], p[1], p[2] - 0.07] as V3, bow: 1 }, { t: 2, p: [p[0], p[1], p[2] - 0.07] as V3, bow: 1 }], [0.05 * Math.sin(a), 0.42, 0.06]); return [blend(standing(ines, t), { ...b, rightPoint: [0.1, -0.15, 1], rightPalm: [0, -1, 0], rightGrip: 0.12, twist: 0.05 * Math.sin(a) }, w), smile(0.2)]; }); ines.next(() => { wiping = false; }); }
      else if (r < 0.52) { go(at.watch, 0.9); ines.next(() => attend(ines, BOARD, 7)); act(7, (u, t) => { const b = standing(ines, t); return [{ ...b, tip: 0.05 + (b.tip ?? 0), look: [0, 0.12, 0.08 * during(u, 2, 5)] }, smile(0.3)]; }); }
      else if (r < 0.86) { // down on her heels to the couple's dog
        go(at.dog, 0.9); ines.next(() => dog.petted(true));
        act(8.2, (u, t) => { const b = standing(ines, t), d = during(u, 0.2, 7.6, 1.1), k = during(u, 1.1, 6.6, 0.6), h = dog.head(), p = ines.own(h.x, h.y, h.z), stroke = Math.sin(u * 3.4), hy = b.hips![1]; const low: ActorPose = { ...b, hips: [0, mix(hy, 0.50, d), -0.14 * d], lean: 0.34 * d, bend: 0.05 + 0.18 * d, look: [0.05, 0.22 * d, 0.10 * d * Math.sin(u * 0.9)], leftFoot: [0.13, 0, 0.12 * d], rightFoot: [-0.13, 0.03 * d, -0.16 * d], leftKnee: [0.30, 0.3 * d, 1], rightKnee: [-0.25, -0.1 * d, 1] };
          return [blend(low, { ...low, rightHand: [p[0] - 0.01 + 0.025 * stroke, p[1] + 0.105 + 0.012 * Math.abs(stroke), p[2] - 0.09 + 0.035 * stroke], rightPoint: [0.1, -0.15, 1], rightPalm: [0, -1, 0], rightGrip: 0.15, rightElbow: [-0.8, -0.5, -0.2] }, k), { ...mouth(t, 7, during(u, 1.5, 5, 0.4)), smile: 0.8 * d }]; });
        ines.next(() => dog.petted(false)); }
      else { go(ines.place.x < 0 ? at.offL : at.offR); ines.wait(5 + 6 * ines.rnd()); }
    }
  };
  ines.idle = () => { if (ines.actor.absent) { ines.loiter(3); return; } /* on film the couple needs no waitress, and the dog must not be stroked by nobody */ if (!busy.free(['lane'], 'ines')) { ines.loiter(1.2); return; } plan(); };
  let armed = 1; ines.wear((p) => ({ ...p, ...TRAY, leftHand: [TRAY.leftHand![0], TRAY.leftHand![1] + 0.006 * Math.sin(armed * 5) - 0.8 * Math.max(0, ines.hip - 0.12 - (p.hips?.[1] ?? 1)), TRAY.leftHand![2]] }), 0.01);
  return {
    /** After everybody is posed. */
    place(t: number): void {
      armed = t; const y = ines.actor.root.rotation.y, seen = ines.actor.root.visible, a = ines.actor.world('finger3-1_L', V); a.y += 0.028; a.x += Math.sin(y) * 0.02; a.z += Math.cos(y) * 0.02; const lean = 0.012;
      tray.visible = seen; tray.position.copy(a); tray.rotation.set(lean * wander(t, 81, 0.9), y, lean * wander(t, 82, 0.8), 'YXZ'); const c = Math.cos(y), s = Math.sin(y);
      [full, empty].forEach((g, i) => { if (!g.on) return; if (!seen || ines.actor.absent) { g.at(0, -5, 0); return; } if (held === g) { inHand(ines.actor, 'R', g, 0.075); return; } const o = SLOT[i]!; g.at(a.x + o[0] * c + o[2] * s, a.y + 0.004, a.z - o[0] * s + o[2] * c); });
      cloth.visible = wiping && seen; if (cloth.visible) { ines.actor.world('finger3-1_R', T); cloth.position.set(T.x, H(0.752), T.z); cloth.rotation.y = y + 0.4 * Math.sin(t * 2.3); }
    },
    /** She is at the couple's table or on her way: their glasses are not theirs alone just now. */
    get near() { return step === 'collect' || step === 'bring'; },
  };
}
