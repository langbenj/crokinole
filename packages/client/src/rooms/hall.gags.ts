/** Hall comedy: an over-keen referee, a banner with bad knots, an urn that will not stop. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { easeIn, easeOut, mix, smooth, track, type Gag } from './gags.ts';
import { gag } from './baked.ts';
import { contact, part } from './beast.ts';
import { blend, type Actor, type ActorPose } from './people.ts';
import { drape } from './drape.ts';
import { breathe, drift, gate, hip, lin, own, person, route, shake, sit, stand, walk, type V3 } from './crowd.ts';

export async function hallGags(ctx: RoomCtx, probe: (k: string) => AmbientCube): Promise<{ gags: Gag[]; update(dt: number, t: number): void; cast: { olga: Actor; walt: Actor; farA: Actor; farB: Actor; gus: Actor; big: THREE.Object3D } }> {
  const { kit, root } = ctx, dir = 'models/rooms/hall/';
  const P = Math.PI, H = (h: number) => FLOOR + h;
  const [props, olga, walt, rosa, dev, gus, jan, ref, theo, farA, farB] = await Promise.all([
    kit.glb(`${dir}props${kit.high ? '' : '-low'}.glb`),
    person(ctx, 'hall', 'olga', probe('ref'), -3.55, -2.9, P / 2), person(ctx, 'hall', 'walt', probe('ref'), -1.55, -2.9, -P / 2),
    person(ctx, 'hall', 'rosa', probe('near'), 1.5, 3.0, P / 2), person(ctx, 'hall', 'dev', probe('near'), 3.5, 3.0, -P / 2),
    person(ctx, 'hall', 'gus', probe('urn'), -1.02, 3.10, -1.15), person(ctx, 'hall', 'jan', probe('urn'), -2.32, 2.98, 0.95),
    person(ctx, 'hall', 'referee', probe('ref'), 3.4, -2.0, -P / 2), person(ctx, 'cafe', 'theo', probe('urn'), -2.92, 2.62, 0.95, true),
    person(ctx, 'hall', 'jan', probe('far'), 1.75, -4.5, P / 2, true), person(ctx, 'hall', 'dev', probe('far'), 3.75, -4.5, -P / 2, true),
  ]);
  for (const a of [gus, jan, theo, ref]) a.root.add(contact(kit, 0.62, 0.5, 0.5));
  const get = (n: string, p: string) => part(kit, props.scene, n, probe(p));
  let skip = 0, busy = '';

  // ------------------------------------------------ everyday life
  const olgaIdle = (t: number) => sit(t, 1, 0.26), waltIdle = (t: number) => sit(t, 4, 0.26);
  const queue = (t: number, s: number) => stand(t, s, { leftHand: [0.16, 1.02, 0.24], rightHand: [-0.15, 1.05, 0.26], leftPalm: [-1, 0, 0.3], rightPalm: [1, 0, 0.3], leftGrip: 0.5, rightGrip: 0.55 }, s === 7 ? hip(jan) : hip(theo));
  const gusIdle = (t: number) => stand(t, 6, { look: [0.1 * drift(t, 3), 0.22, 0], leftHand: [0.20, 0.99, 0.30], rightHand: [-0.18, 1.0, 0.34], leftGrip: 0.4, rightGrip: 0.45 }, hip(gus));

  // ------------------------------------------------ referee and the cheek
  const card = get('card', 'ref'); card.visible = false; root.add(card);
  const REF: [number, number] = [-0.82, -2.42], refYaw = Math.atan2(-1.5 - REF[0], -2.82 - REF[1]);
  const reach: ActorPose = { lean: 0.42, bend: 0.42, look: [0.1, 0.15, -0.08], rightHand: [-0.05, 0.82, 0.70], rightPoint: [0.1, 0, 1], rightGrip: 0.55, leftHand: [0.24, 0.795, 0.36], hips: [-0.03, 0.585, 0.02], tip: -0.26, sway: 0.10 };
  const referee = gag({ id: 'referee-cheek', duration: 30, side: -1, cues: ['miss', 'twenty'], show: [ref.root], play(t) {
    busy = 'ref';
    const r = route(t, [[0, 3.6, -2.0], [4.7, -1.75, -1.95], [5.3, -1.75, -1.95], [7.0, REF[0], REF[1]], [26.2, REF[0], REF[1]], [30, 3.6, -2.0]], 1.3);
    const backing = t > 5.2 && t < 7.1; // he has walked past it, stops dead, reverses
    const yaw = t < 5.2 ? r.yaw : t < 26 ? mix(-P / 2 - 0.05, refYaw, smooth((t - 5.6) / 1.4)) : track(t, [[25.6, refYaw], [26.4, P / 2 + 2 * P - 2 * P, smooth]]);
    ref.root.position.set(r.x, FLOOR, r.z); ref.root.rotation.y = yaw;
    const w = walk(backing ? -r.ph : r.ph, r.k, hip(ref), { look: [t < 3.6 ? 0 : 0.0, 0.05, 0] });
    if (t > 3.8 && t < 5.3) w.look = [-0.9 * smooth((t - 3.8) / 0.5), 0.35, 0]; // eyes catch on something
    const seen: ActorPose = stand(t, 2, { look: [0, 0.38 + 0.05 * Math.sin(t * 3), 0.1], lean: 0.12, leftHand: [0.25, 1.0, -0.02], rightHand: [-0.25, 1.0, -0.02], leftElbow: [1, 0, -0.3], rightElbow: [-1, 0, -0.3], leftGrip: 0.6, rightGrip: 0.6 }, hip(ref));
    const kneel: ActorPose = { hips: [0, 0.47, -0.05], lean: 0.12, bend: 0.12, look: [0, 0.35, 0], leftFoot: [0.13, 0, 0.30], leftKnee: [0.15, 0.5, 1], rightFoot: [-0.12, 0.02, -0.42], rightKnee: [-0.1, -0.6, 1], leftHand: [0.17, 0.58, 0.36], rightHand: [-0.25, 0.55, 0.12], leftGrip: 0.3, rightGrip: 0.3 };
    const scan = gate(t, 10.2, 12.2, 0.3) * Math.sin((t - 10.2) * 3.4);
    const peer: ActorPose = { ...kneel, hips: [0, 0.46, -0.14], lean: 0.72, bend: 0.55, look: [0.25 * scan, -0.35, 0.42 + 0.12 * scan], leftHand: [0.22, 0.05, 0.62], leftPalm: [0, -1, 0], leftPoint: [0, 0, 1], leftGrip: 0.05 };
    const seat = own(ref, -1.50, H(0.463), -2.74), swish = track(t, [[13.0, 0], [13.6, 1], [14.0, 0.3], [14.5, 1], [14.8, 0.85], [19.6, 0.85]]);
    const tug = gate(t, 20.0, 20.15, 0.12) * 0.06 + gate(t, 20.9, 21.05, 0.12) * 0.09 + track(t, [[21.8, 0], [22.35, 0.16], [22.45, 0.5, easeOut]]);
    const hold: V3 = [mix(seat[0] + 0.10, seat[0], swish), seat[1] + 0.0, mix(seat[2] - 0.34, seat[2] - 0.13, swish) - tug];
    const slide: ActorPose = { ...peer, lean: 0.55 - tug, look: [0.1, -0.1, 0.25], rightHand: hold, rightPoint: [0, 0, 1], rightPalm: [0, -1, 0], rightGrip: 0.45 };
    const fallen: ActorPose = { hips: [0, 0.14, -0.42], lean: -0.32, bend: 0.25, look: [0, -0.05, 0], leftFoot: [0.2, 0.02, 0.38], rightFoot: [-0.22, 0.03, 0.42], leftKnee: [0.4, 1, 0.4], rightKnee: [-0.4, 1, 0.4], leftHand: [0.38, 0.03, -0.62], leftPalm: [0, -1, 0], leftGrip: 0, rightHand: [-0.2, 0.62, 0.1], rightPoint: [0, 1, 0.2], rightPalm: [0, 0, 1], rightGrip: 0.5, jaw: 0.12 };
    const verdict: ActorPose = { ...fallen, rightHand: [-0.24, 0.95 + 0.03 * Math.sin(t * 9), 0.12], look: [-0.5, -0.1, 0] };
    let p: ActorPose = blend(w, seen, gate(t, 7.0, 8.0, 0.35));
    p = blend(p, kneel, track(t, [[8.0, 0], [8.9, 1]])); p = blend(p, peer, track(t, [[9.3, 0], [10.1, 1]])); p = blend(p, slide, track(t, [[12.3, 0], [12.9, 1]]));
    const face = track(t, [[16.2, 0], [16.8, 1], [19.4, 1], [19.8, 0]]); // the slow look up
    p = blend(p, { ...slide, lean: 0.35, bend: 0.2, look: [0.15, -0.55, 0] }, face);
    p = blend(p, fallen, track(t, [[22.4, 0], [22.8, 1, easeOut]])); p = blend(p, verdict, gate(t, 23.8, 25.0, 0.3)); p = blend(p, w, track(t, [[25.1, 0], [26.2, 1]]));
    ref.pose(p);
    // the card: in his hand, then trapped, then his again
    card.visible = t > 12.4 && t < 25.6; const hw = ref.world('finger2-2_R'); card.position.copy(hw); card.rotation.set(0, yaw, 0);
    if (t > 22.6) card.rotation.set(-1.2, yaw, 0, 'YXZ');
    // Walt leans for a long shot, one cheek in the air, and stays there
    const up = track(t, [[0.8, 0], [2.6, 1], [18.2, 1], [19.6, 0]]);
    const wob = up * 0.02 * Math.sin(t * 2.6);
    const look = track(t, [[14.9, 0], [16.4, 1], [19.7, 1], [20.4, 0.3], [22.5, 0.3], [22.9, 1.05], [25, 1.05], [25.6, 0]]);
    const q = blend(waltIdle(t), { ...reach, tip: -0.26 + wob, twist: 0.55 * look, look: [mix(0.1, 1.25, look), mix(0.15, 0.25, look), 0] }, Math.max(up, 0.0)); if (up <= 0) { q.look = [1.25 * look, 0.24, 0]; q.twist = 0.5 * look; }
    if (t > 26) { q.rightHand = [-0.05, 0.80, mix(0.42, 0.52, gate(t, 26.6, 27.0, 0.2))]; }
    walt.pose(q);
    // Olga sees all of it
    const watch = gate(t, 9.0, 18.6, 0.6), palm = track(t, [[19.0, 0], [19.7, 1], [25.0, 1], [26.0, 0]]);
    olga.pose(blend(blend(olgaIdle(t), sit(t, 1, 0.26, { look: [-0.35, 0.10, 0.12], bend: 0.18 }), watch), sit(t, 1, 0.26, { look: [0, 0.55, 0], bend: 0.44, rightHand: [-0.03, 0.985, 0.41], rightPoint: [0.25, 1, -0.1], rightPalm: [0.1, 0, -1], rightGrip: 0.15, rightElbow: [-0.4, -1, 0.3] }), palm));
  }, reset() { busy = ''; card.visible = false; } });

  // ------------------------------------------------ banner
  const TX = 0.55, TZ = -5.35, T = 0.746, big = get('trophy', 'banner'), bigAt = new THREE.Vector3(TX - 0.30, H(T), TZ); big.position.copy(bigAt); root.add(big);
  const V = (x: number, h: number, z: number) => new THREE.Vector3(x, H(h), z);
  const cloth = drape({ width: 4.2, height: 0.82, nx: kit.high ? 34 : 24, ny: kit.high ? 9 : 6, origin: V(-1.55, 2.42, -5.36), along: new THREE.Vector3(1, 0, 0),
    pins: [{ i: 0, j: 0, until: 5.2 }, { i: kit.high ? 34 : 24, j: 0, until: 1.6 }, { i: kit.high ? 17 : 12, j: 0, until: 10.4 }],
boxes: [[V(TX - 0.96, 0, TZ - 0.37), V(TX + 0.96, 0.75, TZ + 0.37)], [V(TX - 0.2, 0.7, TZ - 0.13), V(TX + 0.2, 1.44, TZ + 0.13)], [V(TX + 0.18, 0.7, TZ - 0.11), V(TX + 0.46, 1.27, TZ + 0.11)], [V(TX - 0.68, 0.7, TZ - 0.07), V(TX - 0.52, 1.14, TZ + 0.07)], [V(TX + 0.54, 0.7, TZ - 0.07), V(TX + 0.70, 1.16, TZ + 0.07)], [V(-6, 0, -7), V(6, 0.8, -5.86)]], floor: FLOOR, seconds: 14 });
  const tex = kit.keep(clothTexture());
  const bMat = kit.keep(new THREE.MeshStandardMaterial({ map: tex, color: 0xf2ead8, roughness: 0.9, side: THREE.DoubleSide }));
  const banner = new THREE.Group(), bm = new THREE.Mesh(kit.keep(cloth.geometry), bMat); bm.frustumCulled = false; banner.add(bm); kit.ambient(banner, probe('banner'), 0.2); root.add(banner);
  const rope = kit.keep(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 6)), rMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0x6f6350, roughness: 1 }));
  const ropes = [-1.55, 0.52, 2.59].map((x) => { const m = new THREE.Mesh(rope, rMat); m.position.set(x, H(2.63), -5.36); root.add(m); return m; });
  let down = false, wasDown = false, lastT = 99;
  const bannerGag = gag({ id: 'banner', duration: 20, side: -1, stay: true, cues: ['win', 'twenty'], play(t) {
    if (t < lastT) wasDown = down; lastT = t;
    // if it already fell, someone hoists it back up first
    const hoist = wasDown ? 3.2 : 0, c = t < hoist ? 12 * (1 - smooth(t / 3)) : Math.min(14, t - hoist);
    cloth.pose(c); down = c > 11;
    [5.2, 10.4, 1.6].forEach((at, i) => { ropes[i]!.rotation.z = 0.35 * shake(c - at, 9, 1.6); });
    const k = c - 11.05, tip = t < hoist ? 0 : track(k, [[0, 0], [0.5, 0.35, easeOut], [1.7, 0.42], [2.2, 1.62, easeIn], [2.35, 1.5], [2.5, 1.62]]); // teeters, thinks about it, goes
    const roll = k > 2.4 ? smooth((k - 2.4) / 1.6) : 0;
    big.rotation.set(0, roll * -2.4, tip * 1.0, 'YXZ'); big.position.set(bigAt.x - 0.10 * lin(tip) - 0.28 * roll, bigAt.y + 0.055 * lin((tip - 0.4) / 1.2), bigAt.z + 0.10 * roll);
  }, reset() { lastT = 99; } });

  // ------------------------------------------------ the urn
  const UX = -1.6, TAP: V3 = [UX, H(0.742 + 0.062), 3.51], TOP = H(0.756);
  const lever = get('lever', 'urn'); lever.position.set(UX, H(0.742 + 0.115), 3.525); root.add(lever);
  const cups = [0, 1, 2, 3, 4].map(() => { const g = new THREE.Group(), l = get('coffee', 'urn'); g.add(get('cup', 'urn'), l); l.name = 'level'; g.visible = false; root.add(g); return { g, l }; });
  const brown = kit.keep(new THREE.MeshStandardMaterial({ color: 0x2a1206, roughness: 0.12 }));
  const stream = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(0.0042, 0.003, 1, 8).translate(0, -0.5, 0)), brown); stream.visible = false; stream.position.set(...TAP); root.add(stream);
  const puddle = new THREE.Mesh(kit.keep(new THREE.CircleGeometry(1, 40).rotateX(-P / 2)), kit.keep(new THREE.MeshStandardMaterial({ color: 0x1c0b04, roughness: 0.08, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }))); puddle.visible = false; puddle.position.set(UX - 0.02, H(0.745), 3.40); root.add(puddle);
  /** When each cup goes under the tap and when it is snatched away: faster and faster. */
  const swap = [0.6, 5.0, 7.4, 9.2, 10.4, 11.4], park = [0, 1, 2, 3, 4].map((i) => [UX - 0.20 - 0.085 * (i % 3), 3.47 + 0.10 * Math.floor(i / 3) + 0.01 * i] as const);
  const urnGag = gag({ id: 'urn', duration: 36, side: 1, cues: ['miss'], play(t) {
    busy = 'urn';
    const plug = gate(t, 12.4, 21.6, 0.16) + gate(t, 25.6, 27.2, 0.12);
    const flow = (t > 1.5 && t < 21.6) || (t > 23.6 && t < 28.0) ? 1 - lin(plug) : 0;
    lever.rotation.x = 0.7 * track(t, [[1.3, 0], [1.5, 1], [3.3, 1], [3.45, 0], [3.7, 0.5], [3.8, 0], [3.95, 0.5], [4.05, 0], [4.2, 0.5], [4.3, 0]]);
    let under = -1;
    cups.forEach(({ g, l }, i) => {
      const a = swap[i]!, b = swap[i + 1]!, m = smooth((t - b) / 0.45), arr = smooth((t - a) / 0.35);
      g.visible = t > a; if (t > a && t < b) under = i;
      const px = mix(UX - 0.22 * (1 - arr), park[i]![0], m), pz = mix(3.51 - 0.18 * (1 - arr), park[i]![1], m);
      g.position.set(px, TOP + 0.10 * (1 - arr) + 0.07 * Math.sin(m * P) - 0.010 * m, pz);
      const full = lin((Math.min(t, b) - Math.max(a + 0.3, 1.5)) / (i === 0 ? 2.5 : 1.7)); l.position.y = 0.012 + 0.074 * full; l.scale.setScalar(0.72 + 0.26 * full); l.visible = full > 0.01;
    });
    stream.visible = flow > 0.05; stream.scale.set(0.9 + 0.12 * Math.sin(t * 40), under >= 0 ? 0.045 : 0.062, 0.9 + 0.12 * Math.cos(t * 37)); 
    const spill = track(t, [[4.0, 0], [5.0, 0.05, lin], [11.4, 0.06, lin], [12.4, 0.10, lin], [23.6, 0.10], [25.6, 0.17, lin], [27.2, 0.17], [28.0, 0.19, lin]]); puddle.visible = spill > 0; puddle.scale.set(spill * 1.25, 1, spill * 0.8);
    // Gus
    const tapHand = own(gus, UX + 0.05, H(0.742 + 0.10), 3.44), lev = own(gus, UX + 0.05, H(0.742 + 0.165), 3.48);
    const base = gusIdle(t), jab = gate(t, 1.2, 1.5, 0.15) + gate(t, 3.2, 3.4, 0.1) + gate(t, 3.65, 3.8, 0.06) + gate(t, 3.9, 4.05, 0.06) + gate(t, 4.15, 4.3, 0.06);
    let q: ActorPose = { ...base, lean: 0.12, bend: 0.12, look: [-0.05, 0.42, 0] };
    const c = cups.findIndex((_, i) => t > swap[i]! - 0.35 && t < swap[i]! + 0.4), d = cups.findIndex((_, i) => t > swap[i + 1]! - 0.05 && t < swap[i + 1]! + 0.5);
    if (c >= 0) { const w = cups[c]!.g.position; q.rightHand = own(gus, w.x + 0.07, Math.max(w.y, TOP) + 0.05, w.z - 0.05); q.rightGrip = 0.55; }
    if (d >= 0) { const w = cups[d]!.g.position; q.leftHand = own(gus, w.x + 0.05, w.y + 0.05, w.z - 0.07); q.leftGrip = 0.55; }
    q = blend(q, { ...q, rightHand: lev, rightPoint: [0, -0.2, 1], rightGrip: 0.6 }, lin(jab));
    const panic = gate(t, 4.4, 11.6, 0.5); q.shrug = 0.35 * panic; q.look = [q.look![0] + 0.25 * panic * Math.sin(t * 5), 0.42, 0];
    const empty = gate(t, 11.5, 12.2, 0.15); q = blend(q, { ...q, look: [0.1, 0.05, 0], leftHand: [0.34, 1.12, 0.32], leftPalm: [0, 1, 0], leftGrip: 0.1 }, empty);
    const thumb: ActorPose = { ...q, lean: 0.20, bend: 0.22, rightHand: tapHand, rightPoint: [0.25, 0.35, 1], rightGrip: 0.7, look: [0, 0.48, 0], shrug: 0.25 - 0.22 * smooth((t - 13) / 1.2) };
    const over = gate(t, 18.4, 20.6, 0.5); thumb.look = [-1.2 * over, mix(0.48, 0.08, over), 0]; thumb.twist = -0.35 * over; // looks round at us: yes, still here
    q = blend(q, thumb, lin(plug));
    const relax = gate(t, 21.9, 23.5, 0.4); q = blend(q, stand(t, 6, { look: [0.1, -0.15, 0], shrug: 0, leftHand: [0.3, 0.95, 0.05], rightHand: [-0.05, 1.45, 0.28], rightPoint: [0.8, 0.3, -0.2], rightPalm: [0, 0, -1] }, hip(gus)), relax); // wipes his brow
    const froze = gate(t, 23.65, 25.1, 0.05); q = blend(q, stand(5, 6, { shrug: 0.9, look: [0.35, -0.1, 0.1], leftHand: [0.32, 1.05, 0.12], rightHand: [-0.3, 1.1, 0.16] }, hip(gus)), froze);
    const whack = track(t, [[27.2, 0], [27.7, -1], [27.95, 1, easeIn], [28.5, 1], [29.4, 0]]);
    if (t > 27.2 && t < 29.4) { const hit = own(gus, UX, H(1.27), 3.66), wind: V3 = [-0.2, 1.75, 0.15]; q = blend(q, { ...q, rightHand: whack < 0 ? wind : hit, rightGrip: whack < 0 ? 0.9 : 0.1, rightPalm: [0, -1, 0], look: [0, 0.2, 0] }, Math.abs(whack)); }
    gus.root.rotation.y = -1.15 - 0.9 * relax; gus.pose(q);
    // the others lose interest, take a coffee each and go; back again before the end
    const go = (a: Actor, s: number, t0: number, x0: number, z0: number, yaw0: number, cup: number, h: number) => {
      const r = route(t, [[t0, x0, z0], [t0 + 2.4, -4.6, z0 - 0.9], [30.5 + s * 0.1, -4.6, z0 - 0.9], [33.4 + s * 0.12, x0, z0]], 1.25), leaving = t > t0 && t < 33.6 + s * 0.12;
      a.root.position.set(r.x, FLOOR, r.z); a.root.rotation.y = !leaving ? yaw0 : t < 30.4 ? mix(yaw0, -P / 2 - 0.35, smooth((t - t0) / 0.5)) : mix(P / 2 - 0.35, yaw0, smooth((t - 32.8) / 0.7)); a.root.visible = !(t > t0 + 2.6 && t < 30.4);
      const look = gate(t, 4.2, 12, 0.6), other = gate(t, 14.0, 15.6, 0.3), take = gate(t, t0 - 1.1, t0 - 0.2, 0.4);
      let p: ActorPose = queue(t, s); p = blend(p, { ...p, look: [s === 7 ? 0.05 : -0.1, 0.32, 0], lean: 0.08 }, look); p = blend(p, { ...p, look: [s === 7 ? 0.9 : -0.9, 0.05, 0] }, other);
      if (take > 0) p = blend(p, { ...p, lean: 0.3, rightHand: own(a, cups[cup]!.g.position.x, TOP + 0.07, cups[cup]!.g.position.z - 0.06), rightGrip: 0.55, look: [-0.3, 0.45, 0] }, take);
      if (leaving) { const w = walk(r.ph, r.k, h); p = blend(p, { ...w, rightHand: [-0.14, 1.1, 0.32], rightPalm: [1, 0, 0.2], rightGrip: 0.55 }, smooth((t - t0) / 0.4)); }
      a.pose(p);
      if (t > t0 - 0.4 && t < t0 + 2.6) { const w = a.world('finger3-1_R'); cups[cup]!.g.position.set(w.x, w.y - 0.05, w.z); }
      if (t >= t0 + 2.6) cups[cup]!.g.visible = false;
    };
    go(jan, 7, 16.6, -2.32, 2.98, 0.95, 1, hip(jan)); go(theo, 8, 17.6, -2.92, 2.62, 0.95, 2, hip(theo));
  }, reset() { busy = ''; lever.rotation.x = 0; stream.visible = false; gus.root.rotation.y = -1.15; } });

  // ------------------------------------------------ nodding off at the board
  const BX = 2.5, BZ = 3.0, TOPB = H(0.742 + 0.057), puck = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 20)), kit.keep(new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.4 })));
  const puckHome = new THREE.Vector3(BX + 0.16, TOPB, BZ - 0.17), puckBox = new THREE.Group(); puckBox.add(puck); kit.ambient(puckBox, probe('near'), 0.4); puckBox.position.copy(puckHome); root.add(puckBox);
  const nap = gag({ id: 'nap', duration: 27, side: 1, cues: ['twenty', 'win'], play(t) {
    busy = 'nap';
    // three nods, each deeper; the third one lands
    const nod = track(t, [[0.8, 0], [2.6, 0.45], [2.75, 0, easeOut], [4.0, 0], [6.4, 0.8], [6.6, 0, easeOut], [7.8, 0], [10.0, 1], [20.6, 1], [20.85, 0, easeOut]]);
    const thud = shake(t - 10.0, 26, 6) * 0.03, jolt = gate(t, 2.7, 3.2, 0.06) + gate(t, 6.55, 7.1, 0.06) + gate(t, 20.8, 21.6, 0.06), snore = gate(t, 11, 20.4, 0.6) * breathe(t, 0.3);
    const awake = sit(t, 2, 0.26, { rightHand: [-0.10, 0.80, 0.44], rightPoint: [0.2, 0, 1] });
    const asleep = sit(t, 2, 0.26, { hips: [0, 0.55, 0.0], lean: 0.44, bend: 0.62 + 0.015 * snore, shrug: 0.05 + 0.06 * snore, look: [0.12, 0.34 + thud, 0.25], jaw: 0.10 + 0.03 * snore, rightHand: [-0.27, 0.795, 0.40], leftHand: [0.27, 0.795, 0.38] });
    let r = blend(awake, asleep, nod); r = blend(r, { ...awake, lean: -0.02, bend: 0.06, look: [0, 0.05, 0], shrug: 0.45 }, lin(jolt));
    const see = gate(t, 21.9, 23.6, 0.25), accuse = gate(t, 23.7, 26.2, 0.25); r = blend(r, { ...awake, lean: 0.2, bend: 0.4, look: [0, 0.42, 0] }, see); r = blend(r, { ...awake, lean: 0.05, bend: 0.12, look: [0, 0.0, 0.12], leftHand: [0.26, 1.0, 0.36], leftPalm: [0, 1, 0], leftGrip: 0.1 }, accuse);
    rosa.pose(r);
    // Dev waits, waves a hand before her face, then walks a disc home with one finger
    const wave = gate(t, 11.8, 13.6, 0.3), push = track(t, [[15.0, 0], [16.0, 0.42], [16.6, 0.42], [18.2, 1]]), touch = gate(t, 14.5, 18.4, 0.4), look = gate(t, 14.0, 14.9, 0.15) + gate(t, 16.05, 16.6, 0.1);
    puckBox.position.set(mix(puckHome.x, BX, push), TOPB - 0.012 * smooth((push - 0.94) / 0.06), mix(puckHome.z, BZ, push)); puckBox.visible = push < 0.999 || t < 26.5;
    const rest = sit(t, 5, 0.26, { look: [0, 0.22, 0.05], leftHand: [0.10, 1.02, 0.30], leftPoint: [-0.3, 1, -0.2], leftPalm: [-0.3, 0, -1], leftElbow: [0.5, -1, 0.2], leftGrip: 0.7 });
    let d = blend(rest, { ...rest, hips: [0, 0.60, 0.04], lean: 0.34, bend: 0.2, look: [0, 0.15, 0], rightHand: [-0.02 + 0.10 * Math.sin(t * 9), 1.12, 0.66], rightPoint: [0, 1, 0.2], rightPalm: [0, 0, 1], rightGrip: 0.05 }, wave);
    d = blend(d, { ...rest, hips: [0, 0.59, 0.03], lean: 0.28, bend: 0.34, look: [-0.95 * lin(look), 0.35 - 0.3 * lin(look), 0], rightHand: own(dev, puckBox.position.x + 0.035, TOPB + 0.045, puckBox.position.z), rightPoint: [0, -0.45, 1], rightGrip: 0.5 }, touch);
    d = blend(d, { ...rest, look: [0.75, -0.3, 0] }, gate(t, 20.9, 26.4, 0.2)); // studies the ceiling
    dev.pose(d);
  }, reset() { busy = ''; puckBox.position.copy(puckHome); puckBox.visible = true; } });

  const life = (t: number) => {
    if (busy !== 'ref') { olga.pose(olgaIdle(t)); walt.pose(waltIdle(t)); }
    if (busy !== 'urn') { gus.pose(gusIdle(t)); jan.root.visible = theo.root.visible = true; jan.pose(queue(t, 7)); theo.pose(queue(t, 8)); }
    const f = Math.max(0, Math.sin(t * 0.35)) ** 12; // now and then somebody flicks
    if (busy !== 'nap') { rosa.pose(sit(t, 2, 0.26, { rightHand: [-0.10, 0.80, 0.44 + 0.06 * f], rightPoint: [0.2, 0, 1] })); dev.pose(sit(t, 5, 0.26, { look: [0.1 * drift(t, 2), 0.22, 0.05], leftHand: [0.10, 1.02, 0.30], leftPoint: [-0.3, 1, -0.2], leftPalm: [-0.3, 0, -1], leftElbow: [0.5, -1, 0.2], leftGrip: 0.7 })); }
    if (!kit.high && t > 0) return; // too small to notice on a phone
    farA.pose(sit(t, 9)); farB.pose(sit(t, 11, 0.28, { bend: 0.18 + 0.01 * breathe(t), lean: -0.05 }));
  };
  life(0);
  referee.uses = ['referee', 'olga', 'walt', 'lane']; bannerGag.uses = ['banner', 'trophy']; urnGag.uses = ['urn', 'gus']; nap.uses = ['rosa', 'dev'];
  return { gags: [referee, bannerGag, urnGag, nap], cast: { olga, walt, farA, farB, gus, big }, update(_dt, t) { if (kit.high || busy || skip++ % 2 === 0) life(t); } };
}

