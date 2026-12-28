/** The rare one: a mouse who is a regular. */
import * as THREE from 'three';
import { ballistic, easeOut, mix, smooth, track, type Gag, type Key } from './gags.ts';
import type { ActorPose } from './people.ts';
import type { AmbientCube, Kit } from './kit.ts';
import { gate } from './crowd.ts';
import { Parts } from './bar.props.ts';

type V3 = [number, number, number];
export interface MouseTools {
  kit: Kit; root: THREE.Object3D; light: AmbientCube; counter: number;
  /** Sets the barman in the aisle and returns his resting pose. */
  stand(t: number, X: (t: number) => number): ActorPose;
  grab(side: 'left' | 'right', at: V3, o?: { point?: V3; palm?: V3; grip?: number; depth?: number; elbow?: V3 }): ActorPose;
  over(p: ActorPose, hand: ActorPose, k: number): ActorPose;
  pose(p: ActorPose): void; shelf(): V3; home: number;
}

function makeMouse(kit: Kit): { root: THREE.Group; body: THREE.Group; head: THREE.Group; arms: THREE.Mesh; tail: THREE.Mesh } {
  const fur: [number, number, number, number] = [0.115, 0.098, 0.085, 1], belly: [number, number, number, number] = [0.80, 0.72, 0.62, 1], pink: [number, number, number, number] = [0.72, 0.36, 0.30, 1], dark: [number, number, number, number] = [0.012, 0.01, 0.01, 1];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), mk = (p: Parts) => new THREE.Mesh(kit.keep(p.geometry()), mat);
  const ball = (p: Parts, r: V3, at: V3, c: [number, number, number, number]) => p.add(new THREE.SphereGeometry(1, 18, 14), c, new THREE.Matrix4().makeTranslation(...at).scale(new THREE.Vector3(...r)));
  // body along +y (standing), feet at the origin, facing +z
  const b = new Parts(); b.lathe([[0, 0.004], [0.017, 0.007], [0.0245, 0.022], [0.0235, 0.036], [0.017, 0.054], [0.011, 0.066], [0, 0.071]], fur, undefined, 20); ball(b, [0.0165, 0.026, 0.012], [0, 0.031, 0.0135], belly); for (const s of [-1, 1]) { ball(b, [0.011, 0.014, 0.013], [s * 0.016, 0.014, 0.003], fur); ball(b, [0.005, 0.003, 0.012], [s * 0.012, 0.003, 0.013], pink); }
  const h = new Parts(); ball(h, [0.0155, 0.0145, 0.017], [0, 0.008, 0], fur); ball(h, [0.0085, 0.0075, 0.013], [0, 0.0045, 0.015], fur); ball(h, [0.0026, 0.0024, 0.0024], [0, 0.0065, 0.0285], pink); for (const s of [-1, 1]) { ball(h, [0.0125, 0.0125, 0.0025], [s * 0.0145, 0.0225, -0.004], fur); ball(h, [0.0090, 0.0090, 0.0018], [s * 0.0145, 0.0222, -0.0012], pink); ball(h, [0.0030, 0.0032, 0.0030], [s * 0.0092, 0.0115, 0.0115], dark); for (const q of [-1, 0, 1]) h.tube([[s * 0.005, 0.004, 0.025], [s * 0.022, 0.004 + q * 0.004, 0.022]], 0.00035, [0.7, 0.66, 0.6, 1], 3); }
  const a = new Parts(); for (const s of [-1, 1]) { a.tube([[s * 0.012, 0.050, 0.006], [s * 0.014, 0.043, 0.016], [s * 0.007, 0.042, 0.024]], 0.0035, fur, 6); ball(a, [0.0033, 0.0033, 0.0033], [s * 0.006, 0.042, 0.0255], pink); }
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), arms = mk(a), tail = mk(new Parts().tube([[0, 0.006, -0.018], [0.006, 0.004, -0.045], [-0.008, 0.003, -0.075], [0.006, 0.003, -0.105]], 0.0021, pink, 16));
  head.add(mk(h)); head.position.set(0, 0.066, 0.002); body.add(mk(b), arms, head); root.add(body, tail); return { root, body, head, arms, tail };
}

