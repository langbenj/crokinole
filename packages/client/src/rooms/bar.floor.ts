/**
 * The bar's floor: two tables by the window, the way between the counter and the wall, and everybody who uses it.
 *   the window table   Rolf (dry) and Paula (loud), and the dog who sits by their plate
 *   the corner table   Tom, dressed for a wedding, and Lena: a first date that goes wrong, then right, over the match
 *   on their feet      Ines with her trays, Otis, and Bert, who dances. They drift over to watch the crokinole.
 * Bodies: tools/blender/walkons. Movement: life.ts. Loaded by bar.ts once the room is on screen.
 */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarPart, BarShared } from './bar.shared.ts';
import { FLOOR } from './kit.ts';
import { ballistic, easeBack, easeIn, easeOut, track, type Cue, type Gag } from './gags.ts';
import { blend, type ActorPose } from './people.ts';
import { trot, type Turn } from './beast.ts';
import { during, ease, inHand, laughing, lin, listen, mouth, planWalk, sip, sipping, sitting, standing, talk, wander, type Face, type Frame, type Person, type Place, type Seat, type V3 } from './life.ts';
import { floorKit, Glass, Pints, rail } from './bar.floor.kit.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, TOP = 0.74;
const T1 = { x: 2.50, z: -2.20, r: 0.28 }, T2 = { x: 1.06, z: -2.95, r: 0.33 };
const TOM: Seat = { x: 2.25, z: -2.67, yaw: 0.42 }, LENA: Seat = { x: 3.01, z: -2.65, yaw: -0.70, out: [3.03, -2.21] }, ROLF: Seat = { x: 0.76, z: -3.42, yaw: 0.50 }, PAULA: Seat = { x: 1.38, z: -3.42, yaw: -0.50 };
const BOARD = new THREE.Vector3(0, 0, 0), PLATE = new THREE.Vector3(1.16, H(TOP + 0.012), -2.74), DOG: Place = { x: 1.20, z: -2.46, yaw: -0.30 };

/** Somebody with a glass in front of him: lifts it now and then. */
class Drink {
  u = -1; private next: number;
  constructor(readonly me: Person, readonly glass: Glass, readonly rest: () => THREE.Vector3, readonly side: 'left' | 'right', private readonly every = 20) { this.next = 4 + me.rnd() * every; me.wear((p) => (this.u >= 0 ? sip(p, this.u, me.own(...(this.rest().toArray() as V3)), side, me) : p), 0.01); }
  start(): void { if (this.u < 0 && this.glass.level > 0.12) this.u = 0; }
  update(dt: number, ok: boolean): void {
    if (this.u >= 0) { this.u += dt; if (this.u > 2 && this.u - dt <= 2) this.glass.level = Math.max(0.06, this.glass.level - 0.09); if (this.u > 4.3) this.u = -1; } else if (ok && (this.next -= dt) < 0) { this.next = this.every * (0.6 + 0.9 * this.me.rnd()); this.start(); }
  }
  /** After everybody is posed. */
  place(): void { if (sipping(this.u)) inHand(this.me.actor, this.side === 'left' ? 'L' : 'R', this.glass, 0.075, 0.75 * during(this.u, 1.3, 2.7, 0.45)); else { const r = this.rest(); this.glass.at(r.x, r.y, r.z); } }
}

