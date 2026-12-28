/** Outside the left window: Grandpa and his garden, seen through the lace. */
import * as THREE from 'three';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { mix, type Busy, type Gag } from './gags.ts';
import type { Actor, ActorPose } from './people.ts';
import { Person, during, seeded, standing, type Face } from './life.ts';
import { Parts } from './bar.props.ts';
import { over } from './hands.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, GROUND = FLOOR - 0.17, Z = -3.72, L = -3.7, R = -0.15;
export interface Garden { gags: Gag[]; opa: Person; /** Back to the garden after he has been indoors. */ home(): void; putAway(): void; update(dt: number, t: number): void; show(on: boolean): void }

export function garden(kit: Kit, root: THREE.Object3D, actor: Actor, busy: Busy, cube: AmbientCube, eye: THREE.Vector3): Garden {
  actor.root.position.set(L, GROUND, Z); const opa = new Person(actor, { x: L, z: Z, yaw: PI / 2 }, 5), rnd = seeded(61), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), lit = (p: Parts) => { const m = new THREE.Mesh(kit.keep(p.geometry()), mat); kit.ambient(m, cube, 0.4); m.visible = false; m.frustumCulled = false; root.add(m); return m; };
  type C = [number, number, number, number]; const wood: C = [0.42, 0.26, 0.12, 1], steel: C = [0.35, 0.36, 0.38, 1], red: C = [0.40, 0.05, 0.03, 1];
  // rake over the shoulder; shears; a ladder far too long
  const rake = new Parts().lathe([[0.011, -0.55], [0.012, 0], [0.012, 0.75], [0, 0.755]], wood, undefined, 8).box(0.34, 0.018, 0.02, steel, 0, 0.75, 0); for (let i = 0; i < 9; i++) rake.box(0.006, 0.006, 0.07, steel, -0.155 + i * 0.039, 0.75, 0.035); const rakeM = lit(rake);
  const blade = (s: number) => new Parts().box(0.022, 0.24, 0.004, steel, s * 0.012, 0.13, 0.002 * s).box(0.022, 0.21, 0.018, red, s * 0.012, -0.11, 0), shears = [lit(blade(1)), lit(blade(-1))];
  const LEN = 10.8, lp = new Parts(); for (const s of [-1, 1]) lp.box(LEN, 0.062, 0.026, wood, 0, s * 0.17, 0); for (let i = 0; i < 36; i++) lp.lathe([[0.013, -0.17], [0.013, 0.17]], wood, new THREE.Matrix4().makeTranslation(-LEN / 2 + 0.15 + i * 0.30, 0, 0), 8); const ladder = lit(lp);
  rakeM.name = 'rake'; ladder.name = 'ladder'; for (const s of shears) s.name = 'shears';
  // a rose bush that needs him, just under the window line
  const bush = new Parts(), q = new THREE.Quaternion(), up = new THREE.Vector3(1, 1, 1), hr = seeded(7); // leaves by the hundred, a few blooms
  for (let i = 0; i < 620; i++) { const a = hr() * PI * 2, e = Math.acos(2 * hr() - 1), r = 0.55 + 0.45 * Math.sqrt(hr()), n = 0.72 + 0.28 * Math.sin(a * 3 + e * 4), k = 0.55 + 0.75 * hr(), s = 0.020 + 0.016 * hr(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -s, 0, s * 0.6, 0, s * 0.25, 0, s * 1.2, 0, -s * 0.6, 0, s * 0.25], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); bush.add(g, [0.075 * k, 0.125 * k, 0.038 * k, 1], new THREE.Matrix4().compose(new THREE.Vector3(-0.98 + 0.34 * r * n * Math.sin(e) * Math.cos(a), H(1.02) + 0.20 * r * n * Math.cos(e), -3.50 + 0.18 * r * Math.sin(e) * Math.sin(a)), q.setFromEuler(new THREE.Euler(hr() * 6, hr() * 6, hr() * 6)), up)); }
  for (let i = 0; i < 9; i++) { const x = -0.98 + 0.52 * (hr() - 0.5), y = H(1.02) + 0.13 * hr() + 0.03; for (let k = 0; k < 3; k++) bush.add(new THREE.SphereGeometry(0.019 - 0.004 * k, 7, 5), [0.40 - 0.09 * k, 0.045, 0.075, 1], new THREE.Matrix4().makeTranslation(x + 0.006 * Math.cos(k * 2), y + 0.007 * k, -3.36 + 0.006 * Math.sin(k * 2))); } const roses = lit(bush); roses.visible = true;
  let tool: 'rake' | 'shears' | null = null, now = 0, snipT = 0, on = true;
  const rakeWear = (p: ActorPose): ActorPose => ({ ...p, rightHand: [-0.17, 1.33, 0.17], rightPoint: [0.1, 0.8, 0.5], rightPalm: [0.9, 0, 0], rightGrip: 0.85, rightElbow: [-0.5, -1, 0] });
  const place = () => {
    rakeM.visible = on && tool === 'rake'; for (const s of shears) s.visible = on && tool === 'shears';
    if (tool === 'rake') { const h = actor.world('finger3-1_R', new THREE.Vector3()), y = actor.root.rotation.y; rakeM.position.copy(h); rakeM.rotation.set(-0.95, y, 0, 'YXZ'); }
    if (tool === 'shears') { const l = actor.world('finger3-1_L', new THREE.Vector3()), r = actor.world('finger3-1_R', new THREE.Vector3()), m = l.clone().add(r).multiplyScalar(0.5), a = 0.12 + 0.42 * (0.5 + 0.5 * Math.sin(snipT * 6.5)), y = actor.root.rotation.y; shears.forEach((s, i) => { s.position.set(m.x + Math.sin(y) * 0.17, m.y + 0.01, m.z + Math.cos(y) * 0.17); s.rotation.set(PI / 2 - 0.15, y, 0, 'YXZ'); s.rotateZ((i ? 1 : -1) * a * 0.5); }); }
  };
  const wave = (u: number, t: number): ActorPose => { const k = during(u, 0.3, 3.0, 0.4), s = standing(opa, t); return { ...s, look: [0, 0.02, 0.06 * k], leftHand: [mix(0.23, 0.34, k), mix(0.86, 1.62 + 0.03 * Math.sin(u * 9), k), mix(0.07, 0.20, k)], leftPoint: [0.35 * Math.sin(u * 9) * k, mix(-1, 1, k), 0.1], leftPalm: [0, 0, 1], leftGrip: 0.1, leftElbow: [1, -0.6, 0] }; };
  const pass = () => { const right = opa.place.x < -2, to = right ? R : L; tool = 'rake'; const off = opa.wear(rakeWear, 0.2); if (rnd() < 0.55) opa.walk({ to: { x: -1.45 + 0.4 * rnd(), z: Z, yaw: 0.15 }, speed: 0.75 }).next(() => opa.look(eye)).wait(3.4, wave, { smile: 1 }).next(() => opa.look(null)); opa.walk({ to: { x: to, z: Z, yaw: right ? -PI / 2 : PI / 2 }, speed: 0.75 }).next(() => { off(); tool = null; busy.release('life:opa'); }); };
  const trim = () => {
    tool = null; opa.walk({ to: { x: -1.34, z: Z + 0.02, yaw: 1.15 }, speed: 0.8 }).next(() => { tool = 'shears'; }).wait(13, (u, t) => { snipT = u; const s = standing(opa, t), k = during(u, 0.2, 12.8, 0.5), o = 0.5 + 0.5 * Math.sin(u * 6.5), admire = during(u, 7.2, 9.4, 0.5), w = 0.055 + 0.05 * o * (1 - admire), y = 1.20 + 0.05 * Math.sin(u * 0.9); const p: ActorPose = { ...s, lean: 0.10 - 0.12 * admire, bend: 0.16 - 0.10 * admire, look: [0.10 * Math.sin(u * 0.9), 0.36 - 0.12 * admire, 0.22 * admire] }; return over(p, { leftHand: [w, y, 0.30], rightHand: [-w, y, 0.30], leftPoint: [-0.1, 0.1, 1], rightPoint: [0.1, 0.1, 1], leftPalm: [-1, 0, 0], rightPalm: [1, 0, 0], leftGrip: 0.8, rightGrip: 0.8 }, k); }, (u): Face => ({ smile: 0.7 * during(u, 7.4, 9.6, 0.4) }))
      .next(() => { tool = null; }).walk({ to: { x: rnd() < 0.5 ? L : R, z: Z, yaw: PI / 2 }, speed: 0.8 }).next(() => busy.release('life:opa'));
  };
  opa.idle = (me) => { if (!on || busy.wanted.has('opa') || !busy.free(['opa']) || rnd() < 0.35) { me.loiter(3 + 5 * rnd()); return; } busy.claim('life:opa', ['opa']); if (rnd() < 0.5) pass(); else trim(); };

  /** The front end of the ladder. The ladder. The ladder. The other end of the ladder. */
  const long: Gag = {
    id: 'long-ladder', duration: 20, side: -1, cues: ['twenty', 'win'], uses: ['opa', 'lane'],
    play(t) {
      opa.held = true; tool = null; const v = 0.80, x0 = -3.1, front = x0 + v * Math.min(t, 14.4), rear = front - LEN + 1.0, second = t > 6.5; // the same man, honestly, at both ends
      const go = t < 14.4 ? 1 : 0, leave = Math.max(0, t - 18.2) * 0.9, x = second ? rear + leave : front, step = (second ? rear + leave : front) / 1.35; const moving = go || t > 18.2 ? 1 : 0, s = standing(opa, now), a = step * PI * 2, hip = opa.hip;
      let p: ActorPose = { ...s, hips: [0, hip - 0.02 * moving + 0.014 * Math.cos(a * 2) * moving, 0], leftFoot: [0.09, 0, Math.cos(a) * 0.28 * moving], rightFoot: [-0.09, 0, -Math.cos(a) * 0.28 * moving], twist: -0.08 * Math.cos(a) * moving, look: [0, 0.05, 0] };
      p = { ...p, rightHand: [-0.20, 1.47, 0.22], rightPoint: [0.2, 0.5, 0.8], rightPalm: [0.8, 0.2, 0], rightGrip: 0.6, rightElbow: [-0.8, -0.8, 0] }; actor.root.position.set(x, GROUND, Z); actor.root.rotation.y = PI / 2; let f: Face = {};
      if (second) { const see = during(t, 14.6, 18.0, 0.4); p.look = [-1.15 * see, 0.02, 0.05 * see]; p.shrug = 0.9 * during(t, 15.9, 17.4, 0.3); p.twist = -0.35 * see; p = over(p, { leftHand: [0.34, 1.22, 0.24], leftPoint: [0.6, 0.2, 0.7], leftPalm: [0, 1, 0], leftGrip: 0.1, leftElbow: [0.8, -1, 0] }, during(t, 15.7, 17.6, 0.35)); f = { smile: see, oh: 0.4 * during(t, 14.8, 15.6, 0.2) }; } else { const greet = during(t, 1.2, 4.6, 0.5); p.look = [-1.0 * greet, 0.02, 0]; f = { smile: greet }; }
      opa.show({ x, z: Z, yaw: PI / 2, pose: p, face: f }, now); ladder.visible = true; const sx = front + 0.55 - LEN / 2 + leave; ladder.position.set(sx, H(1.30) + 0.012 * Math.sin(t * 5) * moving, Z + 0.20); ladder.rotation.set(0.10, 0, 0.012 * Math.sin(t * 2.5) * moving);
    },
    reset() { ladder.visible = false; opa.stop(); opa.place = { x: L, z: Z, yaw: PI / 2 }; opa.held = false; },
  };
  return { gags: [long], opa, home() { opa.stop(); opa.place = { x: L, z: Z, yaw: PI / 2 }; actor.root.position.y = GROUND; opa.held = false; }, putAway() { tool = null; place(); }, show(v) { on = v; actor.root.visible = v; roses.visible = v; if (!v) { rakeM.visible = ladder.visible = false; for (const s of shears) s.visible = false; } }, update(dt, t) { now = t; opa.update(dt, t); place(); } };
}