/** He comes by for his thimble. The barman knows him. Nobody else needs to. */
export function mouseGag(o: MouseTools): Gag {
  const { kit, root } = o, m = makeMouse(kit), B = o.counter; kit.ambient(m.root, o.light, 0.3); m.root.scale.setScalar(1.35); m.root.visible = false; root.add(m.root);
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.6 });
  const thimble = new THREE.Mesh(kit.keep(new Parts().lathe([[0, 0.001], [0.0095, 0], [0.0125, 0.020], [0.0118, 0.020], [0.0112, 0.016], [0, 0.016]], [0.95, 0.88, 0.7, 1], undefined, 18).geometry()), steel), mat = new THREE.Mesh(kit.keep(new Parts().lathe([[0, 0.003], [0.046, 0.003], [0.047, 0.0015], [0.046, 0], [0, 0]], [0.85, 0.74, 0.52, 1], undefined, 30).lathe([[0, 0.0034], [0.032, 0.0034]].reverse() as [number, number][], [0.55, 0.12, 0.08, 1], undefined, 30).geometry()), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  for (const x of [thimble, mat]) { kit.ambient(x, o.light, 0.6); x.visible = false; root.add(x); }
  const START: V3 = [-1.72, B, -2.76], STOP: V3 = [-2.33, B, -2.68], CUP: V3 = [-2.375, B, -2.655], X = (...k: Key[]) => (t: number) => track(t, k), x = X([0, o.home], [1, -2.44], [27, -2.44], [28, o.home]);
  return {
    id: 'mouse', duration: 28.5, side: -1, rare: true, uses: ['bartender', 'counter-left', 'pint'],
    play(t) {
      // scurry, stop, scurry: a mouse never goes anywhere in one go
      const u = track(t, [[0.6, 0], [1.1, 0.28, easeOut], [1.7, 0.28], [2.2, 0.62, easeOut], [2.9, 0.62], [3.5, 1, easeOut]]), run = Math.abs(track(t + 0.05, [[0.6, 0], [1.1, 0.28, easeOut], [1.7, 0.28], [2.2, 0.62, easeOut], [2.9, 0.62], [3.5, 1, easeOut]]) - u) > 0.004 ? 1 : 0;
      const up = Math.max(gate(t, 1.15, 1.65, 0.12) * 0.6, track(t, [[3.7, 0], [4.1, 1, easeOut], [12.6, 1], [13.0, 0.45], [17.2, 0.45], [17.7, 1]])), sips = gate(t, 13.0, 17.2, 0.3), hic = t > 18.6 && t < 20.4 ? Math.max(0, ballistic((t - 18.6) % 0.9, 0.95)) * (t < 20.3 ? 1 : 0) : 0, fall = track(t, [[20.9, 0], [21.2, 0.12], [21.6, 0.05], [22.0, 1, (q) => q * q]]);
      const lift = track(t, [[25.6, 0], [26.6, 1]]), s = o.shelf(); m.root.visible = t > 0.55 && t < 26.6;
      const at: V3 = [mix(START[0], STOP[0], u), B + hic + 0.001 * run * Math.abs(Math.sin(t * 40)), mix(START[2], STOP[2], u)]; const carried: V3 = [mix(at[0], s[0], lift), mix(at[1] + 0.12 * smooth(lift * 3) * (1 - lift), s[1] - 0.2, lift), mix(at[2], s[2], lift)];
      m.root.position.set(...carried); m.root.rotation.y = track(t, [[0, -Math.PI / 2 - 0.12], [3.5, -Math.PI / 2 - 0.12], [4.0, -2.75], [12.4, -2.75], [12.9, -1.05], [17.3, -1.05], [17.9, -2.75], [20.5, -2.75], [20.9, -1.75]]);
      m.body.rotation.x = 1.25 * (1 - up) - 1.5 * fall; m.body.position.set(0, 0.012 * (1 - up) + 0.012 * fall, -0.022 * (1 - up)); m.head.rotation.x = -1.05 * (1 - up) + 0.35 * sips * (0.5 + 0.5 * Math.sin(t * 13)) - 0.35 * gate(t, 4.4, 9, 0.4) + 0.3 * fall; m.head.rotation.y = 0.5 * Math.sin(t * 7) * gate(t, 1.2, 1.7, 0.1) + 0.12 * Math.sin(t * 2.3) * gate(t, 5, 12); m.head.rotation.z = 0.22 * Math.sin(t * 2.6) * gate(t, 18, 21, 0.5);
      m.tail.rotation.y = 0.35 * Math.sin(t * (run ? 22 : 2.2)); m.tail.position.y = 0; m.root.rotation.z = 0.10 * Math.sin(t * 3.1) * gate(t, 18, 21, 0.6); m.arms.position.y = 0.0015 * Math.sin(t * 16) * gate(t, 5.5, 9);
      const breath = 1 + 0.05 * Math.sin(t * 5) * fall; m.body.scale.set(breath, 1, breath);
      // the barman: wiping, stops, looks. Left. Right. Under the counter he keeps a thimble for this.
      let p = o.stand(t, x); const give = track(t, [[9.0, 0], [10.6, 1]]), c: V3 = [mix(s[0] - 0.05, CUP[0], give), mix(s[1], CUP[1], give) + 0.05 * Math.sin(Math.PI * give), mix(s[2], CUP[2], give)]; thimble.visible = t > 8.9 && t < 28; thimble.position.set(...c);
      p = o.over(p, o.grab('right', [c[0], c[1] + 0.012, c[2]], { grip: 0.62, point: [0.3, -0.45, 0.8], palm: [0.7, -0.5, 0.2], depth: 0.02 }), gate(t, 8.0, 11.6, 0.6));
      const cover = track(t, [[22.9, 0], [24.0, 1]]), mt: V3 = [mix(s[0], at[0] + 0.012, cover), mix(s[1], B + 0.040, cover) + 0.05 * Math.sin(Math.PI * cover), mix(s[2], at[2] + 0.012, cover)]; if (lift > 0) { mt[0] = carried[0]; mt[1] = carried[1] + 0.045; mt[2] = carried[2] + 0.012; } mat.visible = t > 22.7 && t < 26.6; mat.position.set(...mt); mat.rotation.set(0.18 * cover, 0.6, 0.08 * cover);
      p = o.over(p, o.grab('left', [mt[0] + 0.03, mt[1], mt[2] - 0.02], { grip: 0.5, point: [-0.35, -0.25, 1], palm: [-0.2, -1, 0], depth: 0.012 }), gate(t, 22.0, 27.4, 0.6));
      const near = gate(t, 4.2, 6.2, 0.5) * 0.5 + gate(t, 9, 12, 0.6) + gate(t, 13, 17.4, 0.6) * 0.45 + gate(t, 22.4, 27, 0.7); p.lean = (p.lean ?? 0) + 0.16 * near; p.bend = (p.bend ?? 0) + 0.22 * near;
      p.look = [track(t, [[1.6, 0.1], [2.4, 0.4], [3.6, 0.12], [6.0, 0.10], [6.4, 0.85], [7.0, 0.85], [7.4, -0.6], [8.0, -0.6], [8.5, 0.1], [18.2, 0.1], [21, 0.12], [27, 0.15], [27.6, 0.6], [28.3, 0.3]]), track(t, [[1.6, 0.3], [2.4, 0.45], [3.6, 0.55], [6.0, 0.55], [6.4, 0.05], [8.0, 0.05], [8.6, 0.55], [18.4, 0.5], [18.6, 0.32], [18.9, 0.5], [21.9, 0.5], [22.2, 0.58], [26.8, 0.55], [27.6, 0.05]]), 0.14 * gate(t, 5.0, 6.0, 0.3) + 0.12 * gate(t, 24.2, 25.4, 0.4)]; p.shrug = 0.3 * gate(t, 21.9, 22.6, 0.2) + 0.25 * gate(t, 24.4, 25.6, 0.4); o.pose(p);
    },
    reset() { m.root.visible = thimble.visible = mat.visible = false; },
  };
}
