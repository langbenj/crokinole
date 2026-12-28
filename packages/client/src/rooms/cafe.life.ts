/**
 * Everybody in the cafe who came after the rulebook and the chess: Mira and Kofi, whose tower grows all match; Sol, who is
 * serious about milk, and Emil, who drinks it; Greta, who has lost a die (it is in her hair); a cat on top of the game
 * shelves; Hugo outside, who thinks the window is a mirror. Bodies: tools/blender/walkons/cafe_people.py. Movement: life.ts.
 */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { AmbientCube } from './kit.ts';
import { FLOOR } from './kit.ts';
import { ballistic, easeIn, easeOut, track, type Busy, type Cue, type Gag } from './gags.ts';
import { blend, type ActorPose } from './people.ts';
import { trot, type Turn } from './beast.ts';
import { Cup, during, ease, lin, planWalk, standing, sitting, wander, seeded, type Face, type Frame, type Person, type Place, type Seat, type V3 } from './life.ts';
import { floorKit, Many } from './bar.floor.kit.ts';

export interface CafeLife { gags: Gag[]; /** 1 = time runs, 0 = everybody has stopped. */ pace: number; update(dt: number, t: number, calm: boolean): void; cue(kind: Cue): void; dispose(): void }
interface Show { stare(k: number): void; /** Somebody has hit their table from below. */ jolt(): void }

const PI = Math.PI, H = (h: number) => FLOOR + h, TOP = 0.74, BARTOP = 1.057;
const TOWER = { x: -1.28, z: -3.90 }, LEVEL = 0.026;
const MIRA: Seat = { x: -1.78, z: -3.68, yaw: 1.985, out: [-1.80, -4.12] }, KOFI: Seat = { x: -0.80, z: -4.18, yaw: -1.043, out: [-0.96, -4.46] };
const RULE = { x: 1.72, z: -2.52 };
const mix = (a: number, b: number, k: number) => a + (b - a) * k, mixV = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

