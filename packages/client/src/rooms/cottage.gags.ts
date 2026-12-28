/** Porch comedy: a raccoon empties the cooler, a canoe leaves without its owner, a goose takes an interest. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { AmbientCube } from './kit.ts';
import { FLOOR } from './kit.ts';
import { easeBack, easeIn, easeOut, mix, smooth, track, type Gag, type Key } from './gags.ts';
import { gag } from './baked.ts';
import { add, contact, loadBeast, part, trot, type Beast, type Turn } from './beast.ts';
import { loadActor } from './people.ts';

type Probe = (k: string) => AmbientCube;
const lin = (x: number) => Math.max(0, Math.min(1, x));
/** A quick damped wobble that starts at t = 0. */
const shake = (t: number, f: number, d: number) => (t < 0 ? 0 : Math.sin(t * f) * Math.exp(-t * d));
/** 1 inside [a, b] with soft edges e. */
const gate = (t: number, a: number, b: number, e = 0.25) => smooth((t - a) / e) * (1 - smooth((t - b) / e));

export async function cottageGags(ctx: RoomCtx, probe: Probe): Promise<Gag[]> {
  const { kit, root } = ctx, dir = 'models/rooms/cottage/';
  const [props, coon, goose, man] = await Promise.all([
    kit.glb(`${dir}props${kit.high ? '' : '-low'}.glb`),
    loadBeast(kit, `${dir}raccoon`, ['pawL', 'pawR', 'footL', 'footR'], probe('cooler')),
    loadBeast(kit, `${dir}goose`, ['footL', 'footR'], probe('deck')),
    loadActor(kit, '../../cottage/wader', probe('lake')),
  ]);
  const get = (n: string, p = 'cooler') => part(kit, props.scene, n, probe(p));

  // ------------------------------------------------ cooler, always in the room
  const CX = 1.12, CZ = -1.82;
  const cooler = new THREE.Group(); cooler.position.set(CX, FLOOR, CZ); cooler.rotation.y = -0.22;
  const lid = get('lid'); lid.position.set(0, 0.36, -0.18);
  cooler.add(get('cooler'), lid, contact(kit, 0.95, 0.7)); root.add(cooler);
  const lidHome = lid.position.clone();

  const loot = ['sausage', 'bottle', 'melon'].map((n) => get(n));
  const stolenLid = get('lid'); stolenLid.rotation.set(0, Math.PI / 2, 0);
  const mouth: [number, number, number] = [0.115, 0.30, 0.355];
  for (const l of [...loot, stolenLid]) { l.visible = false; coon.hold('head', l, mouth); }
  loot[2]!.rotation.y = 0.75; loot[2]!.position.x += 0.035; loot[2]!.position.z += 0.04; stolenLid.position.y -= 0.03; stolenLid.rotation.set(0.25, 0.75, 0); stolenLid.children[0]!.position.z -= 0.0;
  const coonShade = contact(kit, 0.38, 0.75, 0.5); coon.root.add(coonShade); root.add(coon.root);

  /** in: at the cooler edge; out: gone behind the corner post. */
  const OUT: [number, number] = [2.95, -1.2], IN: [number, number] = [CX + 0.55, CZ + 0.05];
  interface Trip { go: number; there: number; up: number; dip: number; out: number; turn: number; gone: number }
  const trips: Trip[] = [
    { go: 0.2, there: 3.6, up: 4.1, dip: 6.1, out: 7.0, turn: 7.7, gone: 9.6 },
    { go: 10.3, there: 11.4, up: 11.7, dip: 12.1, out: 12.6, turn: 13.0, gone: 14.2 },
    { go: 14.8, there: 15.6, up: 15.8, dip: 16.1, out: 17.0, turn: 17.5, gone: 19.6 },
    { go: 22.0, there: 23.2, up: 23.6, dip: 24.1, out: 25.0, turn: 27.6, gone: 30.2 },
  ];
  const raccoonAt = (t: number): void => {
    const i = Math.max(0, trips.findIndex((q) => t < q.gone + 0.05)), n = i < 0 ? 3 : i, q = trips[n]!;
    const first = n === 0, last = n === 3;
    // path: the first entrance stops half way to check that nobody is looking
    const inn: Key[] = first ? [[q.go, 0], [1.5, 0.52, easeOut], [2.5, 0.52], [q.there, 1]] : [[q.go, 0], [q.there, 1, lin]];
    const bonk = last ? [[q.turn + 0.5, 1], [q.turn + 1.3, 0.42, lin], [q.turn + 1.55, 0.5, easeOut], [q.turn + 1.95, 0.5], [q.gone, 0, lin]] as Key[] : [[q.turn + 0.35, 1], [q.gone, 0, n === 2 ? smooth : lin]] as Key[];
    const s = t < q.turn ? track(t, inn) : track(t, bonk);
    const x = mix(OUT[0], IN[0], s), z = mix(OUT[1], IN[1], s) + 0.12 * Math.sin(s * Math.PI);
    const inYaw = Math.atan2(IN[0] - OUT[0], IN[1] - OUT[1]);
    // the melon and the lid leave backwards, so he can keep an eye on us
    const back = n >= 2;
    const yaw = back ? inYaw : track(t, [[q.turn, inYaw], [q.turn + 0.45, inYaw + Math.PI]]);
    const ds = (a: number) => (t < q.turn ? track(a, inn) : track(a, bonk));
    const moving = lin(Math.abs(ds(t + 0.05) - ds(t - 0.05)) * 14);
    const gait = trot(s * (first ? 4.4 : back ? 6 : 3.6) * (t < q.turn ? 1 : -1), moving, back ? 0.35 : 0.55);
    const up = gate(t, q.there, q.out + 0.1, 0.45); // front paws on the rim
    const dip = gate(t, q.dip, q.out - 0.35, 0.35);
    const rummage = dip * (Math.sin(t * 17) * 0.10 + Math.sin(t * 11) * 0.06);
    // looks straight at us: the pause before trip one, after the lid bangs, and the long one with the empty box
    const stare = (first ? gate(t, 1.4, 2.5, 0.12) + gate(t, 5.0, 5.9, 0.1) : 0) + (last ? gate(t, 25.3, 26.5, 0.14) + gate(t, 28.2, 31, 0.3) : 0);
    const lookLid = last ? gate(t, 26.6, 27.1, 0.15) : 0;
    const sniff = Math.sin(t * 22) * 0.025 * (1 - moving);
    const load = n === 2 && t > q.out ? 1 : 0;
    const body: Record<string, Turn> = {
      root: [-0.62 * up + 0.05 * load], spine: [-0.12 * up + 0.10 * dip], chest: [0.05 * up + 0.32 * dip],
      legL: [0.62 * up + 0.15 * up], legR: [0.62 * up - 0.1 * up], shinL: [-0.1 * up], shinR: [-0.05 * up],
      armL: [-0.35 * up + 0.25 * dip], armR: [-0.5 * up + 0.3 * dip + rummage], foreL: [0.55 * up], foreR: [0.7 * up + rummage],
      neck: [0.25 * up + 0.55 * dip - 0.12 * load, -0.42 + 0.42 * stare + rummage * 0.6], head: [0.3 * up + 0.45 * dip + sniff - 0.1 * stare - 0.12 * load, -0.36 + 0.5 * stare - 0.4 * lookLid, 0.12 * stare + rummage * 0.5 + (last ? 0.35 * gate(t, 26.0, 26.5, 0.12) : 0)],
      tail1: [-0.2 + 0.25 * up, 0.15 * Math.sin(t * 2.3)], tail2: [0, 0.2 * Math.sin(t * 2.3 - 0.6)], tail3: [0, 0.25 * Math.sin(t * 2.3 - 1.2)],
    };
    coon.place(x, FLOOR, z, yaw); coon.pose(add(gait, body));
    // lid: flipped by the nose, bangs against its stop, rattles
    const open = track(t, [[4.55, 0], [4.7, 0.25, easeIn], [5.0, 1.95, easeOut]]) + 0.18 * shake(t - 5.0, 26, 7) + 0.05 * shake(t - q.dip, 30, 5) * (t > 6 ? 1 : 0);
    lid.rotation.x = -open; lid.position.copy(lidHome); lid.visible = !(t > 27.35);
    loot.forEach((l, k) => { l.visible = k === n && t > trips[k]!.out - 0.4 && t < trips[k]!.gone; });
    const sw = 0.25 * Math.sin(t * 9) * moving;
    loot[0]!.rotation.set(sw - body['neck']![0] - body['root']![0], 0.75, sw * 0.6);
    stolenLid.visible = t > 27.35; stolenLid.rotation.z = 0.5 * shake(t - (trips[3]!.turn + 1.3), 24, 5);
  };
  const raccoon = gag({ id: 'raccoon-cooler', duration: 32, side: -1, cues: ['miss'], show: [coon.root], play: raccoonAt,
    reset() { lid.rotation.x = 0; lid.position.copy(lidHome); lid.visible = true; for (const l of [...loot, stolenLid]) l.visible = false; } });

  // ------------------------------------------------ raccoon at the cottage window
  const thief = await loadBeast(kit, `${dir}raccoon`, ['footL', 'footR'], probe('window').map((c) => c.map((v) => v * 2.6) as [number, number, number]));
  const snack = get('sausage', 'window'); thief.hold('head', snack, mouth); root.add(thief.root);
  const windowGag = gag({ id: 'raccoon-window', duration: 13, side: 1, cues: ['twenty'], show: [thief.root], play(t) {
    const rise = track(t, [[0.4, 0], [1.3, 0.35], [2.1, 0.35], [2.9, 1, easeOut], [9.2, 1], [12.2, 0, lin]]); // the exit is one long guilty sink
    const chew = (gate(t, 3.1, 4.9, 0.1) + gate(t, 7.6, 8.4, 0.1)) * Math.sin(t * 21);
    const freeze = gate(t, 5.0, 12.6, 0.08);
    const tilt = track(t, [[6.2, 0], [6.7, 1, easeBack], [7.3, 1], [7.5, 0]]);
    snack.position.y = -0.0; snack.scale.y = track(t, [[3.0, 1], [4.9, 0.55, lin], [7.6, 0.55], [8.4, 0.3, lin]]);
    thief.place(-1.84 + 0.05 * Math.sin(t * 1.7) * (1 - freeze), FLOOR + 0.35 + 0.42 * rise, 2.68, Math.PI);
    thief.pose({ root: [-1.15], legL: [1.1], legR: [1.1], chest: [0.15], neck: [0.55, -0.12, -0.42 - 0.12 * freeze], head: [0.45 + 0.04 * chew, -0.28 + (1 - freeze) * 0.25 * Math.sin(t * 2.2), -0.1 + 0.32 * tilt + 0.02 * chew],
      armL: [-0.5], armR: [-0.62], foreL: [-0.9 + 0.06 * chew], foreR: [-0.8 - 0.06 * chew], tail1: [0.5] });
    snack.rotation.set(0.05, 0.4, 0.05 * chew);
  } });

  // ------------------------------------------------ goose, closer each time
  const walkGoose = (g: Beast, ph: number, k: number, p: Record<string, Turn>) => {
    const a = Math.sin(ph * Math.PI * 2);
    g.pose(add({ root: [0, 0.10 * a * k, 0.10 * a * k], legL: [0.55 * a * k], footL: [-0.45 * a * k], legR: [-0.55 * a * k], footR: [0.45 * a * k], neck1: [0.10 * Math.cos(ph * Math.PI * 4) * k], head: [-0.10 * Math.cos(ph * Math.PI * 4) * k] }, p));
  };
  const gooseShade = contact(kit, 0.36, 0.6, 0.45); goose.root.add(gooseShade); root.add(goose.root);
  const deckY = FLOOR - 0.041;
  const gooseGag = gag({ id: 'goose-door', duration: 27, side: -1, cues: ['miss', 'twenty'], show: [goose.root], play(t) {
    // waddles in, stops. Every dash is short and every stop is longer than is comfortable.
    const X: Key[] = [[0, -3.7], [2.6, -2.12, lin], [6.4, -2.12], [7.0, -1.84, lin], [10.4, -1.84], [10.9, -1.65, lin], [14.2, -1.65], [14.5, -1.55, lin], [22.6, -1.55], [26.4, -3.7, lin]];
    const zk: Key[] = [[0, -3.75], [2.6, -3.7, lin], [6.4, -3.7], [7.0, -3.22, lin], [10.4, -3.22], [10.9, -2.84, lin], [14.2, -2.84], [14.5, -2.68, lin], [22.6, -2.68], [23.8, -3.1, lin], [26.4, -3.5, lin]];
    const x = track(t, X), z = track(t, zk);
    const faceUs = Math.atan2(0 - x, 0.66 - z);
    const yaw = track(t, [[0, Math.PI / 2 - 0.1], [6.2, Math.PI / 2 - 0.1], [6.45, faceUs, easeOut], [22.0, faceUs], [22.8, -Math.PI / 2 - 0.2], [27, -Math.PI / 2 - 0.2]]);
    const mv = Math.max(t < 2.6 ? 1 : 0, gate(t, 6.4, 6.95, 0.06), gate(t, 10.4, 10.85, 0.05), gate(t, 14.2, 14.45, 0.05), t > 22.7 ? 1 : 0);
    // side-eye first, then the slow turn of the head
    const eye = track(t, [[3.6, 0], [4.0, 1, easeBack], [6.2, 1], [6.4, 0]]);
    const press = track(t, [[15.4, 0], [16.4, 1], [21.4, 1], [21.8, 0]]); // beak to the mesh
    const tilt = track(t, [[8.2, 0], [8.5, 0.4, easeBack], [9.9, 0.4], [10.2, 0], [17.4, 0], [18.6, 0.75], [20.2, 0.75], [20.35, 0, easeOut]]);
    const honk = shake(t - 20.6, 30, 9) * 0.4 + gate(t, 20.55, 20.8, 0.07) * 0.7;
    goose.place(x, deckY, z, yaw);
    walkGoose(goose, t * 1.9, mv, { neck1: [0.30 * press + 0.12 * honk], neck2: [0.22 * press - 0.1 * honk, 0.25 * eye], neck3: [-0.10 * press - 0.3 * honk, 0.35 * eye], neck4: [-0.18 * press - 0.2 * honk, 0.35 * eye], head: [-0.22 * press - 0.45 * honk, 0.45 * eye, tilt], tail1: [0, 0.2 * shake(t - 21.0, 34, 3)] });
  } });

  // on the +z side the same bird stands on the chopping block outside the screen
  const goose2 = await loadBeast(kit, `${dir}goose`, ['footL', 'footR'], probe('yard')); root.add(goose2.root);
  const blockGag = gag({ id: 'goose-block', duration: 17, side: 1, cues: ['miss'], show: [goose2.root], play(t) {
    const hop = track(t, [[0.6, 0], [1.15, 1, easeOut], [14.6, 1], [15.0, 0, easeIn]]);
    const f = Math.atan2(0 - 1.18, -0.66 - 3.05);
    const turn = track(t, [[1.6, 1.5], [4.2, 1.5], [6.6, 0], [14.2, 0], [14.6, 0.5]]); // back to us, then it knows
    const low = track(t, [[8.6, 0], [9.6, 1], [12.4, 1], [12.6, 0, easeOut]]); // sinks its head without looking away
    const hiss = gate(t, 12.7, 13.5, 0.1);
    goose2.place(1.18, FLOOR + 0.683 - 1.1 * (1 - hop), 3.05 + 0.3 * (1 - hop), f + turn);
    goose2.pose({ neck1: [1.15 * low + 0.35 * hiss], neck2: [0.45 * low + 0.2 * hiss], neck3: [-0.5 * low - 0.2 * hiss], neck4: [-0.6 * low - 0.2 * hiss], head: [-0.5 * low - 0.15 * hiss, 0, 0.5 * gate(t, 7.2, 8.2, 0.2) + 0.03 * hiss * Math.sin(t * 60)], tail1: [0.1, 0.25 * shake(t - 13.6, 30, 3)] });
  } });

  // ------------------------------------------------ the canoe
  const WATER = FLOOR - 0.45, far = new THREE.Group(); root.add(far);
  const canoe = get('canoe', 'lake'), ghost = part(kit, props.scene, 'canoe', probe('lake'));
  ghost.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { const q = kit.own((m.material as THREE.MeshStandardMaterial).clone()); q.onBeforeCompile = (m.material as THREE.Material).onBeforeCompile; q.customProgramCacheKey = (m.material as THREE.Material).customProgramCacheKey; q.transparent = true; q.opacity = 0.42; q.side = THREE.DoubleSide; q.depthWrite = false; m.material = q; m.renderOrder = -9; } });
  // hides whatever is under water: drawn after the backdrop and the reflection, writes depth only
  const lid2 = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(70, 22).rotateX(-Math.PI / 2)), kit.keep(new THREE.MeshBasicMaterial({ colorWrite: false })));
  lid2.position.set(0, WATER, -16.5); lid2.renderOrder = -8;
  far.add(lid2, canoe, ghost, man.root); man.root.traverse((c) => { c.frustumCulled = false; });
  const ring = kit.keep(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2)), rings = [0, 1, 2].map(() => new THREE.Mesh(ring, kit.keep(new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0, depthWrite: false })))); far.add(...rings);
  const canoeGag = gag({ id: 'canoe', duration: 36, side: -1, cues: ['twenty', 'win'], show: [far], play(t) {
    // drifts at an even, insulting pace; surges a little whenever he gets near
    const cx = -10.4 + 0.7 * t + 0.9 * smooth((t - 20.4) / 1.4) + 1.3 * smooth((t - 25.2) / 1.6), cz = -11.5 - 0.01 * t;
    const bob = Math.sin(t * 1.3) * 0.015 + 0.05 * shake(t - 20.4, 5, 0.8) + 0.05 * shake(t - 25.2, 5, 0.8);
    canoe.position.set(cx, WATER + bob, cz); canoe.rotation.set(Math.sin(t * 0.9) * 0.03, 0.16 + 0.1 * Math.sin(t * 0.23), 0);
    ghost.position.set(cx, WATER - bob, cz); ghost.rotation.set(-canoe.rotation.x, canoe.rotation.y, 0); ghost.scale.y = -1;
    const mx = track(t, [[9, -11.5], [19.6, cx0(19.6) - 3.3, lin], [20.6, cx0(20.6) - 3.0, easeOut], [22.0, cx0(20.6) - 2.9], [24.6, cx0(24.6) - 3.35, lin], [25.5, cx0(24.6) - 1.7, easeOut], [30, cx0(24.6) - 1.7], [36, cx0(24.6) + 0.6, lin]]);
    const wade = (t > 9 && t < 19.8) || (t > 22 && t < 24.7) || t > 30 ? 1 : 0;
    const reach = gate(t, 19.4, 20.9, 0.4), dive = track(t, [[24.6, 0], [25.4, 1, easeIn], [27.4, 1], [28.3, 0, easeOut]]);
    const st = Math.sin(t * 5.2) * wade, stare = gate(t, 28.6, 30.4, 0.4);
    man.root.visible = t > 9; man.root.position.set(mx, WATER - 0.92 - 1.05 * dive, cz + 0.3); man.root.rotation.y = Math.PI / 2 - 0.25 - 0.9 * stare;
    man.pose({ hips: [0, 0.93, 0], lean: 0.16 + 0.35 * reach + 0.9 * dive, twist: 0.25 * st, look: [0.9 * stare, -0.1 * reach + 0.1 * stare], jaw: 0.25 * reach,
      leftHand: [0.42 - 0.2 * reach, 1.12 + 0.25 * reach + 0.12 * st - 0.25 * stare, 0.15 + 0.5 * reach + 0.25 * st + 0.3 * dive], rightHand: [-0.42 + 0.2 * reach, 1.12 + 0.3 * reach - 0.12 * st - 0.25 * stare, 0.15 + 0.55 * reach - 0.25 * st + 0.4 * dive],
      leftFoot: [0.12, 0, 0.2 * st], rightFoot: [-0.12, 0, -0.2 * st] });
    rings.forEach((r, i) => { const T = t > 25.2 ? t - 25.3 - i * 0.35 : (t * 0.8 + i / 3) % 1 * 2, on = t > 25.2 && t < 29 ? 1 : t > 9 ? 0.35 : 0; const k = Math.max(0, T); r.position.set(mx, WATER + 0.01, cz + 0.3); r.scale.setScalar(0.35 + k * 0.9); (r.material as THREE.MeshBasicMaterial).opacity = on * 0.5 * Math.max(0, 1 - k / 2.4) * (T > 0 ? 1 : 0); });
  } });
  function cx0(t: number): number { return -10.4 + 0.7 * t; }

  return [raccoon, gooseGag, canoeGag, windowGag, blockGag];
}
