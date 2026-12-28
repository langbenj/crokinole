/** Street and door comedy. Nearly all of it is about weather and doors. */
import * as THREE from 'three';
import { FLOOR, type AmbientCube, type Kit } from './kit.ts';
import { clamp01, easeBack, easeIn, easeOut, mix, smooth, track, type Gag } from './gags.ts';
import { blend, type ActorPose } from './people.ts';
import type { Beast } from './beast.ts';
import type { BarShared } from './bar.shared.ts';
import { during, Person, planWalk, type Place } from './life.ts';
import type { StreetPane } from './bar.street.glass.ts';
import { stroll } from './bar.street.walk.ts';
import { rod, rowingBoat, type Umbrella } from './bar.street.things.ts';
import { hang, PAVE, ride, ROAD, type Outsider, type Street } from './bar.street.world.ts';
import { DOOR, wayIn, type Door } from './bar.street.door.ts';
import { Marks, type Drops } from './bar.street.drops.ts';

const PI = Math.PI;
export interface Cast { push: Outsider; ada: Outsider; kid: Outsider; bram: Outsider; lena: Outsider; ken: Outsider; dog: Beast; brolly: Umbrella; lenaBrolly: Umbrella }

export function streetGags(kit: Kit, st: Street, cast: Cast, panes: StreetPane[], water: Drops, door: Door, shared: BarShared, inWater: Drops, root: THREE.Object3D): { gags: Gag[]; update(dt: number, t: number): void } {
  const Y = PAVE, R = PI / 2, now = () => st.t, noise = (x: number, y: number, z: number, loud: number) => shared.bus.emit('noise', { x, y, z, loud });
  /** Marks on the glass; they fade by themselves. */
  const print = { k: 0, x: 0, y: 0 }, paws = { k: 0, a: 0, b: 0, y: 0 }, fog = [0, 1, 2].map(() => ({ k: 0, x: 0, y: 0, r: 0.1, hold: 0 })); let sheet = 0;
  const breath = (i: number, x: number, y: number, r: number, k: number) => { const f = fog[i]!; f.x = x; f.y = y; f.r = r; f.k = Math.max(f.k, k); f.hold = 1.5; };
  const off = (o: Outsider) => { o.show(false); };
  const lit = (o: Outsider, z: number, extra = 0) => o.light(1 + extra + 0.9 * st.beam(o.actor.root.position.x, z));
  const V = new THREE.Vector3();

  // ---------------------------------------------------------------- the wind and the umbrella: three evenings in the life of one umbrella
  let round = 0; const U = cast.brolly, bram = cast.bram, bw = bram.walker, BZ = -6.35, tumble = new THREE.Vector3();
  const loose = (x: number, h: number, a: number, t: number) => { U.root.visible = true; U.root.position.set(x, Y + h, BZ - 0.25); U.root.rotation.set(0.5 + a * 0.35, 0.6, -a, 'YXZ'); U.shape(1, 0.25, 0, Math.sin(t * 22)); };
  const wind: Gag = {
    id: 'umbrella', duration: 13, side: 0, cues: ['miss'], uses: ['street-bram'],
    play(t) {
      bram.show(true); lit(bram, BZ);
      if (round === 0) { // it goes
        st.gust = track(t, [[1.6, 0], [2.5, 1.3], [4.8, 1.6], [6.0, 0.3], [8, 0]]);
        const a = stroll(t, 0, 2.7, 3.35, 0.4), back = track(t, [[2.9, 0], [3.5, 0.42], [4.0, 0.36], [4.65, 0.78]]), c = stroll(t, 8.6, 3.2, 3.6, 0.5), x = -1.7 + a.s + back + c.s;
        bw.place(x, Y, BZ, R); const pull = track(t, [[2.55, 0], [2.8, 1, easeOut], [4.7, 1], [4.8, 0]]), wr = Math.sin(t * 9) * pull;
        let p = bw.pose(a.s + c.s - back, { k: Math.max(a.k, c.k, during(t, 2.9, 4.6) * 0.5), hunch: 0.5 });
        const hold = bw.carry(p, 'right'), both: ActorPose = { ...hold, rightHand: [-0.10 + 0.05 * wr, bw.sh + 0.10 + 0.06 * wr, 0.36 + 0.12 * pull], leftHand: [0.10 + 0.05 * wr, bw.sh - 0.02 + 0.06 * wr, 0.34 + 0.12 * pull], leftPoint: [-0.7, 0.3, 0.6], leftPalm: [0.2, 0, -1], leftGrip: 0.85, lean: -0.22 * pull, bend: 0.12, look: [0.1 * wr, -0.5 * pull, 0.1 * wr], twist: 0.12 * wr };
        p = blend(hold, both, pull);
        if (t > 4.72) { // the hands are still up there. The umbrella is not.
          const empty: ActorPose = { ...both, lean: 0.02, bend: 0.03, rightGrip: 0.55, leftGrip: 0.5, rightHand: [-0.12, bw.sh + 0.12, 0.42], leftHand: [0.10, bw.sh, 0.40], look: [track(t, [[5.0, -0.1], [5.5, -0.1], [6.0, 0], [7.4, 0], [7.8, 0.85], [8.6, 0.6]]), track(t, [[4.8, -0.5], [5.8, -0.65], [6.2, 0.05], [7.0, 0.1], [7.4, 0.05]]), 0.08] };
          const down = bw.pose(c.s, { k: c.k, hunch: track(t, [[7.0, 0.2], [8.2, 1]]) }); p = blend(empty, down, track(t, [[6.9, 0], [7.7, 1]])); p.look = blend(empty, down, track(t, [[8.2, 0], [8.8, 1]])).look!;
        }
        bram.pose(p);
        if (t < 4.72) { hang(U, bram, -0.12 - 0.55 * pull + 0.1 * wr, a.s, t); U.shape(track(t, [[2.62, 0], [2.78, 1, easeBack]]), 0, 0, Math.sin(t * 30) * (0.4 + pull)); tumble.set(U.root.position.x, U.root.position.y - Y, 0); }
        else { const f = t - 4.72; loose(tumble.x + 2.1 * f + 0.9 * f * f, tumble.y + 0.9 * f + 0.25 * Math.sin(f * 5), f * 5.5, t); if (f > 1.7) U.root.visible = false; }
      } else if (round === 1) { // it comes back. So does he. Then it changes its mind.
        st.gust = track(t, [[0, -1.2], [3.6, -1.2], [5.2, 0], [5.8, 1.6], [8, 1.2], [9.5, 0]]);
        const l = clamp01((t - 0.3) / 2.6), r = clamp01((t - 6.0) / 1.9), hop = (u: number) => 0.18 + 0.42 * Math.abs(Math.sin(u * PI * 3.2)) * (1 - 0.25 * u);
        if (t < 3.1) loose(mix(4.6, -1.7, l), hop(l), -l * 13, t); else if (t > 5.9 && r < 1) loose(mix(-1.7, 4.8, r), hop(r) + 0.1, r * 15, t); else U.root.visible = false;
        const a = stroll(t, 1.5, 3.0, 6.6, 0.3), b = stroll(t, 6.7, 3.3, 6.8, 0.3), first = t < 5.5, s = first ? a.s : b.s, x = first ? 4.8 - s : -1.8 + s; bw.place(x, Y, BZ, first ? -R : R);
        const p = bw.pose(s, { k: 1, stride: 1.35, hunch: 0.35 }), g = 0.06 * Math.sin(s * 7); // arms out, fingers first
        bram.pose({ ...p, lean: 0.24, leftHand: [0.16, bw.sh - 0.28 + g, 0.50], rightHand: [-0.16, bw.sh - 0.22 - g, 0.52], leftPoint: [0, 0.1, 1], rightPoint: [0, 0.1, 1], leftPalm: [-0.3, -1, 0], rightPalm: [0.3, -1, 0], leftGrip: 0.15, rightGrip: 0.15, look: [0, -0.12, 0] }); if (first ? a.k === 0 : b.k === 0) bram.show(false);
      } else { // he has it. He is not going to discuss it.
        const a = stroll(t, 0.2, 5.2, 3.35, 0.7), b = stroll(t, 8.2, 4.4, 4.0, 0.6), x = -1.6 + a.s + b.s, turn = track(t, [[5.4, 0], [6.1, 1], [7.6, 1], [8.3, 0]]);
        bw.place(x, Y, BZ, R - 1.25 * turn); const p = bw.carry(bw.pose(a.s + b.s, { k: Math.max(a.k, b.k) }), 'right', 0.16, 0.24); bram.pose({ ...p, lean: -0.03, bend: -0.04, look: [-0.25 * turn, -0.10 + 0.34 * during(t, 6.6, 7.4, 0.25), 0] }); // one nod
        hang(U, bram, -0.05, a.s + b.s, t); U.shape(0.55, 1, 0.12, Math.sin(t * 5));
      }
    },
    reset() { off(bram); U.root.visible = false; U.shape(0); st.gust = 0; round = (round + 1) % 3; },
  };

  // ---------------------------------------------------------------- the dog who walks his owner
  const ada = cast.ada, aw = ada.walker, dog = cast.dog, AZ = -5.35, leash = new THREE.Mesh(kit.keep(rod([0, 0, 0], [0, 0, 1], 0.009, 6)), kit.keep(new THREE.MeshStandardMaterial({ color: 0x8c1a14, roughness: 0.6 }))); leash.frustumCulled = false; leash.visible = false; st.scene.add(leash); dog.root.visible = false; dog.root.scale.setScalar(1.42);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), lead = (to: THREE.Vector3) => { ada.actor.world('finger3-1_R', A); leash.visible = true; leash.position.copy(A); leash.lookAt(to); leash.scale.set(1, 1, Math.max(0.01, A.distanceTo(to))); };
  /** Leaning back against the lead, soles skating. way = the way the dog goes. */
  const dragged = (x: number, way: number, t: number, k = 1): void => {
    const j = Math.sin(t * 17) * 0.03; aw.place(x, Y, AZ, way * R); const h = aw.hip;
    ada.pose({ hips: [0.02 * Math.sin(t * 11), h * 0.90 + j * 0.5, -0.20 * k], lean: -0.34 * k, bend: 0.10, twist: 0.08 * Math.sin(t * 8), look: [0.1 * Math.sin(t * 6), 0.16, 0.06 * Math.sin(t * 9)], shrug: 0.4, leftHand: [0.06, h * 1.18 + j, 0.44], rightHand: [-0.05, h * 1.20 + j, 0.48], leftPoint: [-0.4, 0, 1], rightPoint: [0.4, 0, 1], leftPalm: [-0.6, -0.8, 0], rightPalm: [0.6, -0.8, 0], leftGrip: 0.95, rightGrip: 0.95, leftFoot: [0.13, 0.02 + j * 0.5, 0.36 * k], rightFoot: [-0.12, 0.02 - j * 0.5, 0.22 * k] });
    B.set(x + way * 1.9, Y + 0.42 + j, AZ + 0.1); lead(B);
  };
  /** Height of his nose, and where the paws sit on the glass. */
  const dogFace = (): number => { dog.root.updateMatrixWorld(true); dog.bones['pawL']!.getWorldPosition(V); paws.a = V.x; paws.y = V.y; dog.bones['pawR']!.getWorldPosition(V); paws.b = V.x; dog.bones['head']!.getWorldPosition(V); return V.y; };
  const DX = 1.72, DZ = -4.57, walkies: Gag = {
    id: 'dog-walk', duration: 19.5, side: 0, uses: ['street-ada'],
    play(t) {
      const vis = (on: boolean) => { ada.show(on); leash.visible = on; }; vis(true); lit(ada, AZ);
      if (t < 2.4) dragged(mix(-1.6, 5.0, easeIn(t / 2.4) * 0.35 + (t / 2.4) * 0.65), 1, t);
      else if (t < 4.2) vis(false);
      else if (t < 5.9) dragged(mix(5.2, -1.9, (t - 4.2) / 1.7), -1, t);
      else if (t < 7.0) vis(false);
      else if (t < 16.6) { // he has found something better: us
        const stop = easeOut((t - 7.0) / 1.5), x = mix(-1.6, 1.05, stop), tug = track(t, [[11.0, 0], [11.7, 1], [12.4, 0.75], [13.0, 1.1], [14.2, 1.25]]), gone = t - 14.35, fall = gone > 0 ? easeIn(gone / 0.42) : 0, up = track(t, [[15.4, 0], [16.4, 1]]);
        if (t < 8.4) dragged(x, 1, t, 1 - 0.7 * stop); else { // now she pulls. Then she pulls with everything she has
          const j = Math.sin(t * 13) * 0.02 * tug, down = fall * (1 - up); aw.place(x - 0.14 * tug - 0.30 * fall, Y, AZ, R); const h = aw.hip;
          ada.pose({ ...aw.pose(0, { k: 0 }), hips: [0, h * (0.98 - 0.14 * Math.min(1, tug)) - 0.62 * down, -0.30 * tug - 0.25 * down], lean: -0.62 * Math.min(1.15, tug) - 0.7 * down, bend: 0.12 + 0.3 * down, look: [track(t, [[8.6, 0], [9.2, -0.9], [10.4, -0.9], [11, 0]]), 0.1 - 0.3 * down, 0], shrug: 0.3 * tug, leftHand: [0.05, h * 1.12 + j + 0.5 * down, 0.46], rightHand: [-0.04, h * 1.14 + j + 0.4 * down, 0.50], leftPoint: [-0.4, 0.4 * down, 1], rightPoint: [0.4, 0.4 * down, 1], leftPalm: [-0.6, -0.8, 0], rightPalm: [0.6, -0.8, 0], leftGrip: 0.95 - 0.5 * down, rightGrip: 0.95, leftFoot: [0.13, 0.2 * down, 0.28 * Math.min(1, tug)], rightFoot: [-0.12, 0.35 * down, 0.12 * tug] });
        }
        const rise = track(t, [[8.7, 0], [9.35, 1, easeBack], [14.25, 1], [14.7, 0]]), tilt = track(t, [[10.2, 0], [10.5, 1], [11.6, 1], [11.9, -1], [13.0, -1], [13.3, 0]]), lick = during(t, 13.2, 14.2, 0.2);
        dog.root.visible = rise > 0.01; dog.place(DX, mix(Y - 0.75, Y + 0.07, rise), DZ, 0); const br = Math.sin(t * 15) * 0.03;
        dog.pose({ spine: [-0.10], chest: [0.05 + br * 0.5], armL: [-2.25, 0, 0.10], armR: [-2.2, 0, -0.10], foreL: [0.25], foreR: [0.2], pawL: [-0.45], pawR: [-0.45], neck: [0.05 + 0.08 * lick, 0.18 * Math.sin(t * 0.9)], head: [0.05 + 0.10 * lick * Math.sin(t * 11), 0.28 * Math.sin(t * 0.9 + 0.4), 0.36 * tilt], jaw: [0.16 + br * 2 + 0.1 * lick], earL: [0, 0, 0.12 * tilt], earR: [0, 0, 0.12 * tilt] }, { grounded: false });
        if (rise > 0.9 && rise <= 1.01) { breath(0, DX, dogFace(), 0.085 + 0.025 * Math.sin(t * 7.5), 0.26 + 0.2 * lick); paws.k = 1; }
        if (rise > 0.3 && t < 14.3) { dog.bones['chest']!.getWorldPosition(B); B.z -= 0.1; } else B.set(DX + 0.4, Y + 0.35, AZ + 0.1); lead(B);
      } else { dog.root.visible = false; const u = (t - 16.6) / 2.2; if (u < 1) dragged(mix(0.6, 5.2, u * u * 0.5 + u * 0.5), 1, t); else vis(false); }
    },
    reset() { off(ada); leash.visible = false; dog.root.visible = false; },
  };

  // ---------------------------------------------------------------- a nose against the glass
  const kid = cast.kid, kw = kid.walker, KX = 1.80, KZ = -4.43, nose: Gag = {
    id: 'nose', duration: 14.5, side: 0, cues: ['twenty', 'win'], uses: ['street-kid'],
    play(t) {
      kid.show(true); kid.light(1.75); const inn = stroll(t, 0, 2.3, 2.6, 0.5), out = stroll(t, 11.2, 3.0, 3.6, 0.5), turn = track(t, [[1.9, 0], [2.5, 1], [10.9, 1], [11.5, 0]]), close = track(t, [[2.4, 0], [3.1, 1], [6.1, 1], [6.35, 0], [8.7, 0], [9.2, 1], [10.5, 1], [10.9, 0.25], [11.3, 0]]);
      const x = KX + 2.6 - inn.s + out.s, z = mix(-5.2, KZ, track(t, [[1.6, 0], [2.9, 1], [10.6, 1], [11.6, 0]])), hop = t > 6.2 && t < 8.75 ? Math.max(0, Math.sin(((t - 6.35) / 0.8) * PI * 2 - 0.5)) * 0.15 : 0, cheer = during(t, 6.15, 8.7, 0.22), wave = during(t, 11.3, 14.2, 0.35);
      const yaw = t < 5 ? mix(-R, 0, turn) : mix(R, 0, turn); kw.place(x, Y + hop, z, yaw); const h = kw.hip, s = kw.sh; let p = kw.pose(inn.s + out.s, { k: Math.max(inn.k, out.k) * (1 - turn) });
      const scan = 0.42 * Math.sin((t - 3) * 1.1) * during(t, 3.6, 6.0, 0.4);
      p = blend(p, { ...p, hips: [0, h * 0.99, -0.02], lean: 0.20 * close, bend: 0.06, look: [scan * 0.4, -0.20 * close, 0.12 * scan], leftHand: [0.125, s + 0.13, 0.205], rightHand: [-0.125, s + 0.13, 0.205], leftPoint: [-0.18, 1, 0.12], rightPoint: [0.18, 1, 0.12], leftPalm: [-0.35, 0, 1], rightPalm: [0.35, 0, 1], leftGrip: 0.12, rightGrip: 0.12, leftElbow: [0.8, -1, -0.1], rightElbow: [-0.8, -1, -0.1], leftFoot: [0.08, 0, 0], rightFoot: [-0.08, 0, 0] }, close);
      const pump = 0.05 * Math.sin(t * 16); p = blend(p, { ...p, lean: -0.04, look: [0, -0.12, 0], leftHand: [0.19, s + 0.30 + pump, 0.08], rightHand: [-0.19, s + 0.30 - pump, 0.08], leftPoint: [0, 1, 0], rightPoint: [0, 1, 0], leftPalm: [-0.3, 0, 1], rightPalm: [0.3, 0, 1], leftGrip: 0.95, rightGrip: 0.95, leftElbow: [1, -0.3, 0], rightElbow: [-1, -0.3, 0], leftFoot: [0.09, hop * 0.4, 0], rightFoot: [-0.09, hop * 0.3, 0] }, cheer);
      if (wave > 0) { const w = Math.sin(t * 9) * 0.10; p = blend(p, { ...p, look: [-1.0, 0, 0.1], rightHand: [-0.22 + w * 0.6, s + 0.26, 0.10], rightPoint: [w * 2, 1, 0], rightPalm: [-1, 0, 0.1], rightGrip: 0.05, rightElbow: [-1, -0.5, 0] }, wave); }
      kid.pose(p);
      if (close > 0.96) { kid.actor.world('head', V); const y = V.y + 0.035; breath(1, x, y - 0.065, 0.055 + 0.016 * Math.sin(t * 2.4), Math.min(0.6, 0.2 + 0.08 * Math.max(0, t - 3.1))); print.x = x; print.y = y; print.k = 1; }
    },
    reset() { off(kid); },
  };

  // ---------------------------------------------------------------- she sees the bus coming. She does not see the bicycle
  const lena = cast.lena, ken = cast.ken, lw = lena.walker, LU = cast.lenaBrolly, LZ = -5.7, LX = 2.05, m1 = new Marks(); let busAt = 4.6; const splash: Gag = {
    id: 'splash', duration: 15, side: 0, cues: ['miss'], uses: ['street-lena', 'street-ken'], ready: () => st.clear,
    play(t) {
      m1.start(t); if (m1.at(t, 0)) { st.closed = true; busAt = 4.6; } if (m1.at(t, 0.35)) busAt = t + st.callBus(LX - 1.0);
      lena.show(true); lit(lena, LZ); const a = stroll(t, 0, 2.2, 3.4, 0.5), c = stroll(t, 12.4, 2.5, 3.6, 0.5), x = LX - 3.4 + a.s + c.s, B0 = busAt, K = B0 + 4.6;
      const shield = track(t, [[B0 - 1.25, 0], [B0 - 0.75, 1, easeBack], [B0 + 1.2, 1], [B0 + 1.9, 0]]), smug = during(t, B0 + 1.9, K - 0.2, 0.4), wet = track(t, [[K, 0], [K + 0.12, 1, easeOut]]) * (1 - smooth((t - 12.0) / 0.5));
      lw.place(x, Y, LZ, R); let p = lw.carry(lw.pose(a.s + c.s, { k: Math.max(a.k, c.k), hunch: t > K ? 0.7 : 0.25 }), 'right');
      p.look = [track(t, [[2.2, 0], [2.5, 0.95], [B0 - 1.3, 0.95], [B0 - 0.9, 0]]), 0.05, 0]; // over the shoulder, at the lights
      p = blend(p, { ...p, turn: 1.05, hips: [0, lw.hip * 0.86, 0], lean: 0.18, bend: 0.30, look: [0, 0.3, 0], shrug: 0.7, rightHand: [-0.06, lw.sh - 0.38, 0.42], leftHand: [0.10, lw.sh - 0.45, 0.36], leftPoint: [-0.7, 0.2, 0.6], leftGrip: 0.85, leftFoot: [0.12, 0, 0.10], rightFoot: [-0.12, 0, -0.10] }, shield);
      p = blend(p, { ...p, turn: -1.15, look: [-0.1, -0.12, 0.12], bend: -0.03, leftHand: [0.20, lw.sh - 0.22 + 0.05 * Math.sin(t * 5), 0.24], leftPoint: [-0.4, 0.8, 0.3], leftPalm: [-1, 0, 0], leftGrip: 0.95 }, smug); // not a drop. A small fist, for us
      if (wet > 0) p = blend(p, { ...p, turn: -1.15, lean: -0.02, bend: 0.10, shrug: 0.95, look: [0, track(t, [[K + 0.2, -0.05], [K + 1.2, -0.05], [K + 1.7, 0.45], [K + 2.4, 0.45], [K + 2.8, 0]]), 0], leftHand: [0.42, lw.hip * 1.02, 0.12], leftPoint: [0.8, -0.5, 0.2], leftPalm: [0, 0.4, 1], leftGrip: 0.05, rightHand: [-0.34, lw.sh - 0.20, 0.20] }, wet);
      lena.pose(p); hang(LU, lena, 0, a.s + c.s, t); LU.root.rotation.set(-0.10 * (1 - shield) + 1.25 * shield, R + 1.05 * shield, -0.62 * wet, 'YXZ');
      const vx = LX - 1.2 + (t - B0) * 6.5; for (let i = 0; i < 4; i++) if (m1.at(t, B0 - 0.25 + i * 0.13)) water.throw(V.set(vx - 0.3, ROAD + 0.1, -7.6), [2.2, 3.4, 4.2], 0.9, 70, 0.25);
      if (m1.at(t, B0 + 0.35)) sheet = 0.02;
      const kx = LX + 6.2 - Math.max(0, t - (K - 1.55)) * 4.0; if (t > K - 1.6 && kx > -2.4) { ken.show(true); lit(ken, -7.5); ride(st, ken, kx, -7.45, -R, (t - K) * 4.0 + 20); } else { ken.show(false); st.bike.root.visible = false; }
      for (let i = 0; i < 4; i++) if (m1.at(t, K - 0.12 + i * 0.07)) water.throw(V.set(LX + 0.35 - i * 0.2, ROAD + 0.05, -7.2), [-0.9, 3.7, 3.0], 0.5, 75, 0.15);
      if (m1.at(t, K + 0.3)) sheet = 0.30; m1.step(t);
    },
    reset() { off(lena); off(ken); st.bike.root.visible = false; LU.root.visible = false; st.closed = false; },
  };

  // ---------------------------------------------------------------- the man who pushes
  const push = cast.push; let person: Person | null = null, visit = 0; const m2 = new Marks();
  const F = FLOOR, inside: AmbientCube = shared.light(2.7, -3.3, 1.45), S: Place = { x: 3.62, z: -3.52, yaw: -R }, IN: Place = { x: 2.74, z: -3.40, yaw: -R + 0.5 }, HD = DOOR.handle;
  const toStage = () => { root.add(push.actor.root); push.cube(inside); push.actor.root.position.y = F; person ??= new Person(push.actor, S, 4); person.held = true; push.show(true); };
  const come = planWalk({ from: { x: 5.0, z: -3.45, yaw: -R }, to: S, speed: 1.2 }), away = planWalk({ from: S, to: { x: 5.0, z: -3.35 }, speed: 1.0 }), stepIn = planWalk({ from: S, via: [[3.1, -3.45]], to: IN, speed: 1.0 }), planBack = planWalk({ from: { x: 0, z: 0, yaw: 0 }, to: { x: 0, z: 1.9 }, speed: 1.4 });
  const flat = (me: Person, at: Place, y: number, z: number, s: 1 | -1, g = 0.06): ActorPose => { const h = me.own(at.x < DOOR.x ? DOOR.x - 0.045 : DOOR.x + 0.085, F + y, z, at); return s > 0 ? { leftHand: h, leftPoint: [-0.1, 1, 0.12], leftPalm: [0, 0, 1], leftGrip: g, leftElbow: [0.7, -1, -0.1] } : { rightHand: h, rightPoint: [0.1, 1, 0.12], rightPalm: [0, 0, 1], rightGrip: g, rightElbow: [-0.7, -1, -0.1] }; };
  const grip = (me: Person, at: Place, a = 0): ActorPose => { const L = HD.z - DOOR.z0, x = DOOR.x + 0.022 + Math.sin(a) * L, z = DOOR.z0 + Math.cos(a) * L, inn = at.x < DOOR.x, h = me.own(x + (inn ? -0.075 : 0.075), F + 1.0, z, at); return inn ? { leftHand: h, leftPoint: [0.1, 0.25, 1], leftPalm: [-1, 0, 0], leftGrip: 0.8, leftElbow: [0.6, -1, -0.2] } : { rightHand: h, rightPoint: [-0.1, 0.25, 1], rightPalm: [1, 0, 0], rightGrip: 0.8, rightElbow: [-0.6, -1, -0.2] }; };
  const thud = (t: number, at: number, k: number) => { if (m2.at(t, at)) { door.shake(0.35 * k); noise(DOOR.x, F + 1.2, -3.4, 0.25 * k); } return t > at ? Math.exp(-(t - at) * 9) * Math.sin((t - at) * 55) * 0.012 * k : 0; };
  // the corner of his coat that stays in the door
  const tail = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(0.012, 0.30, 1, 1, 1, 6).translate(0, 0, 0.5)), kit.keep(new THREE.MeshStandardMaterial({ color: 0x5b4027, roughness: 0.8 }))); { const q = tail.geometry.getAttribute('position'); for (let i = 0; i < q.count; i++) { const k = q.getZ(i); q.setY(i, q.getY(i) * (1 - 0.72 * k) - 0.10 * Math.sin(k * PI) * 0.5); } tail.geometry.computeVertexNormals(); } kit.ambient(tail, inside, 0.4); tail.visible = false; root.add(tail);
  const pushes: Gag = {
    id: 'push-pull', duration: 18, side: -1, cues: ['miss', 'win'], uses: ['street-push', 'door'], ready: () => visit % 3 === 0 || wayIn(root, () => false),
    play(t) {
      m2.start(t); toStage(); const me = person!, T = now(), t1 = come.duration, u = t - t1, e = stepIn.duration, v = u - 1.0 - e; let a = 0;
      /** The right way for once: takes the handle, pulls, walks in. */
      const enters = () => {
        if (u < 1.0) { if (m2.at(t, t1 + 0.4)) door.shake(1); const at: Place = { ...S, x: S.x + 0.12 * smooth(u) }, s = me.stands(T); me.show({ ...at, pose: { ...blend(s, { ...s, ...grip(me, at, Math.min(track(u, [[0.35, 0], [1.1, 1.3]]), 0.5)) }, during(u, 0.05, 0.85, 0.25)), look: [0, 0.05, 0] } }, T); }
        else me.show(me.gait(stepIn.at(u - 1.0), { look: [0, -0.08, 0] }), T);
      };
      if (u < 0) me.show(me.gait(come.at(t)), T);
      else if (visit % 3 === 0) { // there is a handle. He has seen the handle
        a = thud(t, t1 + 0.55, 0.7) + thud(t, t1 + 1.15, 1) + thud(t, t1 + 2.6, 1.6) + thud(t, t1 + 3.4, 1.8) + thud(t, t1 + 9.2, 0.25); const gone = u - 10.6;
        if (gone < 0) {
          const one = during(u, 0.1, 0.95, 0.22), two = during(u, 0.9, 2.0, 0.25), sh = during(u, 2.1, 4.2, 0.35), ram = Math.max(during(u, 2.45, 2.75, 0.12), during(u, 3.25, 3.55, 0.12)), look = during(u, 4.5, 6.2, 0.4), peer = during(u, 6.3, 8.4, 0.4), tip = during(u, 8.6, 10.2, 0.3);
          const at: Place = { ...S, x: mix(S.x, 3.52, smooth(u / 0.4)) + 0.20 * look + 0.08 * peer + 0.08 * tip - 0.10 * ram + 0.05 * sh, yaw: S.yaw + 0.95 * sh }; let p = me.stands(T);
          p = blend(p, { ...p, ...flat(me, at, 1.28, -3.42, -1), lean: 0.10 }, one); p = blend(p, { ...p, ...flat(me, at, 1.30, -3.34, -1), ...flat(me, at, 1.30, -3.62, 1), lean: 0.20 + 0.03 * Math.sin(T * 20), bend: 0.05, look: [0, 0.15, 0] }, two);
          p = blend(p, { ...p, lean: 0.05, tip: -0.12 - 0.13 * ram, shrug: 0.35, look: [-0.5, 0.05, -0.15], rightHand: [-0.10, me.hip * 1.12, 0.16], leftHand: [0.16, me.hip * 1.15, 0.18], leftFoot: [0.26, 0, 0.02], rightFoot: [-0.10, 0, 0] }, sh);
          p = blend(p, { ...p, look: [0.15 * Math.sin(u * 2), track(u, [[4.5, 0], [5.0, -0.45], [5.5, 0.5], [6.1, 0.1]]), 0.12], rightHand: [-0.09, me.hip + 0.66, 0.13], rightPoint: [0.4, 0.8, -0.2], rightPalm: [0.6, 0, -0.8], rightGrip: 0.25, rightElbow: [-0.9, -0.6, 0.2] }, look); // top to bottom, a scratch under the hat
          p = blend(p, { ...p, lean: 0.30, bend: 0.10, look: [0.25 * Math.sin(u * 1.4), -0.10, 0], ...flat(me, at, 1.50, -3.37, -1, 0.3), ...flat(me, at, 1.50, -3.62, 1, 0.3) }, peer); // is anybody in?
          p = blend(p, { ...p, ...flat(me, at, 1.40, -3.40, -1, 0.75), lean: 0.05, look: [0.1, 0.12, 0.15] }, tip); // very politely, one knuckle
          me.show({ ...at, pose: p }, T);
        } else { // he turns to go; his sleeve takes the handle with it
          me.show(me.gait(away.at(gone), gone < 1.1 ? { shrug: 0.4, look: [0, 0.25, 0] } : { look: [0, 0.2, 0] }), T); a = track(gone, [[0.15, 0], [0.8, 0.95, easeOut], [1.5, 1.15], [3.4, 0, smooth]]); if (m2.at(t, t1 + 10.9)) door.shake(1); if (gone > away.duration) push.show(false);
        }
      } else if (visit % 3 === 1) { // today he pulls. In. And now out again
        a = track(u, [[0.35, 0], [1.1, 1.3], [1.0 + e * 0.75, 1.3], [1.0 + e + 0.8, 0]]);
        if (v < 0) enters(); else { // hat, room, wrong bar
          const hat = during(v, 0.1, 1.2, 0.3), scan = track(v, [[1.3, 0], [1.8, 0.6], [2.5, -0.5], [3.1, 0]]), back = track(v, [[3.2, 0], [4.1, 1]]), at: Place = { ...IN, x: mix(IN.x, 2.80, back), yaw: IN.yaw + (PI - 0.42) * back }; let p: ActorPose = { ...me.stands(T), look: [scan, 0, 0] };
          p = blend(p, { ...p, rightHand: [-0.08, me.hip + 0.78, 0.15], rightPoint: [0.6, 0.7, -0.2], rightPalm: [0.4, 0, -1], rightGrip: 0.5, rightElbow: [-1, -0.4, 0.2], look: [0, 0.2, 0] }, hat);
          const jerks = [4.9, 5.5, 6.6, 7.0, 7.4], tug = during(v, 4.2, 8.4, 0.3), j = jerks.reduce((q, x) => q + Math.exp(-(((v - x) / 0.13) ** 2)), 0), us = during(v, 8.3, 10.6, 0.35); if (v > 4) a = -0.010 * j; for (const x of jerks) if (m2.at(t, t1 + 1.0 + e + x)) { door.shake(0.4); noise(DOOR.x, F + 1, -3.3, 0.3); }
          p = blend(p, { ...p, ...grip(me, at), rightHand: me.own(DOOR.x - 0.075, F + 0.92, HD.z, at), rightPoint: [-0.1, 0.2, 1], rightPalm: [1, 0, 0], rightGrip: 0.8, lean: -0.05 - 0.14 * j, bend: 0.08, look: [0, 0.3, 0] }, tug); p = blend(p, { ...p, look: [1.15, 0.02, 0.12], twist: 0.5, shrug: 0.75 * during(v, 9.0, 10.2, 0.25) }, us); // he looks at you. It is stuck
          const lean = track(v, [[10.4, 0], [10.75, 1, easeIn]]); // and leans on it
          if (lean > 0) { a = track(v, [[10.6, 0], [11.0, 1.25, easeOut], [12.4, 1.25], [13.6, 0]]); at.x += 1.7 * smooth((v - 10.6) / 1.3); p = { ...p, tip: 0.35 * lean * (1 - smooth((v - 11.2) / 0.5)), lean: 0.25 * lean, look: [0.5, -0.1, 0] }; if (m2.at(t, t1 + 1.0 + e + 10.65)) { door.shake(1); noise(DOOR.x, F + 1, -3.3, 0.6); } }
          me.show({ ...at, pose: p }, T); if (v > 12.2) push.show(false);
        }
      } else { // he pulls, he is in, it is a triumph. The door has his coat
        const out = v - 6.4; a = out < 0 ? track(u, [[0.35, 0], [1.1, 1.3], [1.0 + e * 0.75, 1.3], [1.0 + e + 0.7, 0.035]]) : track(out, [[0, 0.035], [0.5, 1.2, easeOut], [1.4, 1.2], [2.8, 0]]);
        if (v < 0) enters(); else {
          const joy = during(v, 0.3, 2.2, 0.3), go = during(v, 2.5, 3.2, 0.25), again = during(v, 3.8, 4.4, 0.2), see = during(v, 4.7, 6.3, 0.35), at: Place = { ...IN, x: IN.x + 0.20 * smooth((v - 1.9) / 0.5) - 0.14 * go - 0.18 * again }; let p: ActorPose = me.stands(T);
          p = blend(p, { ...p, leftHand: [0.24, me.hip + 0.80, 0.06], rightHand: [-0.24, me.hip + 0.80, 0.06], leftPoint: [0.1, 1, 0], rightPoint: [-0.1, 1, 0], leftPalm: [-0.2, 0, 1], rightPalm: [0.2, 0, 1], leftGrip: 0.9, rightGrip: 0.9, leftElbow: [1, -0.4, 0.1], rightElbow: [-1, -0.4, 0.1], look: [0.2, -0.22, 0], bend: -0.08 }, joy);
          const snag = Math.max(during(v, 2.8, 3.2, 0.1), during(v, 4.05, 4.4, 0.1)); p = blend(p, { ...p, lean: 0.20, leftFoot: [0.10, 0.03, 0.20] }, Math.max(go, again)); p = { ...p, lean: (p.lean ?? 0) - 0.42 * snag, look: [p.look?.[0] ?? 0, (p.look?.[1] ?? 0) - 0.2 * snag, 0], shrug: snag }; // two steps, and back like a dog on a chain
          p = blend(p, { ...p, twist: -0.65, look: [-1.1, 0.45, 0], rightHand: [-0.24, me.hip * 0.98, -0.14], rightGrip: 0.6, rightPoint: [0, -0.6, -1] }, see);
          if (out > 0) { at.x += 1.9 * smooth(out / 1.5); p = { ...me.gait(planBack.at(Math.min(out, planBack.duration))).pose, lean: -0.22, look: [0, 0.1, 0], leftHand: [0.34, me.hip * 1.25, 0.25], rightHand: [-0.34, me.hip * 1.3, 0.2] }; if (m2.at(t, t1 + 1.0 + e + 6.5)) { door.shake(1); noise(DOOR.x, F + 1, -3.3, 0.5); } } // backwards, out into the rain
          me.show({ ...at, pose: p }, T); if (out > 1.6) push.show(false);
          tail.visible = v > 0.5 && out < 0.15; if (tail.visible) { push.actor.world('lowerleg01_R', V).lerp(push.actor.world('upperleg01_R', B), 0.35); V.x += 0.10; tail.position.copy(V); tail.lookAt(B.set(DOOR.x + 0.01, F + 0.62, HD.z - 0.05)); tail.scale.set(1, 1, tail.position.distanceTo(B)); }
        }
      }
      door.set(visit % 3 === 2 ? Math.max(0, a) : a); m2.step(t);
    },
    reset() { door.set(0); tail.visible = false; off(push); st.scene.add(push.actor.root); push.actor.root.position.y = Y; visit++; },
  };

  // ---------------------------------------------------------------- he only came in to shake his umbrella where it is dry
  let guest: Person | null = null; const m3 = new Marks(), sleeper = shared.actors.sleeper, IB: Place = { x: 2.72, z: -3.36, yaw: -R + 0.35 }, bIn = planWalk({ from: { x: 4.9, z: -3.4, yaw: -R }, via: [[3.5, -3.44]], to: IB, speed: 1.0 }), bOut = planWalk({ from: IB, via: [[3.4, -3.42]], to: { x: 4.9, z: -3.4 }, speed: 1.0 });
  const nap = (cover: number, wipe: number): ActorPose => { // the same nap as always, but one hand has work to do
    const b = Math.sin(now() * PI * 0.4), g = sleeper.local(1.60, F + 0.925, -2.44);
    const base: ActorPose = { hips: [0, 0.545, 0.02], lean: -0.05 + 0.02 * b, tip: 0, sway: 0, bend: 0.20 + 0.02 * b, look: [0.12, 0.62 + 0.035 * b, 0.16], leftHand: [0.13, 0.60, 0.27], rightHand: [-0.12, 0.61, 0.27], leftPoint: [-0.75, -0.25, 0.7], rightPoint: [0.75, -0.25, 0.7], leftPalm: [0, -1, 0.1], rightPalm: [0, -1, 0.1], leftGrip: 0.4, rightGrip: 0.4, leftElbow: [1, -0.6, -0.2], rightElbow: [-1, -0.6, -0.2], leftFoot: [0.17, 0, 0.42], rightFoot: [-0.16, 0, 0.47], leftKnee: [0.25, 1, 0.5], rightKnee: [-0.25, 1, 0.5] };
    const p = blend(base, { ...base, rightHand: g, rightPoint: [0.35, -0.05, 1], rightPalm: [0, -1, 0], rightGrip: 0.12, lean: 0.04 }, cover); return blend(p, { ...p, leftHand: [0.05, 1.00, 0.43], leftElbow: [0.6, -1, 0.1], leftPoint: [-0.6, 0.8, -0.1], leftPalm: [-0.2, 0.1, -1], leftGrip: 0.2, look: [0.05, 0.5, 0.1 * Math.sin(now() * 8)] }, wipe);
  };
  const dry: Gag = {
    id: 'shake-indoors', duration: 13.5, side: -1, uses: ['street-bram', 'door', 'sleeper'], ready: () => wayIn(root, () => false),
    play(t) {
      m3.start(t); const T = now(); if (m3.at(t, 0)) { root.add(bram.actor.root, U.root); bram.cube(inside); bram.actor.root.position.y = F; guest ??= new Person(bram.actor, IB, 8); guest.held = true; door.open(true); }
      const me = guest!, t1 = 0.7 + bIn.duration, u = t - t1, o0 = 6.9, sh = Math.max(during(u, 0.5, 2.1, 0.15), during(u, 2.7, 4.2, 0.12)), j = Math.sin(u * 25) * sh; let shut = 1, pitch = PI - 0.35, roll = 0; bram.show(t > 0.7 && t < t1 + o0 + bOut.duration);
      if (u < 0) me.show(me.gait(bIn.at(Math.max(0, t - 0.7))), T);
      else if (u < o0) {
        shut = 0.90 - 0.30 * during(u, 2.6, 4.3, 0.2) + 0.1 * j; const s = me.stands(T), look = track(u, [[4.5, 0], [4.9, 1], [5.9, 1], [6.3, 0]]); // sees who has been sitting there
        let p: ActorPose = blend(s, { ...s, lean: 0.12, bend: 0.12, twist: 0.10 * j, tip: 0.02 * j, look: [0.1, 0.35, 0], rightHand: [-0.08, me.hip * 1.18 + 0.07 * j, 0.44], rightPoint: [0.5, 0, 1], rightPalm: [0.4, -1, 0], rightGrip: 0.9, leftHand: [0.10, me.hip * 1.16 + 0.07 * j, 0.42], leftPoint: [-0.5, 0, 1], leftPalm: [-0.4, -1, 0], leftGrip: 0.9 }, during(u, 0.05, 4.4, 0.4)); p = blend(p, { ...p, look: [0.55, 0.28, 0], shrug: 0.5 * during(u, 5.0, 5.7, 0.25) }, look); me.show({ ...IB, pose: p }, T); pitch = mix(PI - 0.35, 1.95, during(u, 0.05, 4.4, 0.4)) + 0.25 * j; roll = 0.1 * j;
        if (sh > 0.6) { bram.actor.world('finger3-1_R', V); V.x -= 0.45; V.y += 0.05; inWater.throw(V, [-2.6, 1.6, 1.3], 0.9, 3, 0.12); }
      } else me.show(me.gait(bOut.at(u - o0)), T);
      if (m3.at(t, t1 - 0.3)) door.open(false); if (m3.at(t, t1 + o0 - 0.1)) door.open(true); if (m3.at(t, 12.6)) door.open(false);
      bram.actor.world('finger3-1_R', U.root.position); U.root.visible = bram.actor.root.visible; U.root.rotation.set(pitch, bram.actor.root.rotation.y, roll, 'YXZ'); U.shape(0, 0, shut, 2 * j);
      if (u > 1 && u < 7.6) sleeper.pose(nap(track(u, [[2.9, 0], [3.5, 1], [6.6, 1], [7.6, 0]]), during(u, 1.5, 2.6, 0.35))); m3.step(t);
    },
    reset() { off(bram); U.root.visible = false; U.shape(0); st.scene.add(bram.actor.root, U.root); door.open(false); },
  };

  // ---------------------------------------------------------------- rare: it has been raining for a while now
  const boat = rowingBoat(kit), BZ2 = -7.5; boat.root.visible = false; st.scene.add(boat.root); const row: Gag = {
    id: 'rowing-home', duration: 17, side: 0, uses: ['street-push', 'street-lena'], rare: true, ready: () => st.clear,
    play(t) {
      st.closed = true; const ph = t / 2.1, c = ph - Math.floor(ph), hat = during(t, 6.3, 8.9, 0.4), x = 6.4 - t * 0.46 - (0.10 / PI) * (1 - Math.cos(ph * PI * 2)), y = ROAD + 0.36 + 0.018 * Math.sin(t * 2.2), rl = 0.03 * Math.sin(t * 1.5); boat.root.visible = true; push.show(true);
      boat.root.position.set(x, y, BZ2); boat.root.rotation.set(0.02 * Math.sin(ph * PI * 2), -R, rl, 'YXZ');
      const pull = 0.5 - 0.5 * Math.cos(c * PI * 2), sweep = mix(0.55, -0.45, pull) * (1 - hat), dip = (c < 0.5 ? 0.24 : -0.10 * Math.sin((c - 0.5) * PI * 2)) * (1 - hat) - 0.12 * hat; boat.oars.forEach((o, i) => { const s = i ? -1 : 1; o.rotation.set(0, s * sweep, -s * dip, 'YXZ'); });
      push.walker.place(x, y, BZ2, R); push.actor.root.rotation.set(0, R, -rl); lit(push, BZ2, 0.8); const hz = mix(0.52, 0.20, pull);
      const p: ActorPose = { hips: [0, 0.33, 0.02], lean: mix(0.30, -0.22, pull) * (1 - hat), bend: 0.12, look: [-0.05, 0.02, 0], leftHand: [0.16, 0.65, hz], rightHand: [-0.16, 0.65, hz], leftPoint: [-0.6, 0, 1], rightPoint: [0.6, 0, 1], leftPalm: [0, -1, 0], rightPalm: [0, -1, 0], leftGrip: 0.9, rightGrip: 0.9, leftFoot: [0.13, 0.02, 0.72], rightFoot: [-0.13, 0.02, 0.72], leftKnee: [0.2, 1, 0.4], rightKnee: [-0.2, 1, 0.4] };
      push.pose(blend(p, { ...p, look: [-1.05, 0.12 + 0.12 * during(t, 7.2, 8.0, 0.25), 0.05], rightHand: [-0.10, 1.10, 0.18], rightPoint: [0.55, 0.8, 0], rightPalm: [0.3, 0, -1], rightGrip: 0.4, rightElbow: [-1, -0.3, 0.2] }, hat)); // good evening
    },
    reset() { off(push); boat.root.visible = false; push.actor.root.rotation.set(0, 0, 0); st.closed = false; },
  };

  return {
    gags: [wind, walkies, nose, splash, pushes, dry, row],
    update(dt, t) {
      water.tick(t); inWater.tick(t); if (sheet > 0) { sheet += dt * 0.42; if (sheet >= 1) sheet = 0; }
      print.k = Math.max(0, print.k - dt / 45); paws.k = Math.max(0, paws.k - dt / 50); for (const f of fog) { f.hold -= dt; if (f.hold < 0) f.k = Math.max(0, f.k - dt / 6); }
      for (const p of panes) { const u = p.uniforms, ox = p.pane.x0, oy = p.pane.y0; u.sheet.value = sheet; u.print.value.set(print.x - ox, print.y - oy, 0, print.k); u.paws.value.set(paws.a - ox, paws.b - ox, paws.y - oy, paws.k); fog.forEach((f, i) => u.fog.value[i]!.set(f.x - ox, f.y - oy, f.r, f.k)); }
    },
  };
}