export async function build(ctx: RoomCtx, probe: (k: string) => AmbientCube, busy: Busy, show: Show): Promise<CafeLife> {
  const { kit, root } = ctx, walkCube = probe('walk'), PENDANT = [[1.72, -2.52], [1.75, 2.0], [-1.9, 2.3]] as const;
  /** Warm lamps at the back, the grey day from the windows behind the player, a pool under each hanging lamp. */
  const light = (x: number, z: number, up = 1): AmbientCube => {
    if (z > 3.6) return [[0.9, 0.95, 1.0], [0.9, 0.95, 1.0], [1.5, 1.6, 1.7], [0.35, 0.34, 0.32], [0.9, 0.95, 1], [0.7, 0.72, 0.74]].map((v) => v.map((c) => c * 0.62)) as unknown as AmbientCube;
    const day = 0.10 + 0.42 * lin((z + 5) / 8.5), pool = Math.max(...PENDANT.map(([a, b]) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 0.8)));
    return walkCube.map((v, i) => [0, 1, 2].map((c) => (v[c]! * 2.3 + (i === 4 ? [0.95, 0.97, 1][c]! * day : i === 2 ? [0.42, 0.34, 0.24][c]! + pool * [1.1, 0.9, 0.6][c]! : i < 2 ? day * 0.35 : 0)) * up)) as unknown as AmbientCube;
  };
  const k = floorKit(ctx, { light }), P = '../../cafe/', offs: (() => void)[] = [];
  const cast = Promise.all([k.person(`${P}mira`, { ...MIRA }, 31, 1), k.person(`${P}kofi`, { ...KOFI }, 37, 1.25), k.person(`${P}sol`, { x: -3.60, z: -2.98, yaw: PI / 2 - 0.30 }, 41, 1), k.person(`${P}emil`, { x: -2.24, z: -2.80, yaw: -PI / 2 + 0.34 }, 43, 1), k.person(`${P}greta`, { x: 2.35, z: -4.55, yaw: PI }, 47, 1), k.person(`${P}hugo`, { x: 7, z: 4.45, yaw: -PI / 2 }, 53, 1)]);
  const cats = k.beast('models/rooms/kitchen/cat', ['pawL', 'pawR', 'shinL', 'shinR'], 0, -5, 2.3, { hips: 'root', thighL: 'legL', thighR: 'legR' }), chairSrc = await kit.glb('models/rooms/bar/chair.glb'), props = await kit.glb(`models/rooms/cafe/props${kit.high ? '' : '-low'}.glb`);
  const [mira, kofi, sol, emil, greta, hugo] = (await cast) as [Person, Person, Person, Person, Person, Person], cat = await cats; cat.root.name = 'shelf-cat'; /* on film there is a better one (public/films/cafe.json) */
  k.furniture([MIRA, KOFI], [{ ...TOWER, r: 0.33 }], chairSrc.scene, 'tower');

  const mat = (color: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => kit.own(new THREE.MeshStandardMaterial({ color, roughness, ...extra }));
  const thing = (g: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, up = 1) => { const w = new THREE.Group(); w.add(new THREE.Mesh(kit.keep(g), m)); kit.ambient(w, light(x, z, up), 0.7); w.traverse((c) => { c.frustumCulled = false; }); root.add(w); return w; };
  const lathe = (p: [number, number][], n = 24) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const cupGeo = (r: number, h: number) => lathe([[0, 0], [r * 0.62, 0], [r * 0.9, h * 0.45], [r, h], [r * 0.93, h], [r * 0.80, h * 0.4], [r * 0.5, 0.006], [0, 0.006]]);
  const M4 = new THREE.Matrix4(), QQ = new THREE.Quaternion(), EE = new THREE.Euler(), V = new THREE.Vector3(), W = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

  let now = 0, quiet = 0; const later: { at: number; fn: () => void }[] = [], after = (s: number, fn: () => void) => { later.push({ at: now + s, fn }); };
  const gaze = new Map<Person, number>(), attend = (me: Person, at: THREE.Vector3, sec: number) => { me.look(at); gaze.set(me, now + sec); };
  const head = (p: Person) => p.actor.world('head', new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, 0)), BOARD = new THREE.Vector3(0, 0, 0);
  const act = (me: Person, dur: number, f: (u: number, t: number) => [ActorPose, Face?]) => me.perform(dur, (u, t) => { const [pose, face] = f(u, t); return { ...(me.seat ?? me.place), pose, ...(face ? { face } : {}) }; });
  /** A joke whose parts run in the people's own acts; begin() says how long it will take. */
  const scene = (g: Omit<Gag, 'play' | 'reset'> & { begin(): number; tick?(t: number): void; end?(): void }): Gag => {
    let on = false; const { begin, tick, end, ...rest } = g; const gag: Gag = { ...rest, play(t) { if (!on) { on = true; gag.duration = begin(); } tick?.(t); }, reset() { on = false; end?.(); } }; return gag;
  };

  // ================================================================ the tower
  const MAX = 62, blocks = new Many(new THREE.Mesh(kit.keep(new THREE.BoxGeometry(0.128, 0.0245, 0.041)), mat(0xffffff, 0.62)), (MAX + 1) * 3 + 3); kit.ambient(blocks.group, light(TOWER.x, TOWER.z, 1.1), 0.5); root.add(blocks.group);
  blocks.group.name = 'tower';
  { const c = new THREE.Color(), r = seeded(9); for (let i = 0; i < blocks.n; i++) { c.setRGB(0.60, 0.40, 0.205).multiplyScalar(0.78 + 0.42 * r()); blocks.meshes[0]!.mesh.setColorAt(i, c); } }
  let n = 11, held: Person | null = null, wobble = 0, fallAt = -1, fallN = 0, gone = 0; const topAt = new THREE.Vector3(TOWER.x, H(1.1), TOWER.z), HELD = (MAX + 1) * 3;
  const heightOf = () => TOP + n * LEVEL;
  const swayAt = (h: number, t: number): [number, number] => { const a = (0.010 + 0.10 * wobble) * h * h + 0.004 * h; return [a * (Math.sin(t * 1.9) + 0.5 * wander(t, 5, 0.4)), a * 0.7 * Math.sin(t * 1.43 + 1)]; };
  const setBlocks = (t: number) => {
    const total = fallAt >= 0 ? fallN : n; const u = fallAt >= 0 ? t - fallAt : -1, LET = 1.25, om = 1.15; // it leans over as one, then every block is on its own
    for (let i = 0; i <= MAX; i++) for (let j = 0; j < 3; j++) {
      const id = i * 3 + j; if (i >= total) { if (i <= total + 1 || u >= 0) blocks.set(id, null); continue; }
      const rnd = (q: number) => { const s = Math.sin(id * 12.9898 + q * 78.233) * 43758.5453; return s - Math.floor(s); }, h = i * LEVEL + 0.013, turn = (i % 2 ? PI / 2 : 0) + 0.10 * (rnd(1) - 0.5), off = (j - 1) * 0.0435; let [sx, sz] = swayAt(h, t);
      let x = TOWER.x + sx + Math.sin(turn) * off, z = TOWER.z + sz + Math.cos(turn) * off, y = H(TOP) + h, rx = 0, rz = 0, ry = turn;
      if (u >= 0) {
        const lean = 0.018 * Math.exp(Math.min(u, LET) * 2.55), dx = 0.30, dz = 0.954, hh = h * Math.cos(lean); x += dx * h * Math.sin(lean); z += dz * h * Math.sin(lean); y = H(TOP) + hh; rx = lean * dz; rz = -lean * dx;
        const f = u - LET - 0.10 * rnd(2) * (1 - h / 1.7); if (f > 0 && h > 0.05 + 0.06 * rnd(9)) {
          const v = om * h * 0.95 + 0.25 * rnd(3), vx = dx * v + 0.7 * (rnd(4) - 0.5) * (0.3 + h), vz = dz * v + 0.5 * (rnd(5) - 0.5) * (0.3 + h), onTable = h < 0.22 && rnd(6) < 0.6, ground = (onTable ? H(TOP) : H(0)) + 0.0125 + (onTable ? 0 : 0.024 * Math.floor(rnd(7) * 1.6)), y0 = y, fall = Math.sqrt(Math.max(0.02, 2 * (y0 - ground) / 9.81)), q = Math.min(f, fall), after_ = Math.max(0, f - fall), slide = 0.22 * (1 - Math.exp(-after_ * 7));
          x += vx * (q + slide); z += vz * (q + slide); y = Math.max(ground, y0 - 4.905 * q * q) + (after_ > 0 && after_ < 0.24 ? 0.05 * Math.sin((after_ / 0.24) * PI) * rnd(8) : 0); const spin = lin(after_ / 0.2), k1 = Math.round(rnd(10) * 3) * PI; rx = mix(rx + q * (3 + 6 * rnd(11)), k1, spin); rz = mix(rz + q * 4 * (rnd(12) - 0.5), 0, spin); ry = turn + q * 4 * (rnd(13) - 0.5);
          if (rnd(14) < gone) { blocks.set(id, null); continue; }
        }
      }
      blocks.set(id, M4.compose(V.set(x, y, z), QQ.setFromEuler(EE.set(rx, ry, rz, 'YXZ')), ONE));
    }
    const [sx, sz] = swayAt(n * LEVEL, t); topAt.set(TOWER.x + sx, H(heightOf()), TOWER.z + sz);
    for (let j = 0; j < 3; j++) if (held) { held.actor.world('finger3-2_R', V); held.actor.world('finger1-3_R', W); V.lerp(W, 0.5); V.y -= 0.012; const ry = n % 2 ? PI / 2 : 0; blocks.set(HELD + j, M4.compose(W.set(V.x + Math.sin(ry) * (j - 1) * 0.0435, V.y, V.z + Math.cos(ry) * (j - 1) * 0.0435), QQ.setFromEuler(EE.set(0, ry, 0)), ONE)); } else blocks.set(HELD + j, null);
  };
  /** 0 = they can sit, 1 = they have to stand, 2 = they have to stand on their chairs. */
  const need = () => { const h = heightOf(); return h < 1.24 ? 0 : h < 1.90 ? 1 : 2; }, stage = new Map<Person, number>([[mira, 0], [kofi, 0]]), seatOf = (me: Person) => (me === mira ? MIRA : KOFI), CHAIR = 0.462;
  const climb = (me: Person, up: boolean) => { // one foot, then the other
    const s = seatOf(me), a: Place = { x: s.out![0], z: s.out![1], yaw: s.yaw, y: FLOOR }, b: Place = { x: s.x, z: s.z, yaw: s.yaw, y: H(CHAIR) }, w = 0.092 * me.size;
    me.perform(2.0, (u0, t) => {
      const u = up ? u0 : 2.0 - u0, m = ease((u - 0.45) / 1.1), x = mix(a.x, b.x, m), z = mix(a.z, b.z, m), y = mix(a.y!, b.y!, ease((u - 0.75) / 0.85)), base = standing(me, t), c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      const foot = (g: 1 | -1, t0: number): V3 => { const q = ease((u - t0) / 0.62), fx = mix(a.x, b.x, q) + c * w * g, fz = mix(a.z, b.z, q) - sn * w * g, fy = mix(FLOOR, H(CHAIR), ease((u - t0) / 0.42)) + 0.10 * Math.sin(PI * q), dx = fx - x, dz = fz - z; return [dx * c - dz * sn, fy - y, dx * sn + dz * c]; };
      const r = foot(-1, 0.12), l = foot(1, 0.98), bow = Math.sin(PI * lin(u / 1.9)); const low = Math.min(me.hip, Math.min(l[1], r[1]) + me.hip * 0.985);
      return { x, z, yaw: s.yaw, y, pose: { ...base, hips: [0, low - 0.05 * bow, 0], lean: 0.42 * bow, look: [0, 0.35 * bow, 0], leftFoot: l, rightFoot: r, leftHand: [0.36, me.hip + 0.18, 0.22], rightHand: [-0.36, me.hip + 0.18, 0.22], leftElbow: [1, -0.5, -0.2], rightElbow: [-1, -0.5, -0.2] } };
    }, up ? b : a);
  };
  const toStage = (me: Person, to: number) => { let at = stage.get(me)!; while (at !== to) { const nx = at + Math.sign(to - at); if (at === 0) { me.rise(); const f = { x: seatOf(me).out![0], z: seatOf(me).out![1], yaw: seatOf(me).yaw, y: FLOOR }; me.next(() => { me.place = f; }); } else if (at === 1 && nx === 0) me.sit(seatOf(me)); else climb(me, nx === 2); at = nx; } stage.set(me, to); };
  const pileAt = (me: Person) => V.set(TOWER.x + (me === mira ? -0.20 : 0.22), H(TOP + 0.05), TOWER.z + (me === mira ? 0.16 : -0.10));
  const watchTower = (me: Person) => (t: number): ActorPose => {
    const st = stage.get(me)!, b = me.seat ? sitting(me, t, {}, [TOP, 0.22]) : standing(me, t), tall = lin((n - 18) / 30) * (1 - 0.5 * quiet), nerve = ease(wander(t, me.seed, 0.12) * 4 - 0.6) * tall, hy = b.hips![1];
    return blend({ ...b, bend: b.bend! - 0.06 * lin((heightOf() - 1.5) / 0.6), shrug: (b.shrug ?? 0) + 0.12 * tall }, { ...b, leftHand: [0.05, hy + 0.55, 0.22], rightHand: [-0.05, hy + 0.55, 0.22], leftPoint: [-0.45, 0.85, -0.1], rightPoint: [0.45, 0.85, -0.1], leftPalm: [-0.5, 0, -1], rightPalm: [0.5, 0, -1], leftElbow: [0.8, -1, 0.1], rightElbow: [-0.8, -1, 0.1], leftGrip: 0.2, rightGrip: 0.2, shrug: 0.4 }, st < 3 ? nerve : 0);
  };
  for (const p of [mira, kofi]) { p.stands = watchTower(p); p.sits = watchTower(p); }
  /** Three blocks from the pile to the very top. */
  const addLevel = (me: Person) => {
    let had = false; const D = 5.4;
    me.perform(D, (u, t) => {
      const b = me.seat ? me.sits(t) : me.stands(t), at = me.seat ?? me.place, pile = pileAt(me), low = me.own(pile.x, Math.max(pile.y, H((me.place.y ?? FLOOR) - FLOOR + 0.55)), pile.z, at), hi = me.own(topAt.x, topAt.y + 0.045, topAt.z, at), over: V3 = [hi[0], hi[1] + 0.10, hi[2]], rest = b.rightHand!;
      const q = track(u, [[0, 0], [0.8, 1], [1.05, 1], [2.3, 2], [3.0, 3], [3.45, 3], [3.9, 2], [5.0, 4]]), at_ = q <= 1 ? mixV(rest, low, q) : q <= 2 ? mixV(low, over, q - 1) : q <= 3 ? mixV(over, hi, q - 2) : mixV(over, rest, ease((q - 3)));
      const hand = u > 3.9 ? mixV(over, rest, ease((u - 3.9) / 1.1)) : at_, k_ = during(u, 0, D, 0.4);
      if (u > 0.95 && u < 3.3) held = me; if (u >= 3.3 && !had) { had = true; held = null; if (n < MAX) n++; }
      const steady = during(u, 1.4, 4.4, 0.6), left: V3 = [hi[0] + 0.17, hi[1] - 0.10, hi[2] - 0.02], far = Math.hypot(hi[0], hi[2]), lean = lin((far - 0.38) / 0.4) * 0.5 * during(u, 1.2, 4.6, 0.8) + 0.12 * during(u, 0.2, 1.3, 0.4);
      return { ...at, pose: { ...b, rightHand: hand, rightPoint: [0.15, u > 1.4 && u < 4.4 ? 0.1 : -0.4, 1], rightPalm: [0.2, -1, 0], rightGrip: 0.42, rightElbow: [-0.7, -0.7, 0], lean: (b.lean ?? 0) + lean, ...blend({ leftHand: b.leftHand!, leftPoint: b.leftPoint ?? [0, -0.5, 1], leftPalm: b.leftPalm ?? [0, -1, 0], leftGrip: 0.35 }, { leftHand: left, leftPoint: [-0.2, 0.6, 0.8], leftPalm: [-1, 0, 0], leftGrip: 0.12 }, steady), shrug: 0.25 * k_ }, face: { oh: 0.35 * during(u, 2.4, 3.9, 0.4), smile: 0.8 * ease((u - 4.1) / 0.5) } };
    });
  };
  let turnOf: Person = mira;
  const player = (me: Person, other: Person) => { me.idle = () => {
    if (fallAt >= 0) { me.loiter(2); return; }
    if (stage.get(me) !== need()) { toStage(me, need()); return; }
    if (turnOf === me && other.free && n < MAX && quiet < 0.6) { me.loiter(1 + 2.5 * me.rnd()); turnOf = other; me.wait(0.2); addLevel(me); return; }
    me.loiter(1.5 + me.rnd());
  }; };
  player(mira, kofi); player(kofi, mira);

  /** Something goes through it. Nobody breathes. */
  const wobbles: Gag = scene({
    id: 'tower-wobble', duration: 11, side: -1, cues: ['miss', 'twenty'], uses: ['mira', 'kofi'], ready: () => n > 20 && fallAt < 0 && mira.free && kofi.free,
    begin() {
      const five = n % 2 === 0; // the high five was a mistake
      for (const me of [mira, kofi]) act(me, 10.6, (u, t) => {
        const b = me.seat ? me.sits(t) : me.stands(t), at = me.seat ?? me.place, s = me === mira ? 1 : -1, c = me.own(topAt.x, 0, topAt.z, at), hy = b.hips![1], y = Math.min(hy + 0.62, Math.max(hy + 0.22, me.own(0, H(heightOf() - 0.22), 0, at)[1])), hug = during(u, 0.5, 4.6, 0.25) + (five ? during(u, 6.55, 9.6, 0.18) : 0), clap = five ? during(u, 5.2, 6.5, 0.3) : 0, relief = during(u, 4.7, five ? 6.6 : 10.4, 0.5);
        const guard: ActorPose = { ...b, leftHand: [c[0] + 0.24, y, c[2] - 0.02], rightHand: [c[0] - 0.24, y + 0.03, c[2] - 0.02], leftPoint: [-0.1, 0.5, 1], rightPoint: [0.1, 0.5, 1], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.08, rightGrip: 0.08, leftElbow: [1, -0.6, 0], rightElbow: [-1, -0.6, 0], shrug: 0.5, lean: 0.12, bend: 0.12 };
        let p = blend(b, guard, lin(hug)); if (relief) p = { ...p, shrug: 0.3 * (1 - relief), look: [0, 0.10 + 0.2 * Math.sin(ease((u - 4.8) / 1.4) * PI), 0] };
        if (clap) { const o = head(me === mira ? kofi : mira), h = me.own((o.x + head(me).x) / 2, Math.max(o.y, head(me).y) + 0.02, (o.z + head(me).z) / 2, at); p = blend(p, { ...p, rightHand: [h[0], h[1], h[2] - 0.03], rightPoint: [0, 1, 0.1], rightPalm: [0, 0, 1], rightGrip: 0.05, rightElbow: [-0.8, -0.6, 0] }, clap); } void s;
        return [p, { oh: lin(hug), smile: 0.9 * relief * (1 - lin(hug)) }];
      });
      for (const p of [emil, sol, greta]) if (p.free) attend(p, topAt.clone(), 5); return 10.8;
    },
    tick(t) { const five = true; wobble = Math.max(track(t, [[0.1, 0], [0.5, 1.0, easeOut], [2.6, 0.55], [4.8, 0]]), five && n % 2 === 0 ? track(t, [[6.1, 0], [6.4, 0.9, easeOut], [8.2, 0.5], [9.8, 0]]) : 0); }, end() { wobble = 0; },
  });
  /** The last piece goes on. They turn round to take the applause. */
  const falls: Gag = scene({
    id: 'tower-falls', duration: 26, side: -1, cues: ['win'], uses: ['mira', 'kofi'], ready: () => n > 40 && fallAt < 0 && mira.free && kofi.free && stage.get(mira) === need() && stage.get(kofi) === need() && !!need(),
    begin() {
      turnOf = mira; addLevel(kofi); mira.wait(5.4); const st = need(), y = st === 2 ? H(CHAIR) : FLOOR;
      for (const [me, d] of [[mira, 0], [kofi, 0.12]] as const) {
        const p0: Place = { ...(me.seat ?? me.place), y }, face: Place = { ...p0, yaw: me === mira ? 0.25 : -0.05 }, T = planWalk({ from: p0, to: face }).duration; if (d) me.wait(d); me.walk({ to: { x: p0.x, z: p0.z, yaw: face.yaw } }); me.next(() => { me.place = face; });
        me.perform(6.6 - T - d, (u, t) => { const b = standing(me, t), up = ease(u / 0.35), h = me.hip, sag = ease((u - 3.0) / 1.2), j = 0.02 * Math.sin(u * 12) * (1 - ease((u - 1.7) / 0.3)); return { ...face, pose: { ...b, leftHand: [0.30, h + (0.84 - 0.22 * sag + j) * me.size, 0.10], rightHand: [-0.30, h + (0.84 - 0.22 * sag - j) * me.size, 0.10], leftPoint: [0.15, 1, 0], rightPoint: [-0.15, 1, 0], leftPalm: [0, 0, 1], rightPalm: [0, 0, 1], leftGrip: 0.12, rightGrip: 0.12, leftElbow: [1, -0.3, 0], rightElbow: [-1, -0.3, 0], bend: b.bend! - 0.06 * up, look: [0, -0.10 + 0.12 * sag, 0], shrug: 0.35 * sag }, face: { laugh: up * (1 - ease((u - 2.7) / 0.5)), oh: 0.3 * sag, sad: 0.6 * sag } }; }, face);
        me.walk({ to: { x: p0.x, z: p0.z, yaw: p0.yaw } }); me.next(() => { me.place = p0; });
        act(me, 3.4, (u, t) => { const b = standing(me, t), h = me.hip, q = ease((u - 0.5) / 0.6) * (me === mira ? 1 : 0.0), sh = me === kofi ? during(u, 1.2, 3.2, 0.4) : 0; return [{ ...b, look: [0.1, 0.62, 0], bend: 0.16, leftHand: mixV(b.leftHand!, [0.10, h + 0.72 * me.size, 0.06], q), rightHand: mixV(b.rightHand!, [-0.10, h + 0.72 * me.size, 0.06], q), ...(q > 0.05 ? { leftPoint: [-0.8, 0.5, -0.2] as V3, rightPoint: [0.8, 0.5, -0.2] as V3, leftPalm: [-0.3, -0.8, -0.4] as V3, rightPalm: [0.3, -0.8, -0.4] as V3, leftElbow: [1, 0.1, 0.1] as V3, rightElbow: [-1, 0.1, 0.1] as V3 } : {}), shrug: 0.7 * sh }, { sad: 1 - 0.6 * sh, smile: 0.7 * sh }]; });
      }
      after(8.0, () => { fallN = n; fallAt = now; gone = 0; }); after(9.6, () => { for (const p of [emil, sol, greta]) { p.react('miss', 0.1 + 0.3 * p.rnd()); attend(p, new THREE.Vector3(TOWER.x + 0.3, H(0.4), TOWER.z + 0.8), 5); } });
      after(19.5, () => { // they start again
        for (const me of [mira, kofi]) { toStage(me, 1); const pick = (u: number, t: number): Frame => { const b = standing(me, t), d = Math.max(during(u, 0.2, 2.6, 0.8), during(u, 3.4, 5.6, 0.8)), h = b.hips![1]; return { ...me.place, y: FLOOR, pose: { ...b, hips: [0, h - 0.34 * d, -0.18 * d], lean: 1.05 * d, bend: 0.05 + 0.35 * d, look: [0, 0.1 - 0.35 * d, 0], rightHand: mixV(b.rightHand!, [-0.12 + 0.05 * Math.sin(u * 4), 0.06, 0.46], d), leftHand: mixV(b.leftHand!, [0.16, 0.42, 0.34], d), rightPoint: [0, -0.8 * d, 1], rightPalm: [0, -0.4, -1] } }; }; const to: Place = me === mira ? { x: -1.72, z: -3.18, yaw: 0.9 } : { x: -0.62, z: -3.62, yaw: 0.1 }; me.walk({ to }); me.perform(6.2, pick); me.walk({ to: { x: seatOf(me).out![0], z: seatOf(me).out![1], yaw: seatOf(me).yaw } }); }
        for (let i = 1; i <= 12; i++) after(3 + i * 0.55, () => { gone = i / 12; }); after(11, () => { fallAt = -1; n = 5; gone = 0; });
      }); return 21;
    },
  });

  // ================================================================ milk
  const COUNTER = new THREE.Vector3(-2.92, H(BARTOP), -2.68), china = mat(0xd9d2c4, 0.3), cup = thing(cupGeo(0.044, 0.062), china, -2.6, -4), pot = thing(lathe([[0, 0], [0.043, 0], [0.046, 0.05], [0.036, 0.10], [0.040, 0.118], [0.036, 0.118], [0.032, 0.10], [0.040, 0.05], [0.036, 0.006], [0, 0.006]]), mat(0xb9bcc0, 0.22, { metalness: 0.9 }), -3.4, -4, 1.5);
  cup.name = 'coffee-cup'; pot.name = 'milk-pot';
  const milk = mat(0xf0ead9, 0.75), foamGeo = new THREE.SphereGeometry(1, 30, 40); { const p = foamGeo.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = 1 + 0.12 * Math.sin(y * 9 + a * 1) + 0.06 * Math.sin(a * 3 + y * 5) - 0.18 * Math.max(0, y); p.setXYZ(i, x * r, (y + 1) / 2, z * r); } foamGeo.computeVertexNormals(); }
  const foam = thing(foamGeo, milk, -2.6, -4, 1.1); foam.visible = false;
  const beard = thing((() => { const g = new THREE.SphereGeometry(1, 20, 14), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const s = 1 + 0.16 * Math.sin(i * 7.7) + 0.12 * Math.sin(p.getX(i) * 11); p.setXYZ(i, p.getX(i) * 0.058 * s, p.getY(i) * 0.042 * s, p.getZ(i) * 0.034 * s); } g.computeVertexNormals(); return g; })(), milk, -2.3, -4, 1.1); beard.visible = false; emil.actor.hold('head', beard, [0, 0.030, 0.118]);
  // steam: soft puffs that rise, spread and thin out
  const PUFFS = 26, puffPos = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3), puffCol = new THREE.BufferAttribute(new Float32Array(PUFFS * 4), 4), puffGeo = kit.keep(new THREE.BufferGeometry()); puffGeo.setAttribute('position', puffPos); puffGeo.setAttribute('color', puffCol);
  const dot = (() => { const s = 32, px = new Uint8Array(s * s * 4); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const r = Math.hypot(x - 15.5, y - 15.5) / 15.5; px.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2], (y * s + x) * 4); } const t = kit.keep(new THREE.DataTexture(px, s, s)); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  const steam = new THREE.Points(puffGeo, kit.keep(new THREE.PointsMaterial({ map: dot, size: 0.30, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true }))); steam.frustumCulled = false; steam.renderOrder = 6; root.add(steam);
  steam.name = 'steam';
  let steaming = 0.15; const steamFrom = new THREE.Vector3(-3.2, H(1.2), -3.0);
  const setSteam = (t: number) => { for (let i = 0; i < PUFFS; i++) { const life = 1.7, q = (t / life + i / PUFFS + 0.13 * Math.sin(i * 9)) % 1, r = 0.02 + 0.16 * q * (0.4 + steaming); puffPos.setXYZ(i, steamFrom.x + r * Math.sin(i * 2.4 + t * 0.7), steamFrom.y + q * (0.22 + 0.42 * steaming), steamFrom.z + r * Math.cos(i * 1.9 + t * 0.6)); puffCol.setXYZW(i, 0.85, 0.80, 0.74, 0.42 * steaming * Math.sin(PI * q) ** 1.5); } puffPos.needsUpdate = puffCol.needsUpdate = true; };
  let potHeld = true, foamed = 0, cupAt = COUNTER.clone(); const emilCup = new Cup(emil, cup, () => cupAt, 'right', 14, 0.05);
  const bar = (t: number): ActorPose => { const b = standing(sol, t); return { ...b, lean: 0.10, bend: 0.14, leftHand: [0.22, BARTOP + 0.045, 0.36], leftPoint: [-0.3, -0.1, 1], leftPalm: [0, -1, 0], rightHand: [-0.20, BARTOP + 0.045, 0.36], rightPoint: [0.3, -0.1, 1], rightPalm: [0, -1, 0] }; };
  const brew = (t: number, up = 0): ActorPose => { const b = standing(sol, t), y = 1.20 + 0.03 * Math.sin(t * 2.2) + 0.06 * up; return { ...b, lean: 0.08, bend: 0.12, look: [0.05, 0.45, 0.05], leftHand: [0.10, y, 0.30], leftPoint: [-0.7, 0.1, 0.7], leftPalm: [-0.8, 0, -0.5], leftGrip: 0.6, rightHand: [-0.09, y - 0.03, 0.31], rightPoint: [0.7, 0.1, 0.7], rightPalm: [0.8, 0, -0.5], rightGrip: 0.3 }; };
  sol.stands = bar; sol.idle = () => { const r = sol.rnd();
    if (r < 0.4) sol.loiter(7 + 5 * sol.rnd(), (u, t) => { const b = bar(t); steaming += (0.2 - steaming) * 0.02; return { ...b, rightHand: [-0.10 + 0.13 * Math.sin(u * 2.6), BARTOP + 0.045, 0.34 + 0.05 * Math.cos(u * 2.6)], look: [0.1 + 0.2 * Math.sin(u * 0.5), 0.35, 0] }; });
    else if (r < 0.75) sol.loiter(8 + 4 * sol.rnd(), (_u, t) => { steaming += (0.55 - steaming) * 0.02; return brew(t); });
    else sol.loiter(6, (u, t) => { const b = standing(sol, t); steaming += (0.1 - steaming) * 0.02; return { ...b, leftHand: [0.09, 1.16, 0.28], leftPoint: [-0.8, 0.2, 0.6], leftPalm: [-0.3, 0.3, -1], leftGrip: 0.5, rightHand: [-0.06 + 0.03 * Math.sin(u * 7), 1.19, 0.30], rightPoint: [0.8, 0.2, 0.5], rightPalm: [0.2, 0, -1], look: [0.15, during(u, 2.5, 5, 0.5) ? 0.05 : 0.4, 0] }; }); };
  emil.stands = (t) => { const b = standing(emil, t); return { ...b, lean: 0.10, bend: 0.14, leftHand: [0.24, BARTOP + 0.045, 0.40], leftPoint: [-0.8, -0.05, 0.6], leftPalm: [0, -1, 0], leftElbow: [1, -0.4, 0], rightHand: [-0.20, BARTOP + 0.045, 0.38], rightPoint: [0.4, 0, 1], rightPalm: [0, -1, 0], look: [b.look![0] + 0.15, 0.12, 0] }; };
  emil.idle = () => emil.loiter(8 + 6 * emil.rnd());
  let cups = 0; const FOAM = [0.09, 0.24, 0.52, 0.80];
  const cappuccino: Gag = scene({
    id: 'more-foam', duration: 23, side: -1, cues: ['twenty', 'win'], uses: ['sol', 'emil'], ready: () => sol.free && emil.free && emilCup.u < 0,
    begin() {
      const tall = FOAM[Math.min(3, cups++ % 5)]!, seen = Math.min(0.5, tall), mk = COUNTER.clone().add(new THREE.Vector3(-0.17, 0, 0.0)), emptied = cupAt.clone(); foamed = 0; beard.visible = false; const t0 = now; emil.look(null); sol.look(null);
      // steam until he can hardly be seen; pour, and pour, and go on pouring; hand it over
      act(sol, 4.4, (u, t) => { steaming = 0.3 + 1.0 * during(u, 0.4, 4.6, 1.2); return [brew(t, during(u, 1, 4, 1)), { smile: 0.2 }]; });
      act(sol, 5.4, (u, t) => { steaming = mix(1.2, 0.35, ease(u / 2)); const b = standing(sol, t), q = ease(u / 0.8), h = tall * ease((u - 1.0) / 3.6); foamed = h; const hh = sol.own(mk.x, H(BARTOP + 0.16) + h, mk.z); return [{ ...b, lean: 0.06, bend: 0.06 - 0.10 * h, look: [0, 0.34 - 0.75 * h, 0], leftHand: mixV([0.10, 1.20, 0.30], [hh[0] + 0.09, Math.min(hh[1] + 0.05, 1.92), hh[2] - 0.04], q), leftPoint: [-0.8, -0.1, 0.6], leftPalm: [-0.5, -0.3, -0.8], leftGrip: 0.6, rightHand: [hh[0] - 0.10, BARTOP + 0.05, hh[2]], rightPoint: [0.6, 0, 0.8], rightPalm: [0.8, -0.3, 0], rightGrip: 0.4 }, { oh: 0.2 * during(u, 1, 4.6) }]; });
      act(sol, 2.2, (u, t) => { const b = bar(t), m = ease((u - 0.3) / 1.3), x = mix(mk.x, COUNTER.x + 0.03, m), h = sol.own(x - 0.05, H(BARTOP + 0.03), COUNTER.z); cupAt.set(x, H(BARTOP), COUNTER.z); return [{ ...b, lean: 0.10 + 0.22 * m, rightHand: [h[0] - 0.03, h[1], h[2]], rightPoint: [0.1, 0, 1], rightPalm: [0.8, -0.4, 0], look: [0, 0.25 - 0.5 * seen * (1 - m), 0] }, { smile: 0.5 * m }]; });
      act(sol, 9.6, (u, t) => { const b = standing(sol, t), h = sol.hip, proud = during(u, 0.2, 9.4, 0.5), nap = during(u, 5.4, 8.2, 0.5), o = sol.own(emil.place.x - 0.36, H(1.30), emil.place.z); return [blend(b, { ...b, leftHand: [-0.09, h + 0.24, 0.20], rightHand: nap > 0 ? mixV([0.09, h + 0.20, 0.23], o, nap) : [0.09, h + 0.20, 0.23], leftPoint: [-0.9, 0.1, 0.25], rightPoint: nap > 0.5 ? [0, 0.2, 1] : [0.9, 0.05, 0.25], leftPalm: [0, -0.2, -1], rightPalm: nap > 0.5 ? [0.6, 0.6, 0] : [0, -0.2, -1], leftElbow: [0.8, -1, 0.1], rightElbow: [-0.8, -1, 0.1], look: [0.05, -0.05, 0] }, proud), { smile: 0.6 * proud }]; });
      // Emil looks at it from below, from the side, and then does what has to be done
      act(emil, 11.8, (u, t) => { const b = emil.stands(t), w = foamed, up = lin(w / 0.5); cup.position.copy(cupAt); return [{ ...b, look: [0.10, track(u, [[0, 0.1], [4.5, 0.15], [9.4, 0.18 - 0.55 * up]]), 0], bend: 0.10 - 0.10 * up }, { oh: 0.45 * ease((u - 7) / 1.5) * up, smile: 0.2 }]; });
      act(emil, 9.6, (u, t) => {
        const b = emil.stands(t), side = during(u, 0.3, 1.8, 0.4), dip = track(u, [[2.0, 0], [3.1, 1, easeIn], [4.4, 1], [4.9, 0, easeOut]]); if (u > 3.0) foamed = Math.min(foamed, mix(tall, 0.05, ease((u - 3.0) / 1.2))); if (u > 4.2 && !beard.visible) beard.visible = true; const calm_ = during(u, 5.0, 9.4, 0.4), wipe = during(u, 8.0, 9.2, 0.3); if (u > 8.7) beard.visible = false;
        const h = emil.own(cupAt.x + 0.02, H(BARTOP + 0.035), cupAt.z); let p: ActorPose = { ...b, tip: -0.22 * side, look: [0.1, -0.10 * side, -0.20 * side] }; p = blend(p, { ...p, tip: 0, lean: 0.62, bend: 0.50, look: [0.05, 0.10, 0], rightHand: [h[0] - 0.05, h[1], h[2]], leftHand: [h[0] + 0.12, h[1], h[2]], leftPoint: [-0.4, 0, 1], rightPoint: [0.4, 0, 1], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0] }, dip);
        p = blend(p, { ...p, lean: 0, bend: 0.02, look: [track(u, [[5, 0], [6.4, 0], [6.8, 0.35], [7.6, 0.35], [8, 0]]), -0.08 + 0.07 * Math.sin(u * 5) * during(u, 5.4, 6.4), 0] }, calm_); p = blend(p, { ...p, rightHand: [-0.02, emil.hip + 0.60, 0.20], rightPoint: [0.8, 0.5, -0.1], rightPalm: [0, 0, -1], rightElbow: [-0.8, -0.8, 0.2] }, wipe); return [p, { smile: 0.35 * calm_ }]; });
      after(12.4, () => { for (const p of [mira, kofi, greta]) if (p.free) attend(p, head(emil), 5); }); void emptied; void t0; return 21.6;
    },
    end() { foamed = 0; beard.visible = false; cupAt.copy(COUNTER).x += 0.03; },
  });

  // ================================================================ Greta's die
  const die = thing(new THREE.BoxGeometry(0.034, 0.034, 0.034), mat(0xc92a1c, 0.28), 0.5, -3, 1.7), HAIR: V3 = [0.055, 0.185, 0.045]; { const pips = new Many(new THREE.Mesh(kit.keep(new THREE.SphereGeometry(0.0034, 8, 6)), mat(0xf6f0e4, 0.4)), 21), d = 0.0095; let i = 0; const face = (n_: V3, a: V3, b: V3, list: [number, number][]) => { for (const [p, q] of list) pips.set(i++, M4.makeTranslation(n_[0] * 0.0165 + (a[0] * p + b[0] * q) * d, n_[1] * 0.0165 + (a[1] * p + b[1] * q) * d, n_[2] * 0.0165 + (a[2] * p + b[2] * q) * d)); }; const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], m = (v: V3): V3 => [-v[0], -v[1], -v[2]], six: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]; face(Y, X, Z, six); face(m(Y), X, Z, [[0, 0]]); face(X, Y, Z, [[-1, -1], [1, 1]]); face(m(X), Y, Z, [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]]); face(Z, X, Y, [[-1, -1], [0, 0], [1, 1]]); face(m(Z), X, Y, [[-1, -1], [1, 1], [-1, 1], [1, -1]]); die.add(pips.group); offs.push(() => pips.dispose()); }
  die.name = 'die';
  let inHair = true, dieFree: ((t: number) => void) | null = null; const HQ = new THREE.Quaternion();
  const setDie = (t: number) => { if (dieFree) { dieFree(t); return; } die.visible = inHair && greta.actor.root.visible; const h = greta.actor.bones['head']!; h.updateWorldMatrix(true, false); die.position.set(...HAIR).applyMatrix4(h.matrixWorld); h.getWorldQuaternion(HQ); die.quaternion.copy(HQ).multiply(QQ.setFromEuler(EE.set(0.5, 0.6, 0.35))); };
  const HUB = { l: [-0.95, -1.48], r: [1.15, -1.50], c: [-0.12, -2.55] } as const satisfies Record<string, readonly [number, number]>;
  const way = (a: Place, b: Place): [number, number][] => { const front = (p: Place) => p.z > -1.75, h = (p: Place): [number, number] => [...(p.x < 0 ? HUB.l : HUB.r)] as [number, number]; if (front(a) && front(b)) return a.x * b.x < 0 ? [h(a), h(b)] : []; if (front(a)) return [h(a), [...HUB.c]]; if (front(b)) return [[...HUB.c], h(b)]; return Math.abs(a.x - b.x) > 1.4 && (a.x > 1.2 || b.x > 1.2) ? [[0.5, -3.7]] : []; };
  const SPOTS: Record<string, Place> = { rule: { x: 1.62, z: -1.78, yaw: PI }, shelfA: { x: 0.45, z: -4.62, yaw: PI }, shelfB: { x: 2.35, z: -4.55, yaw: PI }, shelfC: { x: -1.95, z: -4.62, yaw: PI }, corner: { x: 2.95, z: -3.55, yaw: -0.6 }, floor: { x: -0.05, z: -3.3, yaw: 0.5 }, tower: { x: -0.35, z: -3.15, yaw: -2.2 } };
  /** Bends down and looks about on the floor. */
  const stoop = (me: Person, d: number, u: number, t: number): ActorPose => { const b = standing(me, t), h = b.hips![1]; return { ...b, hips: [0, h - 0.30 * d, -0.20 * d], lean: 1.0 * d, bend: 0.05 + 0.40 * d, look: [0.55 * Math.sin(u * 1.7) * d, 0.1 - 0.30 * d, 0], leftHand: mixV(b.leftHand!, [0.17, h - 0.46, 0.20], d), rightHand: mixV(b.rightHand!, [-0.17, h - 0.46, 0.20], d), leftPalm: [0, -0.4, -1], rightPalm: [0, -0.4, -1], leftKnee: [0.3, 0, 1], rightKnee: [-0.3, 0, 1] }; };
  const seek = (me: Person) => { me.perform(4.6, (u, t) => ({ ...me.place, pose: stoop(me, during(u, 0.2, 4.4, 0.9), u, t), face: { sad: 0.4 } })); me.wait(1.6, (u, t) => { const b = standing(me, t); return { ...b, rightHand: mixV(b.rightHand!, [-0.13, me.hip + 0.70, 0.05], during(u, 0, 1.6, 0.4)), rightPoint: [0.6, 0.7, -0.1], rightPalm: [0.4, -0.3, -0.6], rightElbow: [-1, -0.1, 0.1] }; }, { sad: 0.5 }); };
  const rummage = (me: Person) => { me.loiter(6 + 5 * me.rnd(), (u, t) => { const b = standing(me, t), y = 1.15 + 0.25 * wander(t, 77, 0.2), s = 0.12 * Math.sin(u * 1.3); return { ...b, look: [s * 2, 0.1 + (1.25 - y) * 0.6, 0], rightHand: [-0.10 + s, y, 0.42], rightPoint: [0, 0.2, 1], rightPalm: [0.6, -0.6, 0], leftHand: [0.12 + s, y - 0.06, 0.42], leftPoint: [0, 0.2, 1], leftPalm: [-0.6, -0.6, 0] }; }); };
  let boxDown = false;
  greta.idle = () => {
    if (quiet > 0.5 || !busy.free(['lane'], 'greta')) { greta.loiter(1.5); return; } busy.claim('greta', ['lane']);
    const names = boxDown ? ['fix'] : ['rule', 'shelfA', 'shelfB', 'shelfC', 'corner', 'floor', 'tower'].filter((q) => Math.hypot(SPOTS[q]!.x - greta.place.x, SPOTS[q]!.z - greta.place.z) > 0.8), s = names[Math.floor(greta.rnd() * names.length)]!, to = s === 'fix' ? FIX : SPOTS[s]!;
    greta.walk({ via: way(greta.place, to), to, speed: 0.85 }); greta.next(() => busy.release('greta'));
    if (s === 'fix') tidy(); else if (/^shelf/.test(s)) rummage(greta); else if (inHair) seek(greta); else greta.loiter(6);
  };
  let hunts = 0;
  const hunt: Gag = scene({
    id: 'lost-die', duration: 22, side: -1, cues: ['miss', 'win'], uses: ['greta', 'theo', 'nadia', 'lane'], ready: () => greta.free && inHair && !boxDown,
    begin() {
      const last = hunts++ % 3 === 2, at = SPOTS['rule']!, w = planWalk({ from: greta.place, via: way(greta.place, at), to: at, speed: 0.95 }); let T = w.duration; greta.walk({ via: way(greta.place, at), to: at, speed: 0.95 });
      if (!last) { // under the table; the table is lower than she thinks
        greta.perform(7.6, (u, t) => { const d = track(u, [[0.2, 0], [1.4, 1], [3.6, 1], [3.95, 0.45, easeIn], [4.1, 0.62, easeOut], [4.9, 0.62], [5.9, 0]]), hurt = ease((u - 4.0) / 0.25) * (1 - ease((u - 7.0) / 0.5)), p = stoop(greta, d, u, t), hy = p.hips![1]; return { ...at, pose: blend(p, { ...p, rightHand: [-0.03, hy + 0.66 - 0.45 * d, 0.10 + 0.52 * d], rightPoint: [0.7, 0.5, -0.4], rightPalm: [0.2, -0.9, -0.2], rightElbow: [-1, 0.0, 0.2], look: [0, 0.1, 0.12], shrug: 0.5 }, hurt), face: { oh: during(u, 3.95, 4.8, 0.1), sad: hurt } }; });
        after(T + 3.95, () => show.jolt()); T += 7.6;
        greta.perform(4.4, (u, t) => { const b = standing(greta, t), h = greta.hip, up = during(u, 0.6, 2.4, 0.4), s = during(u, 2.6, 4.2, 0.4); return { ...at, pose: blend(blend(b, { ...b, look: [0.1, -0.55, 0] }, up), { ...b, leftHand: [0.34, h + 0.20, 0.26], rightHand: [-0.34, h + 0.20, 0.26], leftPalm: [0, 1, 0.1], rightPalm: [0, 1, 0.1], leftPoint: [0.5, 0.1, 0.8], rightPoint: [-0.5, 0.1, 0.8], leftGrip: 0.1, rightGrip: 0.1, shrug: 0.9, look: [0.3, 0, 0.1] }, s), face: { oh: 0.4 * up, sad: s } }; }); T += 4.4; // she looks at the ceiling, just in case
      } else { // gives up. Shakes her head.
        const no: Place = { x: 1.72, z: -1.80, yaw: -0.45 }; T += planWalk({ from: at, to: no, speed: 0.7 }).duration; greta.walk({ to: no, speed: 0.7 }); const T0 = T;
        greta.perform(9.4, (u, t) => { const b = standing(greta, t), shake = Math.sin(u * 9) * 0.42 * during(u, 1.2, 3.0, 0.3), see = ease((u - 3.4) / 0.4), joy = during(u, 6.2, 9.2, 0.3), h = greta.hip; const p: ActorPose = { ...b, look: [mix(shake, 0.25, see), 0.12 + 0.45 * see * (1 - joy), 0.05], bend: 0.05 + 0.18 * see * (1 - joy) }; return { ...no, pose: blend(p, { ...p, leftHand: [0.28, h + (0.84 + 0.03 * Math.sin(u * 12)) * greta.size, 0.10], rightHand: [-0.28, h + (0.84 - 0.03 * Math.sin(u * 12)) * greta.size, 0.10], leftPoint: [0.1, 1, 0], rightPoint: [-0.1, 1, 0], leftGrip: 0.85, rightGrip: 0.85, leftElbow: [1, -0.3, 0.1], rightElbow: [-1, -0.3, 0.1] }, joy), face: { sad: 0.8 * (1 - see), oh: see * (1 - joy), laugh: joy } }; });
        const DIE = new THREE.Vector3(1.52, H(0.017), -1.46);
        after(T0 + 2.5, () => { const t1 = now, from = die.position.clone(), F = Math.sqrt((2 * (from.y - H(0.015))) / 9.81); inHair = false; dieFree = (t) => { const u = t - t1; die.visible = true; if (u < F) { die.position.lerpVectors(from, V.set(mix(from.x, DIE.x, 0.35), from.y, mix(from.z, DIE.z, 0.35)), u / F); die.position.y = from.y + ballistic(u, 0); die.rotation.set(u * 7, u * 5, 0); } else { const v = u - F, q = 1 - Math.exp(-v * 2.2), x0 = mix(from.x, DIE.x, 0.35), z0 = mix(from.z, DIE.z, 0.35), hop = Math.abs(Math.sin(v * 7)) * 0.11 * Math.exp(-v * 2.6), sp = Math.max(0, 1 - v / 1.7); die.position.set(mix(x0, DIE.x, q), DIE.y + hop, mix(z0, DIE.z, q)); die.rotation.set(sp * sp * 9, 0.6 + sp * 3, 0); } }; });
        after(T0 + 6.2, () => { for (const p of [emil, sol, mira, kofi]) if (p.free) p.react('twenty', 0.2 + 0.4 * p.rnd()); }); T += 9.4;
        greta.perform(3.0, (u, t) => { const d = track(u, [[0.1, 0], [1.1, 1], [1.5, 1], [2.6, 0]]), p = stoop(greta, d, 0, t); if (u > 1.3) { dieFree = null; } return { ...no, pose: { ...p, look: [0.1, 0.1 - 0.2 * d, 0], rightHand: mixV(p.rightHand!, greta.own(DIE.x, H(0.05), DIE.z, no), d), rightPoint: [0, -0.8 * d, 1] }, face: { smile: 1 } }; }); T += 3.0;
        after(75, () => { inHair = true; }); // it will happen again
      } return T;
    },
  });

  // ================================================================ the cat on the shelves
  const SHELF = 2.062, catWho = { x: 2.4, yaw: -PI / 2, walk: 0, ph: 0 }, boxSrc = props.scene.getObjectByName('box2')!, gameBox = new THREE.Group(); gameBox.name = 'shelf-box'; gameBox.add(kit.copy(boxSrc)); kit.ambient(gameBox, light(1.1, -5, 1.6), 0.5); gameBox.traverse((c) => { c.frustumCulled = false; }); root.add(gameBox);
  const BOX = new THREE.Vector3(1.14, H(SHELF), -5.10), cards = new Many(new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.082, 0.120).rotateX(-PI / 2)), mat(0xffffff, 0.6, { side: THREE.DoubleSide })), 36); kit.ambient(cards.group, light(1.1, -4.4, 1.7), 0.5); root.add(cards.group);
  { const c = new THREE.Color(), pal = [0xffffff, 0xf2e6c4, 0xe2553a, 0xffd25a]; for (let i = 0; i < 36; i++) cards.meshes[0]!.mesh.setColorAt(i, c.set(pal[i % 4]!)); }
  let boxFall = -1, swept = 0, catLook: Turn = [0, 0, 0], catPaw = 0, catGo: { from: number; to: number; at: number; dur: number } | null = null, catNext = 4, catTurn = -PI / 2;
  const landed = Math.sqrt((2 * (SHELF - 0.02)) / 9.81), FIX: Place = { x: 1.02, z: -4.02, yaw: PI };
  const setBox = (t: number) => {
    const u = boxFall < 0 ? -1 : t - boxFall; if (u < 0) { gameBox.position.copy(BOX); gameBox.rotation.set(0, 0.12, 0); }
    else { const q = Math.min(u, landed), a = Math.max(0, u - landed); gameBox.position.set(BOX.x, Math.max(H(0.002), BOX.y - 4.905 * q * q) + (a > 0 && a < 0.2 ? 0.05 * Math.sin((a / 0.2) * PI) : 0), BOX.z + 0.24 + 0.42 * q + 0.10 * (1 - Math.exp(-a * 6))); gameBox.rotation.set(mix(q * 5.0, PI, lin(a / 0.12) + (u < landed ? 0 : 0)), 0.12 + q, 0); if (u >= landed) gameBox.position.y += 0.074; }
    for (let i = 0; i < 36; i++) {
      const r = (q: number) => { const w = Math.sin(i * 45.17 + q * 91.3) * 43758.5453; return w - Math.floor(w); }, v = u - 0.12 - 0.22 * r(7); if (v < 0 || i / 36 < swept) { cards.set(i, null); continue; }
      const top = SHELF - 0.02 - 1.4 * (0.12 + 0.22 * r(7)) ** 2 * 4.9, a = r(2) * 6.28, rise = 0.10 + 0.32 * r(1), tr = 0.38, sink = 0.42 + 0.30 * r(3), T = tr + (top + rise) / sink, w = Math.min(v, T), y = v < tr ? top + rise * Math.sin((v / tr) * PI / 2) : Math.max(0.003 + i * 0.0004, top + rise - (v - tr) * sink), out = (0.20 + 0.75 * r(4)) * (1 - Math.exp(-w * 1.6)), fl = v < T ? 1 : 0, s1 = Math.sin(w * (4 + 3 * r(5)) + i), left = lin(T - w);
      cards.set(i, M4.compose(V.set(BOX.x + Math.cos(a) * out + 0.10 * s1 * left, H(y), BOX.z + 0.42 + (0.5 + 0.5 * Math.sin(a)) * out * 0.8 + 0.07 * Math.cos(w * 4 + i) * left), QQ.setFromEuler(EE.set(fl * 0.8 * s1, a + w * 1.5 * r(6), fl * 0.7 * Math.cos(w * 5 + i), 'YXZ')), ONE));
    }
  };
  /** Greta puts it all back. */
  const tidy = () => {
    greta.perform(6.4, (u, t) => { const d = Math.max(during(u, 0.2, 2.9, 0.7), during(u, 3.1, 6.2, 0.7)), p = stoop(greta, d, u, t); swept = Math.max(swept, lin((u - 0.9) / 4.6)); return { ...FIX, pose: { ...p, rightHand: mixV(p.rightHand!, [-0.12 + 0.16 * Math.sin(u * 3), 0.05, 0.46], d), rightPoint: [0, -0.8 * d, 1] } }; });
    const near: Place = { x: 1.14, z: -4.56, yaw: PI }; let lifted = false; greta.walk({ to: near, speed: 0.6 });
    greta.perform(4.0, (u, t) => { const b = standing(greta, t), g = track(u, [[0, 0], [0.4, 0.1], [2.2, 1], [2.8, 1], [3.8, 0]]), y = mix(0.95, SHELF - FLOOR * 0 + 0.03, g), h: V3 = [0.13, y, mix(0.28, 0.46, g)]; const hold = u < 2.7; if (hold && boxDown) { lifted = true; gameBox.userData['held'] = [near.x, H(y - 0.02), near.z - mix(0.34, 0.50, g)]; } if (u >= 2.7 && lifted) { lifted = false; boxDown = false; boxFall = -1; swept = 0; gameBox.userData['held'] = null; } return { ...near, pitch: [0.35 * g, 0.35 * g], pose: { ...b, hips: [0, b.hips![1] + 0.03 * g, 0], leftHand: h, rightHand: [-h[0], h[1], h[2]], leftPoint: [-0.1, 0.4, 1], rightPoint: [0.1, 0.4, 1], leftPalm: [-0.6, 0.7, 0], rightPalm: [0.6, 0.7, 0], look: [0, -0.5 * g, 0] } }; });
    greta.wait(1.4, (u, t) => { const b = standing(greta, t); return { ...b, look: [track(u, [[0, 0], [0.4, -0.5], [1.4, -0.5]]), -0.45, 0] }; }, { sad: 0.4 });
  };
  let shoves = 0;
  const shove: Gag = { id: 'cat-and-box', duration: 17, side: -1, cues: ['twenty', 'miss'], uses: ['cat'], ready: () => !boxDown && boxFall < 0 && !catGo,
    play(t) {
      // walks up to it, thinks, one careful push. Everybody is looking. The paw goes back. And then, not looking at it at all
      if (t < 0.05) { catFrom = catWho.x; shoves++; } const s = BOX.x + 0.42; catWho.x = track(t, [[0, catFrom], [3.4, s]]); catWho.walk = t < 3.4 ? lin(Math.abs(catFrom - s) * 3) * lin((3.4 - t) * 3) * lin(t * 3) : 0; catWho.ph += 0; catTurn = t < 3.2 ? (catFrom > s ? -PI / 2 : PI / 2) : -PI / 2 + 0.45 * ease((t - 3.2) / 0.6);
      catPaw = during(t, 4.4, 6.0, 0.35) + track(t, [[8.6, 0], [9.1, 0.8], [9.5, 1.25, easeIn], [10.0, 0.9], [10.6, 0]]); const nudge = track(t, [[4.8, 0], [5.4, 1], [9.2, 1], [9.5, 2.2, easeIn]]);
      catLook = t < 6 ? [0.25, -0.1, 0] : t < 8.4 ? [0.1, 1.0 * ease((t - 6) / 0.35), 0] : t < 10 ? [-0.1, 1.0, 0] : [track(t, [[10, -0.1], [10.5, 0.55], [14, 0.55], [14.6, 0]]), 0.75, 0.15 * during(t, 11, 13)];
      BOX.z = -5.10 + 0.045 * Math.min(1, nudge) + 0.10 * Math.max(0, nudge - 1); if (t >= 9.5 && boxFall < 0) { boxFall = now; boxDown = true; swept = 0; }
      if (t > 5.6 && t < 5.7) for (const p of [mira, kofi, emil, sol]) if (p.free) attend(p, new THREE.Vector3(1.4, H(SHELF + 0.2), -5.1), 2.6); if (t > 10.1 && t < 10.2) for (const p of [mira, kofi, emil, sol, greta]) if (p.free) { attend(p, new THREE.Vector3(1.1, H(0.9), -4.7), 3.5); p.react('miss', 0.1 + 0.4 * p.rnd()); }
    },
    reset() { catPaw = 0; catLook = [0, 0, 0]; BOX.z = -5.10; catNext = now + 5; } };
  let catFrom = 0;
  const setCat = (dt: number, t: number) => {
    if (busy.free(['cat'])) { // strolls along the top of the shelves, stops, looks down on everybody
      if (catGo) { const u = (t - catGo.at) / catGo.dur; catWho.x = mix(catGo.from, catGo.to, u); catWho.walk = lin(Math.min(u, 1 - u) * catGo.dur * 3); if (u >= 1) { catGo = null; catWho.walk = 0; catNext = t + 5 + 9 * greta.rnd(); } }
      else { const w = wander(t, 95, 0.12), side = Math.sign(Math.sin(catTurn)) || 1; catLook = [0.12 + 0.18 * wander(t, 96, 0.15), side < 0 ? 0.55 + 0.6 * w : -0.55 + 0.6 * w, 0]; if (t > catNext && quiet < 0.5) { let to = -2.3 + 5.4 * greta.rnd(); if (Math.abs(to - catWho.x) < 0.8) to = catWho.x > 0.4 ? -1.8 : 2.6; if (Math.abs(to - BOX.x) < 0.5) to += 0.9; catGo = { from: catWho.x, to, at: t, dur: Math.abs(to - catWho.x) / 0.34 }; } }
      const want = catGo ? (catGo.to > catGo.from ? PI / 2 : -PI / 2) : catTurn; catTurn += (want - catTurn) * (1 - Math.exp(-dt * 5)); if (catGo) catLook = [0.05, 0, 0];
    }
    catWho.ph += catWho.walk * dt * 0.34 / 0.40; const hop = Math.abs(catWho.x - BOX.x) < 0.36 && boxFall < 0 && catGo ? 0.075 * during(0.36 - Math.abs(catWho.x - BOX.x), 0.02, 9, 0.12) : 0;
    const q = trot(catWho.ph, catWho.walk, 0.40); delete q['footL']; delete q['footR']; const tw = Math.sin(t * 1.7) * 0.3; q['neck'] = [catLook[0] * 0.5, (catLook[1] ?? 0) * 0.5, 0]; q['head'] = [catLook[0] * 0.5, (catLook[1] ?? 0) * 0.6, catLook[2] ?? 0]; q['tail1'] = [-0.2, 0.2 * tw, 0]; q['tail2'] = [0, 0.4 * tw, 0]; q['tail3'] = [0.1, 0.5 * Math.sin(t * 1.7 - 0.6) * 0.3, 0]; q['tail4'] = [0.2, 0.6 * Math.sin(t * 1.7 - 1.2) * 0.3, 0];
    if (catPaw > 0) { q['armR'] = [-1.15 * catPaw, 0.25 * catPaw, 0]; q['foreR'] = [0.35 * catPaw, 0, 0]; q['pawR'] = [0.3 * catPaw, 0, 0]; }
    cat.pose(q); cat.place(catWho.x, H(SHELF) + hop, -5.19, catTurn);
  };

  // ================================================================ the street
  hugo.idle = () => { const right = hugo.place.x > 0; hugo.wait(3 + 12 * hugo.rnd()); hugo.walk({ to: { x: right ? -7.5 : 7.5, z: 4.40 + 0.35 * hugo.rnd() }, speed: 1.15 + 0.3 * hugo.rnd() }); };
  const mirror: Gag = scene({
    id: 'window-mirror', duration: 24, side: 1, cues: ['miss', 'win'], uses: ['hugo'], ready: () => Math.abs(hugo.place.x) > 6.5 && hugo.doing <= 2,
    begin() {
      hugo.stop(); const s = Math.sign(hugo.place.x), at: Place = { x: 0.23, z: 4.18, yaw: PI }, o = { to: at, via: [[s * 1.4, 4.4]] as [number, number][], speed: 1.35 }, T = planWalk({ ...o, from: hugo.place }).duration; hugo.walk(o); const h = hugo.hip, sz = hugo.size;
      hugo.perform(12.4, (u, t) => {
        const b = standing(hugo, t), hair = during(u, 0.4, 2.8, 0.4), teeth = during(u, 3.0, 5.4, 0.4), tie = during(u, 5.6, 7.6, 0.4), caught = ease((u - 8.4) / 0.12), look: V3 = [0.25 * Math.sin(u * 2.4) * hair + 0.3 * Math.sin(u * 2.2) * teeth, 0.10 * hair - 0.12 * teeth, 0.12 * Math.sin(u * 2.4) * (hair + teeth)]; let p: ActorPose = { ...b, look, lean: 0.14 * teeth + 0.05 * hair };
        p = blend(p, { ...p, rightHand: [-0.09 + 0.05 * Math.sin(u * 4), h + 0.71 * sz, 0.11], rightPoint: [0.7, 0.45, -0.5], rightPalm: [0.3, -0.6, -0.6], rightElbow: [-1, 0, 0.2] }, hair); p = blend(p, { ...p, rightHand: [-0.03, h + 0.56 * sz, 0.20], rightPoint: [0.6, 0.7, -0.3], rightPalm: [0, 0, -1], rightGrip: 0.7, rightElbow: [-0.8, -0.8, 0.2] }, teeth); p = blend(p, { ...p, rightHand: [-0.03, h + 0.42 * sz, 0.17], leftHand: [0.03, h + 0.36 * sz, 0.17], rightPoint: [0.7, 0.6, -0.1], leftPoint: [-0.7, 0.4, 0], rightPalm: [0, 0, -1], leftPalm: [0, 0, -1] }, tie);
        p = blend(p, { ...b, lean: 0, bend: 0, look: [track(u, [[8.4, 0], [9.6, 0], [9.9, 0.45], [10.6, 0.45], [10.9, -0.35], [11.6, -0.35], [12, 0]]), 0.02, 0] }, caught); return { ...at, pose: p, face: { laugh: 0.75 * teeth, smile: 0.3 * hair, oh: 0.8 * during(u, 8.4, 10.2, 0.12) } };
      });
      hugo.perform(1.6, (u, t) => { const b = standing(hugo, t), c = during(u, 0, 1.5, 0.3); return { ...at, pose: { ...b, look: [0, 0.2 * c, 0], rightHand: mixV(b.rightHand!, [-0.03, h + 0.50 * sz, 0.20], c), rightPoint: [0.7, 0.6, -0.1], rightPalm: [0, 0, -1], rightGrip: 0.8, shrug: 0.3 * c } }; });
      const e = { x: -s * 7.5, z: 4.45 }, back = { via: [[-s * 1.2, 4.42]] as [number, number][], to: e, speed: 1.5 }; hugo.walk(back); return T + 14.2 + Math.min(6, planWalk({ ...back, from: at }).duration);
    },
  });

  // ================================================================ once in a long while the whole cafe stops and looks at you
  let pace = 1, staring = false; const EYE = new THREE.Vector3(0, 0.46, 0.66), all = [mira, kofi, sol, emil, greta];
  const stop: Gag = { id: 'everybody-stops', duration: 7, side: -1, rare: true, uses: ['mira', 'kofi', 'sol', 'emil', 'greta', 'theo', 'nadia', 'cat', 'waiter', 'lane'], ready: () => all.every((p) => p.free) && fallAt < 0,
    play(t) {
      staring = t < 5.3; if (t < 0.05) all.forEach((p, i) => after(0.1 + i * 0.05, () => { p.look(EYE); gaze.delete(p); })); show.stare(ease((t - 0.1) / 0.45) * (1 - ease((t - 5.2) / 0.5))); pace = t > 1.1 && t < 5.1 ? 0 : 1; catLook = [0.35, (Math.sin(catTurn) < 0 ? 1.2 : -1.2) * ease(t / 0.5) * (1 - ease((t - 5.2) / 0.6)), 0]; catWho.walk = 0;
    }, reset() { pace = 1; staring = false; show.stare(0); for (const p of all) p.look(null); } };

  // ================================================================ every frame
  const everybody = [mira, kofi, sol, emil, greta, hugo], shadows = everybody.map(() => k.shadow()); let begun = false, nextLook = 5;
  const update = (dt: number, t: number, calm: boolean) => {
    now = t; quiet += ((calm ? 1 : 0) - quiet) * (1 - Math.exp(-dt * 1.5));
    if (!begun) { begun = true; for (const p of everybody) p.actor.root.visible = true; cat.root.visible = true; for (const [p, s] of [[mira, MIRA], [kofi, KOFI]] as const) { p.seat = s; p.place = s; } nextLook = t + 5; catNext = t + 4; }
    for (let i = later.length - 1; i >= 0; i--) if (later[i]!.at <= t) later.splice(i, 1)[0]!.fn();
    for (const [p, until] of gaze) if (t > until) { p.look(null); gaze.delete(p); }
    if (t > nextLook) { nextLook = t + 5 + 7 * emil.rnd(); const who = all[Math.floor(emil.rnd() * 5)]!; if (who.free && Math.abs(who.place.x) < 5) attend(who, who === emil && emil.rnd() < 0.5 ? head(sol) : BOARD, 1.6 + 2 * emil.rnd()); }
    if (!staring) for (const p of [mira, kofi]) if (!gaze.has(p) && fallAt < 0 && pace) p.look(topAt); else if (fallAt >= 0 && !gaze.has(p)) p.look(null);
    everybody.forEach((p, i) => { p.update(dt, t); const r = p.actor.root.position; p.actor.root.visible = !(Math.abs(r.x) > 1.95 && Math.abs(r.z) < 0.6); shadows[i]!(r.x, r.z, p === hugo ? 0 : p.seat ? 0.7 : 0.62, p.seat ? 0.8 : 0.5, p.actor.root.rotation.y, 0.008 + i * 0.0006); });
    setBlocks(t); setCat(dt, t); setBox(t); const h = gameBox.userData['held'] as V3 | null | undefined; if (h) { gameBox.position.set(...h); gameBox.rotation.set(0, 0.12, 0); }
    emilCup.update(dt, emil.free); emilCup.place(); foam.visible = foamed > 0.004; if (foam.visible) { const l = foamed > 0.2 ? 0.05 * foamed * Math.sin(t * 2.6) : 0; foam.position.set(cup.position.x, cup.position.y + 0.048, cup.position.z); foam.rotation.set(l, 0, l * 0.8); foam.scale.set(0.043 + 0.018 * Math.min(1, foamed * 2), foamed, 0.043 + 0.018 * Math.min(1, foamed * 2)); }
    pot.visible = potHeld; sol.actor.world('finger3-2_L', V); sol.actor.world('finger1-3_L', W); V.lerp(W, 0.5); pot.position.set(V.x, V.y - 0.06, V.z); pot.rotation.set(0, sol.actor.root.rotation.y, foamed > 0.005 && cupAt.x < -3.0 ? 0.9 : 0, 'YXZ'); steamFrom.set(V.x + 0.02, V.y + 0.05, V.z); setSteam(t); setDie(t);
    k.relight(t);
  };
  let cost = 0, frames = 0; const timed = (dt: number, t: number, calm: boolean) => { const a = performance.now(); update(dt, t, calm); cost += performance.now() - a; frames++; };
  Object.assign(globalThis, import.meta.env.DEV ? { floor: { all, hugo, set n(v: number) { n = v; }, get n() { return n; }, set cups(v: number) { cups = v; }, set hunts(v: number) { hunts = v; }, get cost() { return cost / frames; } } } : {});
  return {
    gags: [wobbles, falls, cappuccino, hunt, shove, mirror, stop], get pace() { return pace; }, update: import.meta.env.DEV ? timed : update,
    cue(kind) { for (const p of all) if (p.free && p.rnd() < 0.8) { attend(p, BOARD, 3); p.react(kind, 0.2 + 0.7 * p.rnd()); } },
    dispose() { for (const f of offs) f(); k.spots.dispose(); blocks.dispose(); cards.dispose(); root.traverse((o) => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); },
  };
}