/** Plain canvas with creases and a sewn hem; no words. */
function clothTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 400; const g = c.getContext('2d')!; g.scale(2, 2);
  g.fillStyle = '#e9e0cc'; g.fillRect(0, 0, 1024, 200);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${i % 2 ? '90,70,40' : '255,250,235'},0.05)`; const h = i % 3 === 0; g.fillRect(Math.random() * 1024, Math.random() * 200, h ? 26 : 1, h ? 1 : 14); }
  for (let i = 1; i < 8; i++) { g.fillStyle = 'rgba(80,60,35,0.13)'; g.fillRect(i * 128, 0, 2, 200); g.fillStyle = 'rgba(255,255,245,0.25)'; g.fillRect(i * 128 + 2, 0, 2, 200); }
  g.fillStyle = '#8f2f26'; g.fillRect(0, 22, 1024, 9); g.fillRect(0, 169, 1024, 9); g.strokeStyle = 'rgba(70,50,30,0.35)'; g.setLineDash([5, 3]); g.strokeRect(6, 6, 1012, 188);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const TEXT = 'CROKINOLE TOURNAMENT', font = (px: number) => `${px}px 'Young Serif', Georgia, serif`;
  const paint = () => { g.setLineDash([]); g.font = font(100); g.font = font(Math.min(92, (100 * 930) / g.measureText(TEXT).width)); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(TEXT); g.fillStyle = '#8a241c'; g.fillText(TEXT, 512, 100 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); t.needsUpdate = true; };
  void document.fonts.load(font(80), TEXT).then(paint, paint); return t;
}