export async function build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> {
  const k = floorKit(ctx, shared), { kit, root } = ctx, { busy, bus } = shared, offs: (() => void)[] = [];
  const cast = Promise.all([
    k.person('ines', { x: -2.4, z: 0.1, yaw: PI }, 7, 1.5), k.person('bert', { x: 2.4, z: 0.15, yaw: PI }, 3, 1.35), k.person('otis', { x: -2.4, z: 0.9, yaw: PI }, 5, 2.4),
    k.person('tom', TOM, 11, 1.45), k.person('lena', LENA, 13, 2.3), k.person('rolf', ROLF, 17, 1.4), k.person('paula', PAULA, 19, 1.3)]);
  const dogs = k.beast('models/rooms/cafe/dog', ['pawL', 'pawR'], DOG.x, DOG.z, 1.25), cats = k.beast('models/rooms/kitchen/cat', ['pawL', 'pawR', 'shinL', 'shinR'], 0, -1.4, 1.4, { hips: 'root', thighL: 'legL', thighR: 'legR' }), pintSrc = await kit.glb('models/rooms/common/pint.glb');
  const [ines, bert, otis, tom, lena, rolf, paula] = (await cast) as [Person, Person, Person, Person, Person, Person, Person], dog = await dogs, cat = await cats;
  k.clear(2.12, 2.74, -2.68, -2.02, 1.0); k.clear(0.38, 0.86, -3.88, -3.36, 0.80); // the photographed chair and one stool make room; the right-hand window stool is for guests off the street
  k.furniture([TOM, LENA, ROLF, PAULA], [T1, T2]);
  const pints = new Pints(pintSrc.scene, 40); kit.ambient(pints.group, shared.light(1.5, -2.4, 1.5), 0.9); root.add(pints.group);
  const mat = (color: number, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => kit.own(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
  const thing = (g: THREE.BufferGeometry, m: THREE.Material, x = 1.6, z = -2.2) => { const o = new THREE.Mesh(kit.keep(g), m), w = new THREE.Group(); w.add(o); kit.ambient(w, shared.light(x, z, 1.3), 0.8); w.traverse((c) => { c.frustumCulled = false; }); root.add(w); return w; };
  const tray = thing(new THREE.LatheGeometry([[0, 0], [0.165, 0], [0.18, 0.018], [0.175, 0.018], [0.162, 0.004], [0, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 40), mat(0x6a4c34, 0.40, 0.05, { side: THREE.DoubleSide }));
  const plate = thing(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.092, 0.012], [0.089, 0.014], [0.05, 0.004], [0, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 32), mat(0xcfc6b4, 0.35, 0, { side: THREE.DoubleSide })); plate.position.set(PLATE.x, H(TOP), PLATE.z);
  const phone = thing(new THREE.BoxGeometry(0.07, 0.145, 0.008), mat(0x0a0b0d, 0.2, 0, { emissive: 0x6f8fb0, emissiveIntensity: 0.30 }), 2.8, -3);
  const sausageGeo = new THREE.CapsuleGeometry(0.0165, 0.082, 5, 10); { const p = sausageGeo.getAttribute('position'); for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 2.2 * y * y); } sausageGeo.rotateX(PI / 2); sausageGeo.computeVertexNormals(); } kit.keep(sausageGeo);
  const LINKS = 17, sausages = k.many(new THREE.Mesh(sausageGeo, mat(0x7a2c14, 0.32)), LINKS + 1, 1.2, -2.2, 1.6), SM = new THREE.Matrix4(), E = new THREE.Euler(), SQ = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  const link = (i: number, p: THREE.Vector3 | null, yaw = 0, pitch = 0) => sausages.set(i, p ? SM.compose(p, SQ.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')), S1) : null);

  let now = 0, quiet = 0;
  // ---------------------------------------------------------------- glances: who looks at what, for how long
  const gaze = new Map<Person, number>();
  const attend = (me: Person, at: THREE.Vector3, sec: number) => { me.look(at); gaze.set(me, now + sec); };
  const head = (p: Person) => p.actor.world('head', new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, 0));

  // ---------------------------------------------------------------- the window table
  const spot = (x: number, z: number) => { const v = new THREE.Vector3(x, H(TOP), z); return () => v; };
  const rolfPint = pints.take(0.8), paulaPint = pints.take(0.65), tomPint = pints.take(0.95), lenaPint = pints.take(0.85);
  const rolfRest = new THREE.Vector3(0.90, H(TOP), -2.86); const drinks = { rolf: new Drink(rolf, rolfPint, () => rolfRest, 'right', 24), paula: new Drink(paula, paulaPint, spot(1.27, -3.00), 'left', 19), tom: new Drink(tom, tomPint, spot(2.40, -2.29), 'right', 26), lena: new Drink(lena, lenaPint, spot(2.66, -2.23), 'left', 31) };
  /** Whose turn it is to talk, -1 Rolf .. 1 Paula, and how funny it is just now. */
  const turnOf = (t: number) => wander(t, 51, 0.10), funny = (t: number) => ease(wander(t, 52, 0.12) * 3 - 1.1) * (1 - 0.6 * quiet);
  const pal = (me: Person, sign: number, o: ActorPose) => (t: number): ActorPose => {
    const mine = ease(turnOf(t) * sign * 3 + 0.5) * (1 - 0.6 * quiet), base = sitting(me, t, o, [TOP, 0.25]); base.look = [sign * -0.62 + 0.25 * wander(t, me.seed + 3, 0.12), 0.04 + 0.06 * wander(t, me.seed + 5, 0.1), 0.04];
    return laughing(blend(listen(base, t, me.seed), talk(base, t, me.seed, 0.9), mine), t, me.seed, funny(t) * (sign > 0 ? 0.9 : 0.4));
  };
  rolf.sits = pal(rolf, -1, { lean: 0.04 }); paula.sits = pal(paula, 1, {});
  // ---------------------------------------------------------------- the corner table. chapter: how the evening stands
  let chapter = 0, chapterAt = 0, away = false; // 0 stiff, 1 she has noticed him, 2 she is gone, 3 made up, 4 very well indeed
  const HOLD = new THREE.Vector3(2.63, H(TOP + 0.05), -2.27);
  tom.sits = (t) => {
    const b = sitting(tom, t, {}, [TOP, 0.24]);
    if (chapter === 2) { // alone with two glasses
      const s = ease(wander(t, 61, 0.09) * 4), sigh = ease(Math.sin(t * 0.52) * 4 - 3), hy = b.hips![1];
      return { ...b, lean: 0.24, bend: 0.46 - 0.10 * sigh, shrug: 0.5 * sigh, look: [-0.3 + 0.2 * wander(t, 62, 0.1), 0.30 - 0.45 * s, 0.22], leftHand: [0.09, hy + 0.41, 0.41], leftPoint: [-0.25, 0.9, -0.25], leftPalm: [-0.6, 0.3, -0.7], leftElbow: [0.5, -1, 0.3], leftGrip: 0.45 };
    }
    if (chapter >= 3) { const p = talk({ ...b, lean: 0.13, look: [0.72, 0.02, -0.08] }, t, 11, 0.8 * ease(-wander(t, 63, 0.1) * 4)); return laughing({ ...p, leftHand: tom.own(HOLD.x - 0.02, HOLD.y - 0.01, HOLD.z), leftPoint: [0.55, 0, 0.8], leftPalm: [0, -1, 0], leftGrip: 0.4 }, t, 11, 0.8 * together(t)); }
    // stiff: back straight, hands between his knees, sees to his bow tie again and again
    const tie = ease(wander(t, 64, 0.16) * 5 - 1.6), glance = ease(wander(t, 65, 0.2) * 5 - 1), hy = b.hips![1];
    const p: ActorPose = { ...sitting(tom, t), lean: 0.02, bend: 0.05 + 0.012 * Math.sin(t * 1.5), look: [mix(-0.35 + 0.3 * wander(t, 66, 0.15), 0.70, glance), 0.02 - 0.05 * glance, 0] };
    return blend(p, { ...p, rightHand: [-0.045, hy + 0.385, 0.155], leftHand: [0.045, hy + 0.385, 0.155], rightPoint: [0.8, 0.55, -0.05], leftPoint: [-0.8, 0.55, -0.05], rightPalm: [0, 0, -1], leftPalm: [0, 0, -1], rightGrip: 0.5, leftGrip: 0.5, rightElbow: [-1, -0.5, 0], leftElbow: [1, -0.5, 0], look: [0.05 + 0.05 * Math.sin(t * 5), -0.12, 0.05] }, tie);
  };
  const together = (t: number) => (chapter >= 3 ? ease(wander(t, 67, 0.13) * 3 - 0.9) * (1 - 0.6 * quiet) : 0);
  lena.sits = (t) => {
    const b = sitting(lena, t, {}, [TOP, 0.26]), hy = b.hips![1];
    if (chapter >= 3) { const p = talk({ ...b, lean: 0.13, look: [-0.78, 0.0, 0.10] }, t, 13, 0.8 * ease(wander(t, 63, 0.1) * 4)); return laughing({ ...p, rightHand: lena.own(HOLD.x + 0.02, HOLD.y + 0.022, HOLD.z), rightPoint: [-0.55, -0.05, 0.8], rightPalm: [0, -1, 0], rightGrip: 0.4 }, t, 13, together(t)); }
    const peek = ease(wander(t, 68, 0.16) * 5 - (chapter ? 0.2 : 1.8)), thumb = 0.006 * Math.sin(t * 9) * (wander(t, 69, 0.5) > 0 ? 1 : 0);
    return { ...b, lean: 0.10, look: [mix(-0.06, -0.72, peek), mix(0.36, 0.05, peek), 0.05], rightHand: [-0.06 + thumb, hy + 0.23, 0.33], rightPoint: [0.25, 0.75, 0.65], rightPalm: [0.35, 0.45, -0.8], rightGrip: 0.55, rightElbow: [-0.6, -1, 0] };
  };
  const dateFace = (me: Person): Face => (chapter >= 3 ? { smile: 0.6, laugh: 0.7 * together(now) } : me === tom ? (chapter === 2 ? { sad: 0.9 } : { smile: 0.25, sad: 0.25 }) : chapter === 1 ? { smile: 0.35 } : {});

  // ---------------------------------------------------------------- on their feet
  const free = (who: string) => busy.free(['lane'], who);
  /** From where he is to a spot, round the board table; z of the way across: near the window or on the far side. */
  const way = (a: Place, b: Place, far = false): [number, number][] => {
    const v: [number, number][] = [], lane = far ? 1.42 : -1.40, out = (p: Place): [number, number][] => (p.z < -1.75 ? [[p.x > 2.2 ? 2.38 : p.x, -1.72]] : []);
    v.push(...out(a)); if (a.x * b.x < 0) v.push([Math.sign(a.x) * 1.5, lane], [Math.sign(b.x) * 1.5, lane]); else if (Math.min(a.z, b.z) < -1.75 && Math.abs(a.z - b.z) > 1) v.push([Math.sign(b.x) * 1.95, -1.2]); v.push(...out(b).reverse()); return v;
  };
  const go = (me: Person, to: Place, o: { speed?: number; far?: boolean } = {}) => { const from = me.place; me.walk({ via: way(from, to, o.far), to, speed: o.speed ?? 0.9 }); };
  const SPOTS: Record<string, Place> = {
    offL: { x: -2.45, z: 0.12, yaw: 0 }, offR: { x: 2.45, z: 0.12, yaw: 0 }, // beside the players: neither of them sees this
    watchL: { x: -2.05, z: -1.74, yaw: Math.atan2(2.05, 1.74) }, watchFL: { x: -1.60, z: 1.12, yaw: Math.atan2(1.6, -1.12) }, watchFR: { x: 1.62, z: 1.10, yaw: Math.atan2(-1.62, -1.10) },
    juke: { x: -2.05, z: 1.85, yaw: Math.atan2(-0.83, 0.7) }, table2: { x: 0.92, z: -2.24, yaw: PI - 0.1 }, table1: { x: 2.46, z: -1.58, yaw: PI }, sleeper: { x: 1.28, z: -1.96, yaw: 2.32 },
  };
  const taken = new Map<string, Person>();
  const claimSpot = (me: Person, n: string) => { for (const [s, w] of taken) if (w === me) taken.delete(s); if (n) taken.set(n, me); };
  /** A person with nothing to do picks the next thing; only one of them crosses the floor at a time. */
  const roam = (me: Person, name: string, picks: () => { spot: string; far?: boolean; then(me: Person): void }[]) => {
    me.idle = () => {
      if (quiet > 0.5 || !free(name)) { me.loiter(1.2 + me.rnd()); return; }
      const all = picks().filter((p) => !taken.has(p.spot) || /^off/.test(p.spot)), p = all[Math.floor(me.rnd() * all.length)]; if (!p) { me.loiter(2); return; }
      busy.claim(name, ['lane']); claimSpot(me, p.spot); go(me, SPOTS[p.spot]!, { speed: name === 'ines' ? 1.15 : name === 'otis' ? 0.85 : 0.78, ...(p.far ? { far: true } : {}) }); me.next(() => busy.release(name)); p.then(me);
    };
  };
  const watching = (sec: number) => (me: Person) => { me.next(() => attend(me, BOARD, sec)); me.loiter(sec); };
  const resting = (a: number, b: number) => (me: Person) => { me.loiter(a + (b - a) * me.rnd()); };

  // a glass for the two who watch
  const mug = (me: Person, level: number): Drink => {
    const g = pints.take(level), hold: V3 = [-0.15 * me.size, me.hip + 0.22 * me.size, 0.27 * me.size], w = new THREE.Vector3();
    me.wear((p) => ({ ...p, rightHand: hold, rightPoint: [0.30, 0.05, 1], rightPalm: [1, 0, 0.15], rightGrip: 0.55, rightElbow: [-0.55, -1, -0.1] }), 0.01);
    const d = new Drink(me, g, () => w, 'right', 15); const c = d.place.bind(d);
    d.place = () => { if (sipping(d.u)) c(); else inHand(me.actor, 'R', g, 0.075); }; me.wear((p) => { const f = me.actor.root; w.set(hold[0] - 0.045, hold[1] - 0.07 + f.position.y, hold[2] + 0.015); w.y -= 0; const cs = Math.cos(f.rotation.y), sn = Math.sin(f.rotation.y), x = w.x, z = w.z; w.x = f.position.x + x * cs + z * sn; w.z = f.position.z - x * sn + z * cs; return p; }, 0.01);
    return d;
  };
  const mugs = { bert: mug(bert, 0.7), otis: mug(otis, 0.9) }; let bertFree = false, otisFree = false; // hands needed for something else

  // Ines's tray, three glasses on it
  const TRAY: ActorPose = { leftHand: [0.27, 1.10, 0.27], leftPoint: [-0.12, 0.05, 1], leftPalm: [0, 1, 0], leftGrip: 0.06, leftElbow: [0.55, -1, -0.15] };
  const trayGlass = [pints.take(0.9), pints.take(0.85), pints.take(0.05)], tower = Array.from({ length: 16 }, (_, i) => { const g = pints.take(0.72 + 0.16 * Math.sin(i * 2.7)); g.on = false; return g; }), five = Array.from({ length: 5 }, () => { const g = pints.take(0.95); g.on = false; return g; });
  let trayHeld = true, fiveLeft = false; ines.wear((p) => (trayHeld ? { ...p, ...TRAY } : p), 0.01); const trayAt = new THREE.Vector3();
  const serve = (glasses: Glass[], reach: V3) => (me: Person) => {
    let done = false;
    me.perform(3.2, (u, t) => { const r = during(u, 0.5, 2.7, 0.7); if (u > 1.7 && !done) { done = true; for (const g of glasses) if (g.level < 0.55) g.level = 0.95; } const b = standing(me, t); return { ...me.place, pose: { ...b, lean: 0.36 * r, look: [-0.1, 0.35 * r, 0], rightHand: mixV(b.rightHand!, reach, r), rightPoint: [0.1, -0.1, 1], rightPalm: [0.7, -0.6, 0], rightGrip: 0.45, hips: [0, b.hips![1], -0.09 * r] }, face: { smile: 0.5 * r } }; });
    me.wait(1.5 + me.rnd() * 2);
  };
  const clearFive = (me: Person) => { me.perform(3.6, (u, t) => { const r = during(u, 0.4, 3.2, 0.6), b = standing(me, t), n = Math.floor((u - 1) / 0.4); five.forEach((g, i) => { if (i <= n) g.on = false; }); return { ...me.place, pose: { ...b, lean: 0.32 * r, hips: [0, b.hips![1], -0.08 * r], look: [0, 0.42 * r, 0.1 * Math.sin(u * 3)], rightHand: mixV(b.rightHand!, [-0.10 + 0.05 * Math.sin(u * 7), 0.88, 0.45], r), rightPoint: [0.1, -0.3, 1], rightPalm: [0.5, -0.8, 0], rightGrip: 0.45 } }; }); me.next(() => { fiveLeft = false; }); };
  roam(ines, 'ines', () => fiveLeft ? [{ spot: 'sleeper', then: clearFive }] : [
    { spot: 'table2', then: serve([rolfPint, paulaPint], [-0.10, 0.90, 0.46]) }, { spot: 'table1', then: serve([tomPint, lenaPint], [-0.12, 0.90, 0.46]) },
    { spot: ines.place.x < 0 ? 'offR' : 'offL', then: resting(3, 8) }, { spot: ines.place.x < 0 ? 'offR' : 'offL', far: true, then: resting(3, 8) }, { spot: 'watchL', then: watching(5) }, { spot: 'watchFR', far: true, then: watching(5) },
  ]);
  const watcher = (long: number) => () => [{ spot: 'watchL', then: watching(long) }, { spot: 'watchFL', far: true, then: watching(long * 0.7) }, { spot: 'watchFR', far: true, then: watching(long * 0.7) }, { spot: 'offL', then: resting(6, 14) }, { spot: 'offR', then: resting(6, 14) }];
  roam(bert, 'bert', () => [...watcher(16)(), { spot: 'juke', far: true, then: (me: Person) => { me.loiter(14, (_u, t) => { const b = standing(me, t), s = Math.sin(t * 6.2); return { ...b, hips: [0.03 * Math.sin(t * 3.1), b.hips![1] - 0.012 * Math.abs(s), 0], look: [b.look![0] * 0.4, 0.12 + 0.05 * s, 0.06 * Math.sin(t * 3.1)] }; }); } }]);
  roam(otis, 'otis', watcher(22));

  // ---------------------------------------------------------------- the animals
  let dogTurn = 0, dogUp = 0; const dogLook = new THREE.Vector3(0, H(0.4), 1), dogHead = [0, 0.05], wag = { v: 0.2 };
  const posedog = (dt: number, t: number) => {
    const yaw = DOG.yaw + dogTurn, dx = dogLook.x - DOG.x, dz = dogLook.z - DOG.z, a = Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)), e = Math.atan2(dogLook.y - H(0.55), Math.hypot(dx, dz)), q = 1 - Math.exp(-dt * 6);
    dogHead[0]! += (Math.max(-1.5, Math.min(1.5, a)) - dogHead[0]!) * q; dogHead[1]! += (Math.max(-0.6, Math.min(0.5, e)) - dogHead[1]!) * q; const y = dogHead[0]!, p = dogHead[1]!, br = Math.sin(t * 2.6), up = dogUp;
    const pose: Record<string, Turn> = { root: [-0.20 * up, 0, 0], chest: [0.012 * br - 0.16 * up, 0.12 * y, 0], neck: [-0.22 * p - 0.34 * up, 0.38 * y, 0], head: [-0.55 * p + 0.45 * up, 0.42 * y, 0.10 * wander(t, 71, 0.2)], earL: [0, 0, 0.12 * Math.max(0, wander(t, 72, 0.7) - 0.6)], earR: [0, 0, -0.12 * Math.max(0, wander(t, 73, 0.7) - 0.6)], tail1: [0, 0.45 * wag.v * Math.sin(t * 11), 0], tail2: [0, 0.5 * wag.v * Math.sin(t * 11 - 0.7), 0], armL: [-0.5 * up, 0, 0], foreL: [0.7 * up, 0, 0], armR: [-0.4 * up, 0, 0], foreR: [0.6 * up, 0, 0] };
    dog.pose(pose, { drop: -0.02 * up, grounded: up < 0.02 }); dog.place(DOG.x, H(0), DOG.z, yaw);
  };
  const chain = { n: 0, s: 0, side: -1 as 1 | -1, on: false }; let plateFull = true;
  const catWay = rail([[-2.6, 0.45], [-2.25, -0.9], [-1.65, -1.55], [-0.6, -1.62], [0.5, -1.88], [1.35, -1.86], [2.0, -1.45], [2.45, -0.7], [2.6, 0.45], [2.6, 1.6]]), catShadow = k.shadow(), CP = new THREE.Vector3();
  const catAt = (s: number) => { const p = catWay.at(s); return chain.side < 0 ? p : { x: -p.x, z: -p.z, yaw: p.yaw + PI }; };
  const posecat = (s: number, moving: number, t: number, look: number) => {
    const p = catAt(s), q = trot(s / 0.40, moving, 0.42), l = 0.10; q['neck'] = [-0.10, look * 0.5, 0]; q['head'] = [-0.05, look * 0.6, 0]; q['tail1'] = [-0.25, 0.10 * Math.sin(t * 2.2), 0]; q['tail2'] = [-0.1, 0.18 * Math.sin(t * 2.2 - 0.6), 0]; q['tail3'] = [0.1, 0.2 * Math.sin(t * 2.2 - 1.2), 0]; q['tail4'] = [0.2, 0.2 * Math.sin(t * 2.2 - 1.8), 0]; delete q['footL']; delete q['footR'];
    cat.root.visible = true; cat.pose(q); cat.place(p.x, H(0), p.z, p.yaw); cat.relight(p.x, p.z); catShadow(p.x, p.z, 0.26, 0.52, p.yaw);
    cat.root.updateMatrixWorld(true); const m = cat.bones['head']!.getWorldPosition(CP); m.x += Math.sin(p.yaw) * 0.085; m.z += Math.cos(p.yaw) * 0.085; m.y -= 0.035; const mouthY = m.y;
    for (let i = 0; i < LINKS; i++) {
      if (i >= chain.n) { link(i + 1, null); continue; }
      const d = 0.115 * (i + 0.45) - l, c = catAt(s + 0.16 - d), side = 0.035 * Math.sin((s - d) * 9) * lin(i / 3), y = Math.max(H(0.018), mouthY - 0.03 - 0.075 * i * 1.0), prev = Math.max(H(0.018), mouthY - 0.03 - 0.075 * (i - 1)); link(i + 1, CP.set(c.x + Math.cos(c.yaw) * side, y, c.z - Math.sin(c.yaw) * side), c.yaw + 0.25 * Math.sin(i * 2.4), i ? -Math.atan2(prev - y, 0.115) : -0.7);
    }
  };
  const nocat = () => { cat.root.visible = false; catShadow(0, 0, 0, 0); for (let i = 1; i <= LINKS; i++) link(i, null); };

  // ================================================================ the jokes
  const watchAll = (at: () => THREE.Vector3, who: Person[], sec: number, late = 0.25) => who.forEach((p, i) => after(late + i * 0.17, () => attend(p, at(), sec)));
  const later: { at: number; fn: () => void }[] = []; const after = (sec: number, fn: () => void) => { later.push({ at: now + sec, fn }); };
  const act = (me: Person, dur: number, f: (u: number, t: number) => [ActorPose, Face?]) => me.perform(dur, (u, t) => { const [pose, face] = f(u, t); return { ...(me.seat ?? me.place), pose, ...(face ? { face } : {}) }; });
  /** Runs `begin` when it starts; everything after that happens in the people's own acts. */
  const scene = (g: Omit<Gag, 'play' | 'reset'> & { begin(): number; tick?(t: number): void; end?(): void }): Gag => {
    let on = false, base = g.duration; const { begin, tick, end, ...rest } = g;
    const gag: Gag = { ...rest, play(t) { if (!on) { on = true; gag.duration = begin() || base; } tick?.(t); }, reset() { on = false; end?.(); } }; return gag;
  };

  // ---- the first date, one chapter each time
  const elbow = (me: Person, u: number, t: number, slip: number, cheek: number): ActorPose => { // the easy lean: elbow on the table, chin on the fist
    const b = me.sits(t), hy = b.hips![1], in_ = during(u, 0.6, 99, 0.8), s = me === tom ? 1 : -1, near: 'left' | 'right' = me === tom ? 'left' : 'right';
    const p: ActorPose = { ...sitting(me, t, {}, [TOP, 0.24]), lean: 0.20, bend: 0.30, tip: 0.03 * s, look: [0.62 * s, 0.0, 0.14 * s], [`${near}Hand`]: [s * 0.10, hy + 0.42, 0.40], [`${near}Point`]: [-s * 0.4, 0.8, -0.3], [`${near}Palm`]: [-s * 0.4, 0, -1], [`${near}Grip`]: 0.8, [`${near}Elbow`]: [s * 0.5, -1, 0.45] };
    if (slip > 0) { p.lean = 0.20 + 0.26 * slip; p.bend = 0.30 + 0.18 * slip; p.tip = s * (0.03 + 0.16 * slip); p.look = [0.62 * s * (1 - slip) , 0.35 * slip, 0]; const h = p[`${near}Hand`]!; p[`${near}Hand`] = [h[0] + s * 0.13 * slip, h[1] - 0.44 * slip, h[2] + 0.03 * slip]; }
    void cheek; return blend(b, p, in_);
  };
  const date: Gag = scene({
    id: 'first-date', duration: 12, side: -1, cues: ['win'], uses: ['tom', 'lena', 'lane'], ready: () => now - chapterAt > 35 && tom.free && (lena.free || away) && ines.free && (!(chapter === 1 || chapter === 2) || !taken.has('table1')),
    begin() {
      chapterAt = now; const ch = chapter;
      if (ch === 0) { // smooth
        act(tom, 10.2, (u, t) => { const slip = track(u, [[3.3, 0], [3.52, 1, easeIn], [3.95, 1], [4.45, 0, easeOut]]), hair = during(u, 5.0, 6.6, 0.4), stiff = ease((u - 4.2) / 0.4), hy = 0.55; let p = elbow(tom, u, t, slip, 0); const b = tom.sits(t); if (stiff) p = blend(p, { ...sitting(tom, t), lean: -0.05, bend: 0.0, look: [track(u, [[4.6, 0], [5.0, -0.8], [8.2, -0.7], [9.2, 0.3]]), track(u, [[4.4, 0], [5, -0.35], [8.0, -0.25], [9, 0.1]]), 0] }, stiff); if (hair) p = blend(p, { ...p, leftHand: [0.09, hy + 0.66, 0.10 - 0.10 * lin((u - 5.3) / 1)], leftPoint: [-0.5, 0.75, -0.4], leftPalm: [-0.6, -0.5, -0.4], leftElbow: [1, 0.1, 0.3] }, hair); return [blend(p, b, ease((u - 9.4) / 0.8)), { smile: 0.8 * during(u, 1.2, 3.3), oh: during(u, 3.35, 4.7, 0.12), sad: 0.7 * during(u, 4.8, 10) }]; });
        act(lena, 10.2, (u, t) => { const b = lena.sits(t), look = during(u, 1.7, 7.4, 0.35), hide = during(u, 4.7, 7.6, 0.45), hy = b.hips![1]; let p = { ...b, look: blend({ look: b.look! }, { look: [-0.75, 0.05 + 0.16 * during(u, 3.4, 4.2, 0.15), 0] }, look).look! } as ActorPose; p = blend(p, { ...p, leftHand: [0.05, hy + 0.56, 0.27], leftPoint: [-0.75, 0.6, -0.1], leftPalm: [0, 0, -1], leftGrip: 0.25, leftElbow: [0.8, -0.8, 0.1] }, hide); return [laughing(p, t, 13, 0.45 * hide), { oh: 0.7 * during(u, 3.45, 4.5, 0.12), smile: 0.8 * during(u, 4.4, 10.2, 0.4) }]; });
        after(10.2, () => { chapter = 1; }); return 10.4;
      }
      if (ch === 1) { // the big story
        const hit = 4.05; tomPint.level = Math.max(tomPint.level, 0.6); lenaPint.level = 0.92;
        act(tom, 11.5, (u, t) => { const b = sitting(tom, t, { lean: 0.10 }, [TOP, 0.24]), tellK = during(u, 0.2, 3.9, 0.5), sweep = track(u, [[3.2, 0], [3.7, 1], [4.05, 2, easeIn], [4.4, 2.2], [4.9, 2.2]]), hy = b.hips![1]; let p = talk({ ...b, look: [0.7, 0, 0] }, t, 11, 1.25 * tellK); const wing: V3 = sweep < 1 ? [0.18, hy + 0.48, 0.30] : [0.18 + 0.30 * (sweep - 1), hy + 0.48 - 0.22 * (sweep - 1), 0.36 + 0.10 * (sweep - 1)]; p = blend(p, { ...p, leftHand: wing, leftPoint: [0.8, 0.1, 0.5], leftPalm: [0, 0, 1], leftGrip: 0.1, look: [0.5, -0.05, 0] }, during(u, 3.1, 5.0, 0.35)); const hands = during(u, 5.0, 9.4, 0.4); p = blend(p, { ...p, leftHand: [0.10, hy + 0.62, 0.15], rightHand: [-0.10, hy + 0.62, 0.15], leftPoint: [-0.3, 0.9, -0.2], rightPoint: [0.3, 0.9, -0.2], leftPalm: [-0.7, 0, -0.5], rightPalm: [0.7, 0, -0.5], leftGrip: 0.25, rightGrip: 0.25, leftElbow: [1, -0.4, 0.2], rightElbow: [-1, -0.4, 0.2], lean: 0.0, look: [track(u, [[5, 0.7], [7.2, 0.8], [8.6, -0.2], [9.4, -0.9]]), track(u, [[5, 0.1], [6, -0.12], [9, -0.05]]), 0] }, hands); return [p, { ...mouth(t, 11, tellK), smile: 0.6 * tellK, oh: during(u, 4.1, 8, 0.12), sad: during(u, 7.5, 11.5, 0.8) }]; });
        const fallen = new THREE.Vector3(2.66, H(TOP), -2.23);
        drinks.lena.place = () => { const s = tick0(hit); if (s < 0) { lenaPint.at(fallen.x, fallen.y, fallen.z); return; } const a = Math.min(1, s / 0.22); lenaPint.level = Math.max(0, 0.92 * (1 - s / 0.5)); lenaPint.position.set(fallen.x + 0.10 * a, H(TOP) + 0.036 * a, fallen.z - 0.02 * a); lenaPint.rotation.set(0, 0.55 - 0.7 * lin((s - 0.2) / 1.6), -PI / 2 * easeBack(a, 0.6), 'YXZ'); };
        const t0 = now; function tick0(at: number) { return now - t0 - at; }
        act(lena, hit + 0.12, (_u, t) => { const b = lena.sits(t); return [listen({ ...b, look: [-0.7, 0.05, 0.05] }, t, 13), { smile: 0.4 }]; });
        away = true; lena.rise(); const wet = (u: number): ActorPose => ({ leftHand: [0.36, lena.hip + 0.10, 0.18], rightHand: [-0.36, lena.hip + 0.10, 0.18], leftPoint: [0.7, 0.1, 0.6], rightPoint: [-0.7, 0.1, 0.6], leftPalm: [0, -0.3, 1], rightPalm: [0, -0.3, 1], leftGrip: 0.08, rightGrip: 0.08, leftElbow: [1, -0.5, -0.3], rightElbow: [-1, -0.5, -0.3], look: [track(u, [[0, 0], [1.6, 0], [2.0, -0.95]]), track(u, [[0, 0.62], [1.6, 0.62], [2.0, 0.02]]), 0] });
        act(lena, 3.6, (u, t) => [{ ...standing(lena, t), ...wet(u), shrug: 0.5 * during(u, 0, 1.2) }, { oh: during(u, 0, 1.6), sad: 0.8 * during(u, 1.7, 3.6) }]);
        lena.walk({ via: [[3.00, -1.60], [2.50, -0.95]], to: { x: 2.72, z: 0.35, yaw: 0 }, speed: 1.15 });
        after(hit + 7, () => { chapter = 2; }); bus.emit('noise', { x: 2.6, y: H(TOP), z: -2.2, loud: 0.3 }); for (const p of [rolf, paula]) after(hit + 0.4, () => attend(p, head(lena), 4)); return 15;
      }
      if (ch === 2) { // he practises on the empty chair; she has come back
        lena.stop(); lena.seat = null; lena.place = { x: 2.72, z: 0.35, yaw: PI };
        const see = 9.2; tom.look(null);
        act(tom, see, (u, t) => { const b = sitting(tom, t, { lean: 0.16 }, [TOP, 0.24]), p = talk({ ...b, look: [0.85, 0.03, 0] }, t + 40, 11, 1.1 * during(u, 0.5, 8.6, 0.6)), heart = during(u, 1.8, 4.2, 0.5), beg = during(u, 4.8, 8.4, 0.5), hy = b.hips![1], bob = 0.03 * Math.sin(u * 5.2), q = blend(p, { ...p, leftHand: [0.20, hy + 0.27 + bob, 0.40], rightHand: [-0.17, hy + 0.27 - bob, 0.40], leftPoint: [0.1, 0.2, 1], rightPoint: [0.1, 0.2, 1], leftPalm: [-0.3, 1, -0.1], rightPalm: [0.3, 1, -0.1], leftGrip: 0.12, rightGrip: 0.12, look: [0.85, 0.02 + 0.08 * Math.sin(u * 3.1), 0.12] }, beg); return [blend(q, { ...p, rightHand: [0.02, hy + 0.27, 0.20], rightPoint: [0.85, 0.35, 0], rightPalm: [0, 0, -1], rightGrip: 0.1, look: [0.85, 0.1 - 0.35 * during(u, 2.6, 3.8), 0.15] }, heart), { ...mouth(t + 40, 11, 1), sad: 0.7 }]; });
        act(tom, 5.2, (u, t) => { const b = sitting(tom, t, {}, [TOP, 0.24]), jolt = during(u, 0, 1.0, 0.12); return [{ ...b, shrug: 0.9 * jolt, lean: b.lean! - 0.14 * jolt, look: [track(u, [[0, 0.5], [0.25, 0.30], [3.6, 0.45], [4.6, 0.8]]), track(u, [[0, 0], [0.25, -0.32], [3.6, -0.30], [4.6, 0]]), 0] }, { oh: jolt, smile: 0.7 * ease((u - 1.6) / 1.2), sad: 0.8 * during(u, 0.7, 2.2) }]; });
        lena.walk({ via: [[2.50, -0.85], [2.98, -1.30]], to: { x: 3.03, z: -1.82, yaw: PI + 0.35 }, speed: 0.95 }); const cross = ({ leftHand: [-0.09, lena.hip + 0.24, 0.20], rightHand: [0.09, lena.hip + 0.20, 0.23], leftPoint: [-0.9, 0.1, 0.25], rightPoint: [0.9, 0.05, 0.25], leftPalm: [0, -0.2, -1], rightPalm: [0, -0.2, -1], leftGrip: 0.3, rightGrip: 0.3, leftElbow: [0.8, -1, 0.1], rightElbow: [-0.8, -1, 0.1] }) as ActorPose;
        lena.wait(Math.max(0.5, see - 5.2 + 1.6), (u, t) => ({ ...standing(lena, t), ...cross, look: [-0.45, 0.28, 0.18 * during(u, 1, 9)] }), (u) => ({ smile: 0.7 * ease((u - 1.4) / 1) }));
        lena.walk({ to: { x: 3.03, z: -2.21, yaw: LENA.yaw }, speed: 0.6 }); lena.sit(LENA); lena.next(() => { away = false; chapter = 3; chapterAt = now; tom.settle(); lena.settle(); lenaPint.level = 0.95; tomPint.level = 0.95; drinks.lena.place = Drink.prototype.place.bind(drinks.lena); }); return 21;
      }
      if (ch === 3) { // once more, and this time she joins in
        act(tom, 9.6, (u, t) => { const feel = during(u, 0.3, 1.5, 0.35), p = elbow(tom, u - 1.2, t, 0, 0), l = during(u, 5.1, 9.4, 0.4); return [laughing(blend(p, { ...p, look: [0.25, 0.45, 0] }, feel), t, 11, l), { smile: 0.7 * during(u, 1.4, 5.0), oh: 0.5 * during(u, 4.4, 5.1, 0.12), laugh: l }]; });
        act(lena, 9.6, (u, t) => { const slip = track(u, [[4.25, 0], [4.46, 1, easeIn], [4.8, 1], [5.3, 0, easeOut]]), l = during(u, 4.95, 9.4, 0.4); return [laughing(elbow(lena, u - 2.6, t, slip, 0), t, 13, l), { smile: 0.8 * during(u, 0.8, 4.2), oh: during(u, 4.3, 4.95, 0.12), laugh: l }]; });
        after(9.6, () => { chapter = 4; }); return 9.8;
      }
      // cheers
      tomPint.level = Math.max(tomPint.level, 0.7); lenaPint.level = Math.max(lenaPint.level, 0.7); drinks.tom.u = drinks.lena.u = -1;
      const meet = new THREE.Vector3(2.60, H(1.06), -2.23), clink = (me: Person, s: 'left' | 'right', side: number, d: Drink) => {
        const base = me.sits, normal = Drink.prototype.place.bind(d); let v = 0; d.place = () => { if (v > 0.55 && v < 3.3) inHand(me.actor, s === 'left' ? 'L' : 'R', d.glass, 0.075); else normal(); };
        act(me, 3.9, (u, t) => { v = u; const b = base(t), rest = me.own(...(d.rest().toArray() as V3)), m = me.own(meet.x + side * 0.055, meet.y - 0.0, meet.z), q = track(u, [[0.6, 0], [1.5, 0.85], [1.75, 1, easeIn], [2.0, 0.86, easeOut], [2.5, 0.86], [3.3, 0]]), r = during(u, 0, 3.8, 0.55); const at: V3 = [0, 1, 2].map((i) => mix(rest[i]! + (i === 1 ? 0.07 : i === 0 ? (s === 'left' ? 0.045 : -0.045) : -0.015), m[i]!, q)) as V3; return [blend(b, { ...b, [`${s}Hand`]: at, [`${s}Point`]: [s === 'left' ? -0.3 : 0.3, 0.05, 1], [`${s}Palm`]: [s === 'left' ? -1 : 1, 0, 0.1], [`${s}Grip`]: 0.55, look: [me === tom ? 0.7 : -0.75, 0, 0] } as ActorPose, r), { smile: 0.9 }]; });
        me.next(() => { d.place = normal; d.start(); });
      };
      clink(tom, 'right', -1, drinks.tom); clink(lena, 'left', 1, drinks.lena); return 9;
    },
  });

  // ---- the driest man in town and the loudest laugh
  const slap: Gag = scene({
    id: 'table-slap', duration: 10.5, side: -1, cues: ['miss', 'twenty'], uses: ['rolf', 'paula'], ready: () => rolf.free && paula.free && drinks.rolf.u < 0 && drinks.paula.u < 0,
    begin() {
      rolf.look(null); paula.look(null); rolfPint.level = Math.max(rolfPint.level, 0.6); const hits = [3.7, 4.6, 5.5], edge = 6.02, t0 = now, start = rolfRest.clone(), normal = Drink.prototype.place, dR = drinks.rolf, dP = drinks.paula;
      const hop = (s: number) => (s > 0 && s < 0.2 ? ballistic(s, 0.98) : 0), hopped = (u: number) => hits.reduce((a, h) => a + lin((u - h) / 0.2), 0);
      dR.place = () => { const u = now - t0, n = hopped(u), jump = Math.max(0, ...hits.map((h) => hop(u - h))); if (u > 6.35) { inHand(rolf.actor, 'R', rolfPint, 0.075, 0.6 * during(u, 8.0, 9.2, 0.4)); return; } const x = start.x - 0.052 * n, over = Math.max(0, u - edge); rolfPint.position.set(x - 0.10 * over, H(TOP) + jump - 4.9 * over * over, start.z + 0.035 * n + 0.05 * over); rolfPint.rotation.set(0.35 * over, 0, 0.5 * over + (u > 5.7 && u < edge ? 0.10 * Math.sin((u - 5.7) * 14) : 0)); };
      dP.place = () => { normal.call(dP); const u = now - t0; paulaPint.position.y += Math.max(0, ...hits.map((h) => hop(u - h - 0.02))) * 0.7; };
      act(rolf, 10.4, (u, t) => { const b = sitting(rolf, t, { lean: 0.02, bend: 0.10 }, [TOP, 0.25]), hy = b.hips![1], one = during(u, 0.4, 2.0, 0.4), get = track(u, [[5.75, 0], [6.18, 1, easeOut], [6.5, 1], [7.5, 0.0]]), have = ease((u - 5.75) / 0.4) * (1 - ease((u - 9.6) / 0.7)), up = during(u, 7.0, 9.8, 0.8); let p: ActorPose = { ...b, look: [track(u, [[0, 0.6], [2.2, 0.6], [2.8, 0.15], [6.4, 0.15], [7.4, 0.1]]), 0.05, 0] }; p = blend(p, { ...p, leftHand: [0.16, hy + 0.34, 0.34], leftPoint: [0, 1, 0.2], leftPalm: [-0.3, 0, 1], leftGrip: 0.55 }, one);
        const low: V3 = [-0.30, 0.52, 0.33], mid: V3 = [-0.17, hy + 0.32, 0.33], sipAt: V3 = [-0.055, hy + 0.55, 0.26]; return [blend(p, { ...p, rightHand: mixV(mixV(mid, low, get), sipAt, up), rightPoint: [0.25, 0.1, 1], rightPalm: [1, 0, 0.1], rightGrip: 0.55, rightElbow: [-0.8, -0.8, 0] }, have), { oh: 0.3 * one * Math.abs(Math.sin(u * 9)), smile: 0.35 * ease((u - 8.6) / 1) }]; });
      act(paula, 10.4, (u, t) => { const b = sitting(paula, t, {}, [TOP, 0.25]), hy = b.hips![1], build = ease((u - 2.6) / 0.9), l = build * (1 - ease((u - 7.4) / 2.6)); let p: ActorPose = { ...b, look: [-0.62, 0.02, 0] }; p = laughing(p, t, 19, 1.15 * l); const arm = during(u, 3.0, 6.0, 0.35), up = hits.reduce((a, h) => Math.max(a, during(u, h - 0.62, h + 0.02, 0.28)), 0), down = hits.reduce((a, h) => Math.max(a, 1 - Math.min(1, Math.abs(u - h) / 0.1)), 0); p = blend(p, { ...p, leftHand: [0.17, mix(TOP + 0.06, hy + 0.42, up * (1 - down)), 0.40], leftPoint: [-0.25, 0.25 * up, 1], leftPalm: [0, -1, 0], leftGrip: 0.05, leftElbow: [0.8, -0.6, 0] }, arm); const wipe = during(u, 7.6, 9.6, 0.4); return [blend(p, { ...p, rightHand: [-0.05, hy + 0.60, 0.17], rightPoint: [0.6, 0.7, -0.2], rightPalm: [0, 0, -1], rightGrip: 0.4, rightElbow: [-0.8, -0.8, 0.2] }, wipe), { laugh: l, smile: 0.8 * ease((u - 2.4) / 0.5) }]; });
      for (const h of hits) after(h, () => bus.emit('noise', { x: T2.x, y: H(TOP), z: T2.z, loud: 0.45 })); after(4.2, () => attend(tom, head(paula), 2.4)); return 10.5;
    },
    end() { drinks.rolf.place = Drink.prototype.place.bind(drinks.rolf); drinks.paula.place = Drink.prototype.place.bind(drinks.paula); },
  });

  // ---- who took the sausage
  let thefts = 0; const jaw = new THREE.Vector3();
  const thief: Gag = scene({
    id: 'sausage-thief', duration: 13, side: -1, cues: ['miss'], uses: ['rolf', 'paula', 'dog'], ready: () => rolf.free && paula.free && drinks.rolf.u < 0 && drinks.paula.u < 0,
    begin() {
      const twist = thefts++ % 2 === 1; plateFull = true; rolf.look(null); paula.look(null); const you = new THREE.Vector3(0.1, H(1.2), 1), plateAt = PLATE.clone();
      // first time the dog; second time Rolf never takes his eyes off the dog, and it is Paula
      act(rolf, 12.8, (u, t) => { const b = sitting(rolf, t, {}, [TOP, 0.25]), f = { ...rolf.seat!, pose: b } as Frame, P = rolf.toward(plateAt, f, b), Dg = rolf.toward(new THREE.Vector3(DOG.x, H(0.62), DOG.z), f, b), Pa = rolf.toward(head(paula), f, b), yo: V3 = [-0.3, 0, 0]; let look: V3;
        if (!twist) look = u < 5.0 ? Pa : u < 7.4 ? P : u < 9.4 ? Dg : u < 11.4 ? Pa : yo; else look = u < 1.2 ? P : u < 8.2 ? Dg : u < 10.0 ? P : Dg;
        gazeR = gazeR.map((v, i) => v + (look[i]! - v) * 0.12) as V3; let p: ActorPose = { ...b, look: gazeR }; if (!twist) p = blend(p, talk(p, t, 17, 0.9), during(u, 0, 4.8, 0.5)); else p = { ...p, lean: 0.24, leftHand: [0.10, TOP + 0.05, 0.50], leftPoint: [-0.95, 0, 0.3] }; const q = during(u, twist ? 8.6 : 5.6, twist ? 12.4 : 7.6, 0.5), hy = b.hips![1]; return [blend(p, { ...p, rightHand: [-0.26, hy + 0.26, 0.36], rightPoint: [-0.5, 0.2, 0.9], rightPalm: [0.1, 1, 0], rightGrip: 0.12, shrug: 0.4 }, q), { oh: 0.5 * during(u, twist ? 8.6 : 5.6, 12, 0.4), sad: 0.5 * q }]; });
      act(paula, 12.8, (u, t) => { const b = sitting(paula, t, { look: [-0.6, 0.05, 0] }, [TOP, 0.25]), hy = b.hips![1]; if (!twist) { const no = during(u, 9.6, 11.8, 0.3); return [{ ...listen(b, t, 19), ...(no ? blend(b, { ...b, leftHand: [0.28, hy + 0.30, 0.30], rightHand: [-0.28, hy + 0.30, 0.30], leftPalm: [0, 0.6, 1], rightPalm: [0, 0.6, 1], leftPoint: [0.4, 1, 0.4], rightPoint: [-0.4, 1, 0.4], leftGrip: 0.08, rightGrip: 0.08, shrug: 0.6 }, no) : {}) }, { oh: 0.4 * no, smile: 0.4 * during(u, 0, 5) }]; }
        const at = paula.own(PLATE.x, PLATE.y + 0.05, PLATE.z), m: V3 = [0.0, hy + 0.54, 0.20], g = track(u, [[2.4, 0], [3.6, 1], [4.0, 1], [5.0, 2], [6.4, 2], [7.2, 3]]), arm = during(u, 2.0, 7.4, 0.5), to = g <= 1 ? mixV(b.rightHand!, at, g) : mixV(at, m, Math.min(1, g - 1)); const munch = during(u, 5.0, 11.6, 0.3); return [blend({ ...b, look: [track(u, [[0, -0.6], [2, -0.6], [2.4, -0.1], [3.8, -0.1], [4.6, 0.3], [8.0, 0.5], [9.4, 0.6]]), track(u, [[2, 0.05], [2.6, 0.35], [4, 0.35], [5, 0]]), 0] }, { ...b, look: [track(u, [[2, -0.6], [2.4, -0.1], [3.8, -0.1], [4.6, 0.3]]), track(u, [[2, 0.05], [2.6, 0.35], [4, 0.35], [5, 0]]), 0], rightHand: to, rightPoint: g > 1 ? [0.5, 0.75, -0.2] : [0.1, -0.5, 1], rightPalm: g > 1 ? [0, 0, -1] : [0, -1, 0], rightGrip: 0.6 }, arm), { oh: 0.28 * munch * Math.abs(Math.sin(u * 7)), smile: 0.5 * munch }]; });
      const t0 = now; stealTick = () => { const u = now - t0; if (!twist) {
        dogTurn = (PI + 0.05 - DOG.yaw) * (track(u, [[0.6, 0], [1.7, 1], [4.4, 1], [5.3, 0]])); dogUp = track(u, [[2.0, 0], [2.7, 0.75], [3.1, 1], [3.6, 0.6], [4.2, 0]]); dogLook.copy(u < 0.6 ? you : u < 3.5 ? plateAt : u < 7.2 ? you : u < 9.6 ? new THREE.Vector3(-1.5, H(2.2), 0.4) : you); wag.v = u < 3 ? 0.5 : 0.05; const s = dog.bones['jaw']; dog.root.updateMatrixWorld(true); s?.getWorldPosition(jaw); const y = dog.root.rotation.y + dogHead[0]! * 0.8;
        if (u < 3.05) link(0, plateAt, 0.7); else if (u < 6.6) link(0, jaw.add(new THREE.Vector3(Math.sin(y) * 0.06, -0.012, Math.cos(y) * 0.06)), y + PI / 2); else link(0, null); plateFull = u < 3.05;
      } else { dogLook.copy(u < 8.8 ? head(rolf) : u < 11 ? head(paula) : you); wag.v = u > 9 ? 0.2 : 0.02; if (u < 3.8) link(0, plateAt, 0.7); else if (u < 5.9) { paula.actor.world('finger2-3_R', jaw); link(0, jaw, 0.4, 0.3); } else link(0, null); plateFull = u < 3.8; } };
      return 13;
    },
    end() { stealTick = null; dogTurn = dogUp = 0; after(9, () => { plateFull = true; }); },
  });
  let gazeR: V3 = [0.5, 0, 0], stealTick: (() => void) | null = null;

  // ---- the cat's shopping gets longer
  let hauls = 0;
  const heist = (side: 1 | -1): Gag => {
    let stop = 0; const reach = catWay.length;
    return { id: side < 0 ? 'cat-sausages' : 'cat-sausages-far', duration: 16, side, cues: ['twenty', 'win'], uses: ['cat', 'lane', ...(side < 0 ? ['dog'] : [])], ready: () => !chain.on,
      play(t) {
        if (!chain.on) { chain.on = true; chain.side = side; chain.n = [1, 4, 9, 17][Math.min(3, hauls)]!; hauls = (hauls + 1) % 5; stop = catWay.length * 0.60; if (side < 0) watchAll(() => cat.root.position.clone(), [rolf, paula, ines, otis, bert], 7, 5.5); }
        const s = track(t, [[0, 0], [7.4, stop, (x) => x], [9.2, stop], [16, reach + 0.1, (x) => x]]), moving = t > 0.05 && (t < 7.4 || t > 9.2) ? Math.min(1, Math.abs(t - 8.3) * 2.5 - 1.6) : 0; posecat(s, lin(moving), t, 1.0 * during(t, 7.6, 9.0, 0.3)); if (side < 0) { dogLook.copy(cat.root.position); dogLook.y = H(0.25); }
      }, reset() { chain.on = false; nocat(); } };
  };

  // ---- the impossible tray
  let level = 0; const TIERS = [[7], [7, 3], [7, 3, 1, 1], [7, 3, 1, 1, 1, 1, 1]], LOOSE = { x: 1.72, z: -1.40 };
  const towerUp = (n: number) => { let i = 0; tower.forEach((g) => { g.on = false; }); (TIERS[n] ?? []).forEach((c, tier) => { for (let j = 0; j < c; j++) { const g = tower[i++]!, a = (j / Math.max(1, c === 7 ? 6 : c)) * PI * 2 + tier, r = c === 7 ? (j === 6 ? 0 : 0.086) : c === 3 ? 0.050 : 0; g.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: tier * 0.148 }; g.on = true; } }); };
  let towered = false, high = 0;
  const impossible: Gag = scene({
    id: 'impossible-tray', duration: 20, side: -1, cues: ['twenty'], uses: ['ines', 'lane'], ready: () => ines.free && Math.abs(ines.place.x) > 2.2 && ines.place.z > -0.5,
    begin() {
      const n = level, crash = n === 3; level = (level + 1) % 4; const dir = ines.place.x < 0 ? 1 : -1, end = SPOTS[dir > 0 ? 'offR' : 'offL']!, mid: Place = { x: dir > 0 ? 1.40 : -1.75, z: -1.62, yaw: dir > 0 ? -0.25 : 0.35 }; claimSpot(ines, '');
      ines.wait(1.1, (u, t) => { high = ease(u / 0.8); return standing(ines, t); }); ines.next(() => { towerUp(n); towered = true; for (const g of trayGlass) g.on = false; });
      const w1 = planWalk({ from: ines.place, via: [[-dir * 1.6, -1.30]], to: mid, speed: 0.95 }); ines.walk({ via: [[-dir * 1.6, -1.30]], to: mid, speed: 0.95 });
      const s0 = 1.1 + w1.duration; ines.perform(4.6, (u, t) => { const b = standing(ines, t), a = track(u, [[0.4, 0], [1.0, 0.45], [1.3, 0.35], [2.0, 1], [2.9, 1], [3.3, 0]]), nose = during(u, 1.9, 3.4, 0.35); const p: ActorPose = { ...b, look: [0.1, 0.05 - 0.55 * a, 0.05], bend: 0.04 - 0.14 * a, shrug: 0.5 * a }; return { ...mid, pose: blend(p, { ...p, rightHand: [-0.02, ines.hip + 0.60, 0.17], rightPoint: [0.8, 0.5, -0.1], rightPalm: [0, 0, -1], rightGrip: 0.5, rightElbow: [-0.8, -0.8, 0.2] }, nose), face: { oh: 0.9 * a, blink: a, smile: 0.7 * ease((u - 3.5) / 0.5) } }; });
      const fans = [rolf, paula, tom, otis, bert].filter((p) => p !== tom || chapter !== 2); after(s0 - 1.6, () => { for (const p of fans) attend(p, head(ines).add(new THREE.Vector3(0, 0.5, 0)), 6.5); });
      const w2 = planWalk({ from: mid, via: [[dir * 1.7, -1.25]], to: end, speed: 1.1 }); ines.walk({ via: [[dir * 1.7, -1.25]], to: end, speed: 1.1 }); let T = s0 + 4.6 + w2.duration;
      ines.next(() => { towered = false; high = 0; for (const g of tower) g.on = false; for (const g of trayGlass) g.on = !crash; trayHeld = !crash; });
      if (crash) { // it was going so well. The tray comes back by itself, rolling on its rim; then she does
        after(T, () => { loose = { t0: now + 0.7, dir }; bus.emit('noise', { x: dir * 2.6, y: H(0.1), z: 0.1, loud: 1 }); for (const p of fans) { p.react('miss', 0.05 + 0.12 * p.rnd()); attend(p, new THREE.Vector3(dir * 2.2, H(0.4), -0.6), 6); } });
        const by: Place = { x: dir * (LOOSE.x + 0.20), z: LOOSE.z + 0.40, yaw: Math.atan2(-dir * 0.20, -0.40) }, out = planWalk({ from: end, to: by, speed: 0.75 }), back = planWalk({ from: by, to: end, speed: 0.8 });
        ines.wait(6.2); ines.walk({ to: by, speed: 0.75 }); T += 6.2 + out.duration;
        ines.perform(4.2, (u, t) => { const b = standing(ines, t), d = track(u, [[0.1, 0], [1.0, 1], [1.35, 1], [2.3, 0]]), h = b.hips![1]; if (u > 1.15) loose = null; return { ...by, pose: { ...b, hips: [0, h - 0.30 * d, -0.16 * d], lean: 1.05 * d, bend: 0.05 + 0.35 * d, look: [track(u, [[2.3, 0], [2.7, -0.9], [3.2, -0.9], [3.5, 0.5]]), 0.1 - 0.4 * d, 0], leftHand: mixV([0.27, 1.10, 0.27], [0.07, 0.10, 0.44], d), leftPoint: [-0.1, -0.7 * d, 1], leftPalm: [0, 1 - 1.6 * d, -d], leftGrip: 0.3, leftKnee: [0.35, 0, 1], shrug: 0.7 * during(u, 2.6, 3.9, 0.3) }, face: { sad: 0.4 * during(u, 0, 2.4), smile: ease((u - 2.6) / 0.4) } }; });
        ines.next(() => { trayHeld = true; }); after(T + 2.8, () => { for (const p of fans) p.react('twenty', 0.1 + 0.4 * p.rnd()); }); T += 4.2 + back.duration; ines.walk({ to: end, speed: 0.8 }); ines.next(() => { loose = null; for (const g of trayGlass) g.on = true; });
      }
      return T + 0.4;
    },
  });
  let loose: { t0: number; dir: number } | null = null; const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0), ZV = new THREE.Vector3(0, 0, 1);
  /** On its rim across the floor, then round and round, faster and flatter, like a dropped coin. */
  const rollTray = (u: number, dir: number) => {
    const go = 1 - (1 - lin(u / 2.4)) ** 2, x0 = 2.55, z0 = 0.15, x = dir * mix(x0, LOOSE.x, go), z = mix(z0, LOOSE.z, go), L = Math.hypot(x0 - LOOSE.x, z0 - LOOSE.z), yaw = Math.atan2(dir * (LOOSE.x - x0), LOOSE.z - z0), v = lin((u - 2.2) / 2.1), tilt = PI / 2 * (1 - v) ** 0.8 - 0.10 * Math.sin(u * 5) * (1 - v) * lin(u), az = yaw + 9 * v + 30 * v ** 3;
    tray.quaternion.setFromAxisAngle(UPV, az).multiply(QA.setFromAxisAngle(ZV, tilt)).multiply(QB.setFromAxisAngle(UPV, -(az - yaw) * 0.9 - (go * L) / 0.18)); tray.position.set(x, H(0.004) + 0.18 * Math.sin(Math.max(0, tilt)), z);
  };
  // at shoulder height, the other hand behind her back, not a care in the world
  ines.wear((p) => (high > 0 ? blend({ ...p, leftHand: p.leftHand ?? TRAY.leftHand! }, { ...p, leftHand: [0.33, 1.27, 0.15], leftPoint: [0.75, 0.05, 0.6], leftPalm: [0, 1, 0], leftGrip: 0.05, leftElbow: [0.35, -1, 0.2], ...(p.rightGrip === 0.35 ? { rightHand: [-0.02, ines.hip + 0.08, -0.125], rightPoint: [1, 0.15, 0.05], rightPalm: [0, 0, -1], rightElbow: [-1, -0.5, -0.4] } : {}), look: [p.look?.[0] ?? 0, (p.look?.[1] ?? 0) - 0.10, 0] } as ActorPose, high) : p), 0.01);
  const setTray = (t: number) => {
    if (loose) { tray.visible = now >= loose.t0; rollTray(Math.max(0, now - loose.t0), loose.dir); return; } tray.visible = true;
    const a = ines.actor.world('finger3-1_L', trayAt), y = ines.actor.root.rotation.y; a.y += 0.028; a.x += Math.sin(y) * 0.02; a.z += Math.cos(y) * 0.02; const w = towered ? 1 : 0.4, tx = 0.020 * w * wander(t, 81, 0.9), tz = 0.020 * w * wander(t, 82, 0.8); tray.position.copy(a); tray.rotation.set(tx, y, tz, 'YXZ');
    trayGlass.forEach((g, i) => { const q = i * 2.1 + y; g.at(a.x + Math.cos(q) * 0.09, a.y + 0.004, a.z + Math.sin(q) * 0.09); });
    if (towered) { const lx = wander(t, 83, 0.55) + 0.4 * Math.sin(t * 3.7), lz = wander(t, 84, 0.5) + 0.4 * Math.sin(t * 3.1 + 1); for (const g of tower) { if (!g.on) continue; const u = g.userData as { x: number; y: number; z: number }, h = u.y, b = 0.17 * h * h + 0.03 * h; g.position.set(a.x + u.x + lx * b, a.y + 0.004 + h, a.z + u.z + lz * b); g.rotation.set(lz * (0.34 * h), 0, -lx * (0.34 * h)); } }
  };

  // ---- five pints and two hands
  let carrying = false; const FIVE: [number, number][] = [[-0.080, 0], [0, 0], [0.080, 0], [-0.041, 0.070], [0.041, 0.070]], CU: ActorPose = { leftHand: [0.130, 1.13, 0.41], rightHand: [-0.130, 1.13, 0.41], leftPoint: [-0.45, 0, 1], rightPoint: [0.45, 0, 1], leftPalm: [-1, 0, -0.1], rightPalm: [1, 0, -0.1], leftGrip: 0.35, rightGrip: 0.35, leftElbow: [0.45, -1, -0.25], rightElbow: [-0.45, -1, -0.25] }, FA = new THREE.Vector3(), FB = new THREE.Vector3();
  let lift = 0; otis.wear((p) => (carrying ? { ...p, ...CU, leftHand: [0.130, 1.13 + 0.16 * lift, 0.41 - 0.06 * lift], rightHand: [-0.130, 1.13 + 0.16 * lift, 0.41 - 0.06 * lift], look: [0, Math.max(0.42, p.look?.[1] ?? 0), 0] } : p), 0.25);
  const setFive = () => { if (!carrying) return; otis.actor.world('finger3-1_L', FA); otis.actor.world('finger3-1_R', FB); FA.lerp(FB, 0.5); const y = otis.actor.root.rotation.y, c = Math.cos(y), s = Math.sin(y); five.forEach((g, i) => { const [x, z] = FIVE[i]!; g.on = true; g.position.set(FA.x + x * c + (z - 0.005) * s, FA.y - 0.085, FA.z - x * s + (z - 0.005) * c); g.rotation.set(0.10 * lift, y, 0, 'YXZ'); }); };
  const pintsFive: Gag = scene({
    id: 'five-pints', duration: 26, side: -1, cues: ['miss', 'win'], uses: ['otis', 'lane', 'sleeper-table'], ready: () => !fiveLeft && otis.free && otis.place.z > -0.5 && Math.abs(otis.place.x) > 2.2,
    begin() {
      claimSpot(otis, ''); otisFree = true; five.forEach((g) => { g.level = 0.97; }); const L = otis.place.x < 0, stops: Place[] = L ? [{ x: -1.80, z: -1.62, yaw: 0.7 }, { x: 1.32, z: -1.70, yaw: -0.2 }] : [{ x: 1.85, z: -1.45, yaw: -0.4 }]; let T = 0.8, from: Place = otis.place;
      otis.wait(0.8, (_u, t) => standing(otis, t)); otis.next(() => { carrying = true; });
      const leg = (to: Place, via: [number, number][] = []) => { const o = { to, via, speed: 0.76, stride: 0.66 }; T += planWalk({ ...o, from }).duration; otis.walk(o); from = to; };
      const slurp = (i: number[]) => { const had = i.map((j) => five[j]!.level), S = 2.7; T += S; otis.perform(S, (u, t) => { lift = during(u, 0.35, 2.4, 0.5); const d = lin((u - 0.95) / 1.0); i.forEach((j, q) => { five[j]!.level = Math.min(five[j]!.level, had[q]! - 0.84 * d); }); const b = standing(otis, t); return { ...otis.place, pose: { ...b, lean: 0.10 * lift, bend: 0.05 + 0.30 * lift, look: [0, 0.42 + 0.34 * lift, 0], shrug: 0.15 * lift }, face: { oh: 0.55 * during(u, 0.8, 2.1, 0.2), smile: 0.8 * ease((u - 2.2) / 0.3) } }; }); };
      leg(stops[0]!, L ? [[-2.2, -1.0]] : [[2.2, -0.9]]); slurp([1, 0]); if (stops[1]) { leg(stops[1], [[0, -1.42]]); slurp([2, 4]); } else slurp([2, 4]); const at = SPOTS['sleeper']!; leg(at); slurp([3]);
      const cy = Math.cos(at.yaw), sy = Math.sin(at.yaw), table = FIVE.map(([x, z]) => new THREE.Vector3(at.x + x * cy + (0.42 + z) * sy, H(TOP), at.z - x * sy + (0.42 + z) * cy)), us: Place = { x: at.x, z: at.z, yaw: -0.30 }, about = planWalk({ from: at, to: us }).duration;
      const set0 = T; otis.perform(2.0, (u, t) => { const r = during(u, 0, 1.75, 0.7), b = standing(otis, t); if (u > 1.0 && carrying) { carrying = false; fiveLeft = true; five.forEach((g, i) => g.at(table[i]!.x, table[i]!.y, table[i]!.z)); } return { ...at, pose: { ...b, ...CU, lean: 0.42 * r, hips: [0, b.hips![1] - 0.05 * r, -0.13 * r], look: [0, 0.35, 0], leftHand: [0.130, mix(1.13, 0.835, r), mix(0.41, 0.42, r)], rightHand: [-0.130, mix(1.13, 0.835, r), mix(0.41, 0.42, r)] } }; });
      otis.walk({ to: us }); T += about; otis.perform(5.4, (u, t) => { const b = standing(otis, t), h = otis.hip, w = during(u, 0, 1.9, 0.3), s = during(u, 2.6, 4.9, 0.45), look: V3 = [track(u, [[0, 0], [1.7, 0.0], [2.1, 1.1], [3.0, 1.1], [3.5, 0], [5, 0]]), track(u, [[0, -0.15], [1.7, -0.15], [2.2, 0.5], [3.0, 0.5], [3.4, 0]]), 0]; let p: ActorPose = blend(b, { ...b, leftHand: [0.42, h + 0.78, 0.10], rightHand: [-0.42, h + 0.78, 0.10], leftPoint: [0.2, 1, 0], rightPoint: [-0.2, 1, 0], leftPalm: [0, 0, 1], rightPalm: [0, 0, 1], leftGrip: 0.1, rightGrip: 0.1, leftElbow: [1, -0.2, 0], rightElbow: [-1, -0.2, 0] }, w); p = blend(p, { ...p, leftHand: [0.36, h + 0.18, 0.28], rightHand: [-0.36, h + 0.18, 0.28], leftPoint: [0.5, 0.1, 0.8], rightPoint: [-0.5, 0.1, 0.8], leftPalm: [0, 1, 0.1], rightPalm: [0, 1, 0.1], leftGrip: 0.1, rightGrip: 0.1, shrug: 0.8 }, s); return { ...us, pose: { ...p, look }, face: { laugh: 0.9 * w, oh: 0.6 * during(u, 2.0, 3.0), sad: 0.4 * s, smile: 0.4 * s } }; }); T += 7.4; after(set0 + 2.2 + about, () => { for (const p of [rolf, paula]) { attend(p, head(otis), 4); } });
      otis.next(() => { otisFree = false; }); const home = SPOTS['offR']!; T += planWalk({ from: us, via: way(us, home), to: home, speed: 0.95 }).duration; otis.walk({ via: way(us, home), to: home, speed: 0.95 }); return T + 0.3;
    },
  });

  // ---- Bert, when the music takes him
  let dances = 0;
  const dance = (side: 1 | -1): Gag => scene({
    id: side < 0 ? 'bert-dances' : 'bert-dances-far', duration: 24, side, cues: ['twenty', 'win'], uses: ['bert', 'lane'], ready: () => bert.free && (side > 0 || bert.place.x > 0 || bert.place.z < 0),
    begin() {
      const ok = dances++ % 3 === 2, D: Place = side < 0 ? { x: 1.45, z: -1.42, yaw: -0.25 } : { x: -1.55, z: 1.45, yaw: PI - 0.25 }; claimSpot(bert, ''); bert.look(null); gaze.delete(bert);
      bert.wait(0.6); bert.next(() => { bertFree = true; }); const o = { to: D, via: way(bert.place, D, side > 0), speed: 0.8 }, T0 = 0.6 + planWalk({ ...o, from: bert.place }).duration; bert.walk(o);
      const h = bert.hip, w = HALF_B, spin = [planWalk({ from: D, to: { ...D, yaw: D.yaw + PI - 0.02 } }), planWalk({ from: { ...D, yaw: D.yaw + PI - 0.02 }, to: { ...D, yaw: D.yaw + PI * 2 - 0.05 } })] as const, fast = 1.55, S = spin[0].duration / fast;
      const snap: ActorPose = { leftPoint: [-0.2, 0.7, 0.7], rightPoint: [0.2, 0.7, 0.7], leftPalm: [-0.8, 0.2, -0.3], rightPalm: [0.8, 0.2, -0.3], leftGrip: 0.6, rightGrip: 0.6, leftElbow: [0.8, -1, -0.2], rightElbow: [-0.8, -1, -0.2] };
      bert.perform(5.6, (u, t) => { // taps, then steps from side to side, clicking his fingers
        const beat = u * 2.05, b = Math.sin(beat * PI), side_ = ease((u - 1.6) / 0.6), ph = beat / 2, f = ph - Math.floor(ph), move = (f < 0.5 ? ease(f * 2) : 1 - ease(f * 2 - 1)) * 2 - 1, x = 0.095 * move * side_, tap = (1 - side_) * Math.max(0, b), up = 0.05 * side_ * Math.sin(PI * Math.min(1, (f % 0.5) * 2.4 > 1 ? 0 : (f % 0.5) * 2.4)), left = f < 0.5; const base = standing(bert, t);
        return { ...D, pitch: [0, -0.34 * tap], pose: { ...base, ...snap, hips: [x * 0.9, h - 0.025 - 0.018 * Math.abs(b), 0], tip: -0.10 * move * side_, sway: 0.16 * move * side_, turn: 0.16 * move * side_, twist: -0.20 * move * side_, look: [0.15 * move, 0.02 + 0.07 * b, 0.10 * move], leftFoot: [w + 0.05 * side_, left ? up : 0, 0], rightFoot: [-w - 0.05 * side_, left ? 0 : up, 0.02 * tap], leftHand: [0.25 + 0.03 * move, h + 0.20 + 0.05 * b, 0.27], rightHand: [-0.25 + 0.03 * move, h + 0.20 - 0.05 * b, 0.27] }, face: { smile: 0.9 } };
      });
      for (const q of spin) bert.perform(S, (u) => { const f = bert.gait(q.at(u * fast), { ...snap, leftHand: [0.30, h + 0.44, 0.14], rightHand: [-0.17, h + 0.25, 0.22] }); return { ...f, face: { laugh: 0.6 } }; });
      const down = 4.0, J = ok ? 1.1 : 5.2;
      bert.perform(down + J, (u, t) => { const b = standing(bert, t), tw = Math.sin(u * 7.4) * during(u, 0, down + (ok ? 0.1 : 0), 0.2), low = ok ? track(u, [[0.3, 0], [3.5, 1], [down, 1], [down + 0.45, 0, easeOut]]) : track(u, [[0.3, 0], [down, 1], [6.3, 1], [6.7, 0.72], [6.95, 0.95], [7.6, 0.95], [8.4, 0.5], [9.2, 0.42]]), drop = 0.30 * low, ow = ok ? 0 : ease((u - down) / 0.14), hand = ok ? 0 : ease((u - down - 0.9) / 0.7), joy = ok ? ease((u - down) / 0.3) : 0;
        let p: ActorPose = { ...b, hips: [0, h - 0.02 - drop, -0.05 * low - 0.06 * ow * low], turn: -0.42 * tw, twist: 0.72 * tw, lean: 0.10 * low + 0.34 * ow * (0.45 + 0.55 * low), bend: 0.05 + 0.16 * ow, look: [0.10 * tw, -0.02 - 0.40 * ow, 0], leftFoot: [w + 0.02, 0, 0.03], rightFoot: [-w - 0.02, 0, -0.03], leftKnee: [0.10 + 0.55 * tw, 0, 1], rightKnee: [-0.10 + 0.55 * tw, 0, 1], ...snap, leftHand: [0.24 - 0.10 * tw, h + 0.20 - drop, 0.26 + 0.12 * tw], rightHand: [-0.24 - 0.10 * tw, h + 0.20 - drop, 0.26 - 0.12 * tw] };
        if (hand) p = blend(p, { ...p, rightHand: [-0.09, p.hips![1] + 0.11, -0.13 - 0.05 * low], rightPoint: [0.8, -0.2, -0.1], rightPalm: [0, 0, 1], rightElbow: [-1, -0.3, -0.8], rightGrip: 0.15, leftHand: [0.13, p.hips![1] + 0.02, 0.36], leftPoint: [-0.1, -0.8, 0.6], leftPalm: [0, -0.6, -0.7] }, hand); if (joy) p = blend(p, { ...p, leftHand: [0.34, h + 0.80, 0.08], rightHand: [-0.34, h + 0.80, 0.08], leftPoint: [0.2, 1, 0], rightPoint: [-0.2, 1, 0], leftPalm: [0, 0, 1], rightPalm: [0, 0, 1], leftGrip: 0.1, rightGrip: 0.1 }, joy);
        const heel = 0.30 * during(u, 0, down, 0.25) * (0.4 + 0.6 * low); return { ...D, pitch: [heel, heel], pose: p, face: ow ? { oh: 1 - 0.6 * ease((u - 5) / 1), sad: ease((u - 5) / 1) } : { laugh: 0.7 + 0.3 * joy, smile: 0.6 } }; }, { ...D });
      let T = T0 + 5.6 + 2 * S + down + J; const others = side < 0 ? [rolf, paula, tom, ines, otis] : [ines, otis]; after(T0 + 1.5, () => { for (const p of others) attend(p, head(bert), 7 + S * 2 + p.rnd() * 3); }); after(T0 + 5.6 + 2 * S + down + (ok ? 0.5 : 0.1), () => { for (const p of others) p.react(ok ? 'twenty' : 'miss'); });
      const home = SPOTS[side < 0 ? 'offR' : 'offL']!; if (!ok) { const off = bert.wear((p) => ({ ...p, lean: (p.lean ?? 0) + 0.26, bend: 0.22, look: [p.look![0], -0.30, 0], rightHand: [-0.09, h + 0.10, -0.15], rightPoint: [0.8, -0.2, -0.1], rightPalm: [0, 0, 1], rightElbow: [-1, -0.3, -0.8] }), 0.3); const q = { via: way(D, home), to: home, speed: 0.5, stride: 0.6 }; T += planWalk({ ...q, from: D }).duration; bert.walk(q); bert.next(() => { off(); }); } else { bert.wait(2.2, (u, t) => { const b = standing(bert, t), q = during(u, 0.2, 2.0, 0.5); return { ...b, lean: 0.6 * q, hips: [0, b.hips![1], -0.12 * q], look: [0, 0.3 * q, 0], rightHand: mixV(b.rightHand!, [0.05, h + 0.16, 0.24], q), rightPoint: [0.9, 0, 0.3], rightPalm: [0, 0, -1] }; }, { smile: 1 }); const q = { via: way(D, home), to: home, speed: 0.8 }; T += 2.2 + planWalk({ ...q, from: D }).duration; bert.walk(q); } bert.next(() => { bertFree = false; }); return T + 0.2;
    },
  });
  const HALF_B = 0.092 * bert.size;

  // ---- the rare one: a goose comes in, considers the crokinole, and is not impressed
  type Goose = Awaited<ReturnType<typeof k.beast>>; let goose: Goose | null = null, fetching = false; const gooseShadow = k.shadow(), gooseWay = rail([[-2.6, 0.4], [-2.25, -0.9], [-1.65, -1.55], [-0.6, -1.62], [0.6, -1.86], [1.30, -1.84], [1.95, -1.45], [2.45, -0.7], [2.65, 0.5]]);
  const fetchGoose = () => { if (goose || fetching) return; fetching = true; k.beast('models/rooms/cottage/goose', ['footL', 'footR'], 1, -1.4, 1.2).then((g) => { goose = g; g.root.scale.setScalar(0.86); }, () => { fetching = false; }); };
  const gooseGag: Gag = { id: 'goose', duration: 27, side: -1, rare: true, uses: ['lane', 'goose'], ready: () => { fetchGoose(); return !!goose; },
    play(t) {
      if (!goose) return; const stop = gooseWay.length * 0.625, v = 0.40, a = stop / v, w = 9.0, s = track(t, [[0, 0], [a, stop, (x) => x], [a + w, stop], [27, gooseWay.length, (x) => x]]), moving = t < a || t > a + w ? 1 : 0, p = gooseWay.at(s), ph = s / 0.30, sw = Math.sin(ph * PI * 2) * moving, u = t - a, turn = during(u, 0.3, w - 0.4, 0.9) * -0.9, stare = during(u, 1.4, 4.8, 0.35), tilt = during(u, 2.6, 4.0, 0.2), us = during(u, 5.2, 8.0, 0.35);
      if (t < 0.1) watchAll(() => goose!.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), [rolf, paula, tom, lena, ines, otis, bert], 1, 3);
      if (t > 3) for (const q of [rolf, paula, ...(chapter === 2 ? [] : [tom, lena]), otis, bert, ines]) if (q.free) attend(q, CP.copy(goose.root.position).add(new THREE.Vector3(0, 0.6, 0)), 1); dogLook.copy(goose.root.position); dogLook.y = H(0.6);
      const hx = -0.35 * us + 0.5 * stare * 0; goose.pose({ root: [0, 0.10 * sw, 0.09 * sw], neck1: [0.10 * Math.sin(ph * PI * 4) * moving + 0.35 * stare, hx * 0.5, 0], neck2: [0.2 * stare, hx, 0], neck3: [-0.15 * stare, hx, 0], neck4: [-0.25 * stare, hx * 0.5, 0], head: [-0.15 * stare, 0.15 * Math.sin(t * 0.9) * (1 - moving), 0.55 * tilt], tail1: [0, 0.5 * Math.sin(t * 22) * during(u, 8.0, 8.8, 0.1), 0], legL: [0.45 * sw, 0, 0], legR: [-0.45 * sw, 0, 0], footL: [-0.45 * sw + 0.3 * Math.max(0, Math.cos(ph * PI * 2)) * moving, 0, 0], footR: [0.45 * sw + 0.3 * Math.max(0, -Math.cos(ph * PI * 2)) * moving, 0, 0] });
      goose.root.visible = true; goose.place(p.x, H(0), p.z, p.yaw + turn); goose.relight(p.x, p.z); gooseShadow(p.x, p.z, 0.42, 0.62, p.yaw + turn);
    },
    reset() { if (goose) goose.root.visible = false; gooseShadow(0, 0, 0, 0); for (const p of [rolf, paula, tom, lena]) if (p.free) p.react('miss', 0.3 + p.rnd()); } };

  // ================================================================ every frame
  const everybody = [ines, bert, otis, tom, lena, rolf, paula], shadows = everybody.map(() => k.shadow()), dogShadow = k.shadow();
  offs.push(bus.on('cue', ({ kind }: { kind: Cue }) => { for (const p of [rolf, paula, ines, otis, bert, ...(chapter >= 3 ? [tom, lena] : [])]) { if (!p.free || p.rnd() < 0.25) continue; attend(p, BOARD, 3.2); p.react(kind, 0.2 + 0.7 * p.rnd()); } dogLook.copy(BOARD); }));
  offs.push(bus.on('noise', (e) => { if (e.loud < 0.6) return; const at = new THREE.Vector3(e.x, e.y, e.z); for (const p of everybody) if (p.free) attend(p, at, 2 + p.rnd() * 2); dogLook.copy(at); }));
  let nextLook = 6, nextDog = 3, begun = false; plateFull = true; nocat();
  const update = (dt: number, t: number, calm: boolean) => {
    now = t; quiet += ((calm ? 1 : 0) - quiet) * (1 - Math.exp(-dt * 1.5));
    if (!begun) { begun = true; for (const p of everybody) p.actor.root.visible = true; dog.root.visible = true; for (const [p, s] of [[tom, TOM], [lena, LENA], [rolf, ROLF], [paula, PAULA]] as const) { p.seat = s; p.place = s; } nextLook = t + 6; nextDog = t + 3; chapterAt = t - 20; }
    for (let i = later.length - 1; i >= 0; i--) if (later[i]!.at <= t) later.splice(i, 1)[0]!.fn();
    for (const [p, until] of gaze) if (t > until) { p.look(null); gaze.delete(p); }
    if (t > nextLook) { nextLook = t + 4 + 7 * rolf.rnd(); const who = [rolf, paula, tom, lena, ines][Math.floor(rolf.rnd() * 5)]!; if (who.free && !(who === tom && chapter < 3)) attend(who, BOARD, 1.6 + 2 * rolf.rnd()); }
    if (t > nextDog && !stealTick && !chain.on) { nextDog = t + 2 + 5 * paula.rnd(); const r = paula.rnd(); dogLook.copy(r < 0.35 ? PLATE : r < 0.5 ? head(rolf) : r < 0.65 ? head(paula) : r < 0.85 ? BOARD : new THREE.Vector3(-2, H(0.6), -1.5)); wag.v = r < 0.35 ? 0.35 : 0.08 + 0.2 * paula.rnd(); }
    rolf.feels({ laugh: 0.4 * funny(t), ...mouth(t, 17, ease(-turnOf(t) * 3 + 0.5) * 0.8) }); paula.feels({ laugh: 0.9 * funny(t), ...mouth(t, 19, ease(turnOf(t) * 3 + 0.5)) }); tom.feels(dateFace(tom)); lena.feels(dateFace(lena));
    const d = drinks; d.rolf.update(dt, rolf.free); d.paula.update(dt, paula.free); d.tom.update(dt, tom.free); d.lena.update(dt, lena.free && !away && chapter >= 3); mugs.bert.update(dt, bert.free && !bertFree); mugs.otis.update(dt, otis.free && !otisFree);
    everybody.forEach((p, i) => { p.update(dt, t); const r = p.actor.root.position; p.actor.root.visible = Math.abs(r.x) < 2.3 || Math.abs(r.z) > 0.5; // beside the players nobody sees them
      shadows[i]!(r.x, r.z, p.seat ? 0.7 : 0.62, p.seat ? 0.8 : 0.5, p.actor.root.rotation.y, 0.008 + i * 0.0006); });
    if (stealTick) stealTick(); else if (plateFull) link(0, PLATE, 0.7); else link(0, null);
    posedog(dt, t); dogShadow(DOG.x, DOG.z - 0.03, 0.55, 0.62, DOG.yaw + dogTurn, 0.007);
    d.rolf.place(); d.paula.place(); d.tom.place(); d.lena.place(); mugs.bert.glass.on = !bertFree; mugs.otis.glass.on = !otisFree; if (!bertFree) mugs.bert.place(); if (!otisFree) mugs.otis.place();
    setTray(t); setFive(); pints.flush();
    phone.visible = !away && chapter < 3 && lena.free; if (phone.visible) { lena.actor.world('finger3-2_R', phone.position); lena.actor.world('finger1-3_R', FB); phone.position.lerp(FB, 0.5); phone.position.y += 0.035; phone.rotation.set(-0.75, lena.actor.root.rotation.y + 0.1, 0, 'YXZ'); }
    k.relight(t);
  };
  let cost = 0, frames = 0; const timed = (dt: number, t: number, calm: boolean) => { const a = performance.now(); update(dt, t, calm); cost += performance.now() - a; frames++; };
  Object.assign(globalThis, import.meta.env.DEV ? { floor: { everybody, set chapter(n: number) { chapter = n; chapterAt = -99; }, get chapter() { return chapter; }, get cost() { return cost / frames; }, set level(n: number) { level = n; }, set hauls(n: number) { hauls = n; } } } : {});
  return { gags: [date, slap, thief, heist(-1), heist(1), impossible, pintsFive, dance(-1), dance(1), gooseGag], update: import.meta.env.DEV ? timed : update, dispose() { for (const f of offs) f(); root.traverse((o) => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); k.spots.dispose(); pints.dispose(); sausages.dispose(); } };
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
