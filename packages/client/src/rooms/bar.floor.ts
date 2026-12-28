/**
 * The bar's floor: the table by the window and the couple who sit at it. Only these two: more people drew the eye off the board.
 *   the window table   Rolf (dry) and Paula (loud), and the dog who sits by their plate
 *   and now and then a cat with somebody's sausages, or a goose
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
import { waitress } from './bar.waitress.ts';
import { floorKit, Glass, Pints, rail } from './bar.floor.kit.ts';

const PI = Math.PI, H = (h: number) => FLOOR + h, TOP = 0.74;
const T2 = { x: 1.06, z: -2.95, r: 0.33 };
const ROLF: Seat = { x: 0.76, z: -3.42, yaw: 0.50 }, PAULA: Seat = { x: 1.38, z: -3.42, yaw: -0.50 };
const BOARD = new THREE.Vector3(0, 0, 0), PLATE = new THREE.Vector3(1.16, H(TOP + 0.012), -2.74), DOG: Place = { x: 1.20, z: -2.46, yaw: -0.30 };

/** Somebody with a glass in front of him: lifts it now and then. */
class Drink {
  u = -1; private next: number; private gone = false;
  constructor(readonly me: Person, readonly glass: Glass, readonly rest: () => THREE.Vector3, readonly side: 'left' | 'right', private readonly every = 20) { this.next = 4 + me.rnd() * every; me.wear((p) => (this.u >= 0 ? sip(p, this.u, me.own(...(this.rest().toArray() as V3)), side, me) : p), 0.01); }
  start(): void { if (this.u < 0 && this.glass.level > 0.12) this.u = 0; }
  update(dt: number, ok: boolean): void {
    if (this.me.actor.absent) { this.gone ||= this.glass.on; this.glass.on = false; return; } this.glass.on ||= this.gone; this.gone = false; // on film he has his own glass
    if (this.u >= 0) { this.u += dt; if (this.u > 2 && this.u - dt <= 2) this.glass.level = Math.max(0.06, this.glass.level - 0.09); if (this.u > 4.3) this.u = -1; } else if (ok && (this.next -= dt) < 0) { this.next = this.every * (0.6 + 0.9 * this.me.rnd()); this.start(); }
  }
  /** After everybody is posed. */
  place(): void { if (sipping(this.u)) inHand(this.me.actor, this.side === 'left' ? 'L' : 'R', this.glass, 0.075, 0.75 * during(this.u, 1.3, 2.7, 0.45)); else { const r = this.rest(); this.glass.at(r.x, r.y, r.z); } }
}

export async function build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> {
  const k = floorKit(ctx, shared), { kit, root } = ctx, { busy, bus } = shared, offs: (() => void)[] = [];
  const cast = Promise.all([
    k.person('rolf', ROLF, 17, 2.3), k.person('paula', PAULA, 19, 2.1), k.person('ines', { x: -2.45, z: 0.12, yaw: PI }, 7, 1.5)]);
  const dogs = k.beast('models/rooms/cafe/dog', ['pawL', 'pawR'], DOG.x, DOG.z, 1.25), cats = k.beast('models/rooms/kitchen/cat', ['pawL', 'pawR', 'shinL', 'shinR'], 0, -1.4, 1.4, { hips: 'root', thighL: 'legL', thighR: 'legR' }), pintSrc = await kit.glb('models/rooms/common/pint.glb');
  const [rolf, paula, ines] = (await cast) as [Person, Person, Person], dog = await dogs, cat = await cats;
  k.clear(0.38, 0.86, -3.88, -3.36, 0.80); // the photographed chair and one stool make room; the right-hand window stool is for guests off the street
  k.furniture([ROLF, PAULA], [T2], undefined, 'couple'); // couple-chairs, couple-table, couple-shadows: on film they bring their own (public/films/bar.json hides these)
  const pints = new Pints(pintSrc.scene, 40); kit.ambient(pints.group, shared.light(1.5, -2.4, 1.5), 0.9); root.add(pints.group);
  const mat = (color: number, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => kit.own(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
  const thing = (g: THREE.BufferGeometry, m: THREE.Material, x = 1.6, z = -2.2) => { const o = new THREE.Mesh(kit.keep(g), m), w = new THREE.Group(); w.add(o); kit.ambient(w, shared.light(x, z, 1.3), 0.8); w.traverse((c) => { c.frustumCulled = false; }); root.add(w); return w; };
  const plate = thing(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.092, 0.012], [0.089, 0.014], [0.05, 0.004], [0, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 32), mat(0xcfc6b4, 0.35, 0, { side: THREE.DoubleSide })); plate.position.set(PLATE.x, H(TOP), PLATE.z); plate.name = 'sausage-plate';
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
  const rolfPint = pints.take(0.8), paulaPint = pints.take(0.65);
  const rolfRest = new THREE.Vector3(0.90, H(TOP), -2.86); const drinks = { rolf: new Drink(rolf, rolfPint, () => rolfRest, 'right', 24), paula: new Drink(paula, paulaPint, spot(1.27, -3.00), 'left', 19)  };
  /** Whose turn it is to talk, -1 Rolf .. 1 Paula, and how funny it is just now. */
  const turnOf = (t: number) => wander(t, 51, 0.10), funny = (t: number) => ease(wander(t, 52, 0.12) * 3 - 1.1) * (1 - 0.6 * quiet);
  const pal = (me: Person, sign: number, o: ActorPose) => (t: number): ActorPose => {
    const mine = ease(turnOf(t) * sign * 3 + 0.5) * (1 - 0.6 * quiet), base = sitting(me, t, o, [TOP, 0.25]); base.look = [sign * -0.62 + 0.25 * wander(t, me.seed + 3, 0.12), 0.04 + 0.06 * wander(t, me.seed + 5, 0.1), 0.04];
    return laughing(blend(listen(base, t, me.seed), talk(base, t, me.seed, 0.9), mine), t, me.seed, funny(t) * (sign > 0 ? 0.9 : 0.4));
  };
  rolf.sits = pal(rolf, -1, { lean: 0.04 }); paula.sits = pal(paula, 1, {});
  // ---------------------------------------------------------------- the animals
  let dogTurn = 0, dogUp = 0; const dogLook = new THREE.Vector3(0, H(0.4), 1), dogHead = [0, 0.05], wag = { v: 0.2 };
  const posedog = (dt: number, t: number) => {
    const yaw = DOG.yaw + dogTurn, dx = dogLook.x - DOG.x, dz = dogLook.z - DOG.z, a = Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)), e = Math.atan2(dogLook.y - H(0.55), Math.hypot(dx, dz)), q = 1 - Math.exp(-dt * 6);
    dogHead[0]! += (Math.max(-1.5, Math.min(1.5, a)) - dogHead[0]!) * q; dogHead[1]! += (Math.max(-0.6, Math.min(0.5, e)) - dogHead[1]!) * q; const y = dogHead[0]!, p = dogHead[1]!, br = Math.sin(t * 2.6), up = dogUp;
    const pose: Record<string, Turn> = { root: [-0.20 * up, 0, 0], chest: [0.012 * br - 0.16 * up, 0.12 * y, 0], neck: [-0.22 * p - 0.34 * up, 0.38 * y, 0], head: [-0.55 * p + 0.45 * up, 0.42 * y, 0.10 * wander(t, 71, 0.2)], earL: [0, 0, 0.12 * Math.max(0, wander(t, 72, 0.7) - 0.6)], earR: [0, 0, -0.12 * Math.max(0, wander(t, 73, 0.7) - 0.6)], tail1: [0, 0.45 * wag.v * Math.sin(t * 4.5), 0], tail2: [0, 0.5 * wag.v * Math.sin(t * 4.5 - 0.7), 0], armL: [-0.5 * up, 0, 0], foreL: [0.7 * up, 0, 0], armR: [-0.4 * up, 0, 0], foreR: [0.6 * up, 0, 0] };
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

  // ---------------------------------------------------------------- the waitress
  const trayMesh = thing(new THREE.LatheGeometry([[0, 0], [0.165, 0], [0.18, 0.018], [0.175, 0.018], [0.162, 0.004], [0, 0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 48), mat(0x6a4c34, 0.40, 0.05, { side: THREE.DoubleSide })), rag = thing(new THREE.BoxGeometry(0.17, 0.012, 0.13, 6, 1, 6), mat(0xb9b2a2, 0.95), 2.4, -2.1);
  trayMesh.name = 'waitress-tray'; rag.name = 'waitress-rag'; // film.ts knows things by name
  const served = waitress(ctx, shared, ines, trayMesh, [pints.take(0.95), pints.take(0.05)], rag, [{ who: rolf, glass: rolfPint, rest: () => rolfRest, busy: () => rolf.actor.absent || drinks.rolf.u >= 0 || !rolf.free }, { who: paula, glass: paulaPint, rest: spot(1.27, -3.00), busy: () => paula.actor.absent || drinks.paula.u >= 0 || !paula.free }], attend, { head: () => dog.bones['head']!.getWorldPosition(new THREE.Vector3()), at: DOG, petted(on) { if (stealTick) return; wag.v = on ? 0.9 : 0.2; fond = on; } }); let fond = false;

  // ================================================================ the jokes
  const watchAll = (at: () => THREE.Vector3, who: Person[], sec: number, late = 0.25) => who.forEach((p, i) => after(late + i * 0.17, () => attend(p, at(), sec)));
  const later: { at: number; fn: () => void }[] = []; const after = (sec: number, fn: () => void) => { later.push({ at: now + sec, fn }); };
  const act = (me: Person, dur: number, f: (u: number, t: number) => [ActorPose, Face?]) => me.perform(dur, (u, t) => { const [pose, face] = f(u, t); return { ...(me.seat ?? me.place), pose, ...(face ? { face } : {}) }; });
  /** Runs `begin` when it starts; everything after that happens in the people's own acts. */
  const scene = (g: Omit<Gag, 'play' | 'reset'> & { begin(): number; tick?(t: number): void; end?(): void }): Gag => {
    let on = false, base = g.duration; const { begin, tick, end, ...rest } = g;
    const gag: Gag = { ...rest, play(t) { if (!on) { on = true; gag.duration = begin() || base; } tick?.(t); }, reset() { on = false; end?.(); } }; return gag;
  };

  // ---- the driest man in town and the loudest laugh
  const slap: Gag = scene({
    id: 'table-slap', duration: 10.5, side: -1, cues: ['miss', 'twenty'], uses: ['rolf', 'paula'], ready: () => !served.near && rolf.free && paula.free && drinks.rolf.u < 0 && drinks.paula.u < 0,
    begin() {
      rolf.look(null); paula.look(null); rolfPint.level = Math.max(rolfPint.level, 0.6); const hits = [3.7, 4.6, 5.5], edge = 6.02, t0 = now, start = rolfRest.clone(), normal = Drink.prototype.place, dR = drinks.rolf, dP = drinks.paula;
      const hop = (s: number) => (s > 0 && s < 0.2 ? ballistic(s, 0.98) : 0), hopped = (u: number) => hits.reduce((a, h) => a + lin((u - h) / 0.2), 0);
      dR.place = () => { const u = now - t0, n = hopped(u), jump = Math.max(0, ...hits.map((h) => hop(u - h))); if (u > 6.35) { inHand(rolf.actor, 'R', rolfPint, 0.075, 0.6 * during(u, 8.0, 9.2, 0.4)); return; } const x = start.x - 0.052 * n, over = Math.max(0, u - edge); rolfPint.position.set(x - 0.10 * over, H(TOP) + jump - 4.9 * over * over, start.z + 0.035 * n + 0.05 * over); rolfPint.rotation.set(0.35 * over, 0, 0.5 * over + (u > 5.7 && u < edge ? 0.10 * Math.sin((u - 5.7) * 14) : 0)); };
      dP.place = () => { normal.call(dP); const u = now - t0; paulaPint.position.y += Math.max(0, ...hits.map((h) => hop(u - h - 0.02))) * 0.7; };
      act(rolf, 10.4, (u, t) => { const b = sitting(rolf, t, { lean: 0.02, bend: 0.10 }, [TOP, 0.25]), hy = b.hips![1], one = during(u, 0.4, 2.0, 0.4), get = track(u, [[5.75, 0], [6.18, 1, easeOut], [6.5, 1], [7.5, 0.0]]), have = ease((u - 5.75) / 0.4) * (1 - ease((u - 9.6) / 0.7)), up = during(u, 7.0, 9.8, 0.8); let p: ActorPose = { ...b, look: [track(u, [[0, 0.6], [2.2, 0.6], [2.8, 0.15], [6.4, 0.15], [7.4, 0.1]]), 0.05, 0] }; p = blend(p, { ...p, leftHand: [0.16, hy + 0.34, 0.34], leftPoint: [0, 1, 0.2], leftPalm: [-0.3, 0, 1], leftGrip: 0.55 }, one);
        const low: V3 = [-0.30, 0.52, 0.33], mid: V3 = [-0.17, hy + 0.32, 0.33], sipAt: V3 = [-0.055, hy + 0.55, 0.26]; return [blend(p, { ...p, rightHand: mixV(mixV(mid, low, get), sipAt, up), rightPoint: [0.25, 0.1, 1], rightPalm: [1, 0, 0.1], rightGrip: 0.55, rightElbow: [-0.8, -0.8, 0] }, have), { oh: 0.3 * one * Math.abs(Math.sin(u * 9)), smile: 0.35 * ease((u - 8.6) / 1) }]; });
      act(paula, 10.4, (u, t) => { const b = sitting(paula, t, {}, [TOP, 0.25]), hy = b.hips![1], build = ease((u - 2.6) / 0.9), l = build * (1 - ease((u - 7.4) / 2.6)); let p: ActorPose = { ...b, look: [-0.62, 0.02, 0] }; p = laughing(p, t, 19, 1.15 * l); const arm = during(u, 3.0, 6.0, 0.35), up = hits.reduce((a, h) => Math.max(a, during(u, h - 0.62, h + 0.02, 0.28)), 0), down = hits.reduce((a, h) => Math.max(a, 1 - Math.min(1, Math.abs(u - h) / 0.1)), 0); p = blend(p, { ...p, leftHand: [0.17, mix(TOP + 0.06, hy + 0.42, up * (1 - down)), 0.40], leftPoint: [-0.25, 0.25 * up, 1], leftPalm: [0, -1, 0], leftGrip: 0.05, leftElbow: [0.8, -0.6, 0] }, arm); const wipe = during(u, 7.6, 9.6, 0.4); return [blend(p, { ...p, rightHand: [-0.05, hy + 0.60, 0.17], rightPoint: [0.6, 0.7, -0.2], rightPalm: [0, 0, -1], rightGrip: 0.4, rightElbow: [-0.8, -0.8, 0.2] }, wipe), { laugh: l, smile: 0.8 * ease((u - 2.4) / 0.5) }]; });
      for (const h of hits) after(h, () => bus.emit('noise', { x: T2.x, y: H(TOP), z: T2.z, loud: 0.45 })); after(4.2, () => attend(rolf, head(paula), 2.4)); return 10.5;
    },
    end() { drinks.rolf.place = Drink.prototype.place.bind(drinks.rolf); drinks.paula.place = Drink.prototype.place.bind(drinks.paula); },
  });

  // ---- to us: both glasses up, they meet over the plate, and both drink
  const MEET = new THREE.Vector3(1.075, H(TOP + 0.17), -2.94);
  const toast: Gag = scene({
    id: 'toast', duration: 8, side: -1, cues: ['twenty', 'win'], uses: ['rolf', 'paula'], ready: () => !served.near && rolf.free && paula.free && rolfPint.on && paulaPint.on && drinks.rolf.u < 0 && drinks.paula.u < 0 && Math.min(rolfPint.level, paulaPint.level) > 0.3,
    begin() {
      const t0 = now, dR = drinks.rolf, dP = drinks.paula, normal = Drink.prototype.place, up: Record<string, number> = {}; rolfPint.level = Math.max(rolfPint.level, 0.35);
      for (const [d, side, s] of [[dR, 'R', -1], [dP, 'L', 1]] as const) d.place = () => { const u = now - t0; if (u < 0.75 || u > 6.9) { normal.call(d); return; } inHand(d.me.actor, side, d.glass, 0.075, 0.8 * during(u, 3.9, 5.3, 0.4)); void s; };
      for (const [me, d, g, late] of [[rolf, dR, -1, 0], [paula, dP, 1, 0.12]] as const) act(me, 7.8, (u, t) => {
        const b = sitting(me, t, {}, [TOP, 0.25]), side = g < 0 ? 'right' : 'left', v = u - late, rest = me.own(...(d.rest().toArray() as V3)), hold: V3 = [rest[0] + g * 0.045, rest[1] + 0.07, rest[2] - 0.015], m = me.own(MEET.x - 0.0 - (g < 0 ? 0.05 : -0.05), MEET.y + 0.06, MEET.z), clink = m.map((x, i) => x + (i === 0 ? g * 0.045 : 0)) as V3, hy = b.hips![1], lips: V3 = [g * 0.055, hy + 0.515 * me.size, 0.17 + 0.45 * Math.sin(b.lean! + (b.bend! - 0.10) * 0.5)];
        const a = ease((v - 0.9) / 0.9), knock = 0.018 * Math.exp(-(((v - 2.0) / 0.07) ** 2)), c = ease((v - 2.9) / 0.8), back = ease((v - 5.7) / 0.9), h = mixV(mixV(mixV(hold, clink, a), lips, c), hold, back); h[1] += 0.10 * Math.sin(PI * Math.min(1, a)) * (1 - c); h[0] -= g * knock; const on = during(v, 0.1, 7.0, 0.6), other = g < 0 ? 1 : -1;
        up[me.actor.name] = a; const p: ActorPose = { ...b, lean: b.lean! + 0.10 * a * (1 - c), bend: b.bend! - 0.10 * during(v, 3.6, 5.4, 0.4), look: [mix(-other * 0 + (g < 0 ? 0.62 : -0.62), 0, c) , mix(0.0, -0.16, during(v, 3.9, 5.2, 0.4)), 0.06 * g] };
        const arm = g < 0 ? { rightHand: h, rightPoint: [0.35, 0.15 + 0.4 * c, 1] as V3, rightPalm: [1, 0, 0.12] as V3, rightGrip: 0.55, rightElbow: [-0.8, -0.8, 0] as V3 } : { leftHand: h, leftPoint: [-0.35, 0.15 + 0.4 * c, 1] as V3, leftPalm: [-1, 0, 0.12] as V3, leftGrip: 0.55, leftElbow: [0.8, -0.8, 0] as V3 }; void side;
        return [blend(b, { ...p, ...arm }, on), { smile: 0.7 * during(v, 0.3, 3.2, 0.4) + 0.5 * during(v, 5.6, 7.8, 0.4), ...(v > 1.2 && v < 2 ? { oh: 0.35 } : {}) }];
      });
      after(4.4, () => { rolfPint.level = Math.max(0.05, rolfPint.level - 0.18); paulaPint.level = Math.max(0.05, paulaPint.level - 0.18); }); after(2.0, () => bus.emit('noise', { x: MEET.x, y: MEET.y, z: MEET.z, loud: 0.3 })); return 8;
    },
    end() { drinks.rolf.place = Drink.prototype.place.bind(drinks.rolf); drinks.paula.place = Drink.prototype.place.bind(drinks.paula); },
  });

  // ---- who took the sausage
  let thefts = 0; const jaw = new THREE.Vector3();
  const thief: Gag = scene({
    id: 'sausage-thief', duration: 13, side: -1, cues: ['miss'], uses: ['rolf', 'paula', 'dog'], ready: () => !served.near && rolf.free && paula.free && drinks.rolf.u < 0 && drinks.paula.u < 0,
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
        if (!chain.on) { chain.on = true; chain.side = side; chain.n = [1, 4, 9, 17][Math.min(3, hauls)]!; hauls = (hauls + 1) % 5; stop = catWay.length * 0.60; if (side < 0) watchAll(() => cat.root.position.clone(), [rolf, paula], 7, 5.5); }
        const s = track(t, [[0, 0], [7.4, stop, (x) => x], [9.2, stop], [16, reach + 0.1, (x) => x]]), moving = t > 0.05 && (t < 7.4 || t > 9.2) ? Math.min(1, Math.abs(t - 8.3) * 2.5 - 1.6) : 0; posecat(s, lin(moving), t, 1.0 * during(t, 7.6, 9.0, 0.3)); if (side < 0) { dogLook.copy(cat.root.position); dogLook.y = H(0.25); }
      }, reset() { chain.on = false; nocat(); } };
  };

  // ---- the rare one: a goose comes in, considers the crokinole, and is not impressed
  type Goose = Awaited<ReturnType<typeof k.beast>>; let goose: Goose | null = null, fetching = false; const gooseShadow = k.shadow(), gooseWay = rail([[-2.6, 0.4], [-2.25, -0.9], [-1.65, -1.55], [-0.6, -1.62], [0.6, -1.86], [1.30, -1.84], [1.95, -1.45], [2.45, -0.7], [2.65, 0.5]]);
  const fetchGoose = () => { if (goose || fetching) return; fetching = true; k.beast('models/rooms/cottage/goose', ['footL', 'footR'], 1, -1.4, 1.2).then((g) => { goose = g; g.root.scale.setScalar(0.86); }, () => { fetching = false; }); };
  const gooseGag: Gag = { id: 'goose', duration: 27, side: -1, rare: true, uses: ['lane', 'goose'], ready: () => { fetchGoose(); return !!goose; },
    play(t) {
      if (!goose) return; const stop = gooseWay.length * 0.625, v = 0.40, a = stop / v, w = 9.0, s = track(t, [[0, 0], [a, stop, (x) => x], [a + w, stop], [27, gooseWay.length, (x) => x]]), moving = t < a || t > a + w ? 1 : 0, p = gooseWay.at(s), ph = s / 0.30, sw = Math.sin(ph * PI * 2) * moving, u = t - a, turn = during(u, 0.3, w - 0.4, 0.9) * -0.9, stare = during(u, 1.4, 4.8, 0.35), tilt = during(u, 2.6, 4.0, 0.2), us = during(u, 5.2, 8.0, 0.35);
      if (t < 0.1) watchAll(() => goose!.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), [rolf, paula], 1, 3);
      if (t > 3) for (const q of [rolf, paula]) if (q.free) attend(q, CP.copy(goose.root.position).add(new THREE.Vector3(0, 0.6, 0)), 1); dogLook.copy(goose.root.position); dogLook.y = H(0.6);
      const hx = -0.35 * us + 0.5 * stare * 0; goose.pose({ root: [0, 0.10 * sw, 0.09 * sw], neck1: [0.10 * Math.sin(ph * PI * 4) * moving + 0.35 * stare, hx * 0.5, 0], neck2: [0.2 * stare, hx, 0], neck3: [-0.15 * stare, hx, 0], neck4: [-0.25 * stare, hx * 0.5, 0], head: [-0.15 * stare, 0.15 * Math.sin(t * 0.9) * (1 - moving), 0.55 * tilt], tail1: [0, 0.5 * Math.sin(t * 22) * during(u, 8.0, 8.8, 0.1), 0], legL: [0.45 * sw, 0, 0], legR: [-0.45 * sw, 0, 0], footL: [-0.45 * sw + 0.3 * Math.max(0, Math.cos(ph * PI * 2)) * moving, 0, 0], footR: [0.45 * sw + 0.3 * Math.max(0, -Math.cos(ph * PI * 2)) * moving, 0, 0] });
      goose.root.visible = true; goose.place(p.x, H(0), p.z, p.yaw + turn); goose.relight(p.x, p.z); gooseShadow(p.x, p.z, 0.42, 0.62, p.yaw + turn);
    },
    reset() { if (goose) goose.root.visible = false; gooseShadow(0, 0, 0, 0); for (const p of [rolf, paula]) if (p.free) p.react('miss', 0.3 + p.rnd()); } };

  // ================================================================ every frame
  const everybody = [rolf, paula, ines], shadows = everybody.map(() => k.shadow()), dogShadow = k.shadow();
  offs.push(bus.on('cue', ({ kind }: { kind: Cue }) => { for (const p of everybody) { if (!p.free || p.rnd() < 0.25) continue; attend(p, BOARD, 3.2); p.react(kind, 0.2 + 0.7 * p.rnd()); } dogLook.copy(BOARD); }));
  offs.push(bus.on('noise', (e) => { if (e.loud < 0.6) return; const at = new THREE.Vector3(e.x, e.y, e.z); for (const p of everybody) if (p.free) attend(p, at, 2 + p.rnd() * 2); dogLook.copy(at); }));
  let nextLook = 6, nextDog = 3, begun = false; plateFull = true; nocat();
  const update = (dt: number, t: number, calm: boolean) => {
    now = t; quiet += ((calm ? 1 : 0) - quiet) * (1 - Math.exp(-dt * 1.5));
    if (!begun) { begun = true; for (const p of everybody) p.actor.root.visible = true; ines.place = { x: -2.45, z: 0.12, yaw: PI }; dog.root.visible = true; for (const [p, s] of [[rolf, ROLF], [paula, PAULA]] as const) { p.seat = s; p.place = s; } nextLook = t + 6; nextDog = t + 3; }
    for (let i = later.length - 1; i >= 0; i--) if (later[i]!.at <= t) later.splice(i, 1)[0]!.fn();
    for (const [p, until] of gaze) if (t > until) { p.look(null); gaze.delete(p); }
    if (t > nextLook) { nextLook = t + 4 + 7 * rolf.rnd(); const who = everybody[Math.floor(rolf.rnd() * 2)]!; if (who.free) attend(who, BOARD, 1.6 + 2 * rolf.rnd()); }
    if (fond) { dogLook.copy(head(ines)); dogUp += (0.35 - dogUp) * (1 - Math.exp(-dt * 2)); nextDog = t + 1; } else if (!stealTick && dogUp > 0) dogUp = Math.max(0, dogUp - dt * 0.6);
    if (t > nextDog && !stealTick && !chain.on && !fond) { nextDog = t + 2 + 5 * paula.rnd(); const r = paula.rnd(); dogLook.copy(r < 0.35 ? PLATE : r < 0.5 ? head(rolf) : r < 0.65 ? head(paula) : r < 0.85 ? BOARD : new THREE.Vector3(-2, H(0.6), -1.5)); wag.v = r < 0.35 ? 0.35 : 0.08 + 0.2 * paula.rnd(); }
    rolf.feels({ laugh: 0.4 * funny(t), ...mouth(t, 17, ease(-turnOf(t) * 3 + 0.5) * 0.8) }); paula.feels({ laugh: 0.9 * funny(t), ...mouth(t, 19, ease(turnOf(t) * 3 + 0.5)) });
    const d = drinks; d.rolf.update(dt, rolf.free && rolfPint.on); d.paula.update(dt, paula.free && paulaPint.on);
    everybody.forEach((p, i) => { p.update(dt, t); const r = p.actor.root.position; p.actor.root.visible = Math.abs(r.x) < 2.3 || Math.abs(r.z) > 0.5; // beside the players nobody sees them
      shadows[i]!(r.x, r.z, p.actor.absent ? 0 : p.seat ? 0.7 : 0.62, p.seat ? 0.8 : 0.5, p.actor.root.rotation.y, 0.008 + i * 0.0006); });
    if (stealTick) stealTick(); else if (plateFull && !rolf.actor.absent) link(0, PLATE, 0.7); else link(0, null);
    posedog(dt, t); dogShadow(DOG.x, DOG.z - 0.03, 0.55, 0.62, DOG.yaw + dogTurn, 0.007);
    d.rolf.place(); d.paula.place(); served.place(t);
    pints.flush();
    k.relight(t);
  };
  let cost = 0, frames = 0; const timed = (dt: number, t: number, calm: boolean) => { const a = performance.now(); update(dt, t, calm); cost += performance.now() - a; frames++; };
  Object.assign(globalThis, import.meta.env.DEV ? { floor: { everybody, jokes: { toast }, get cost() { return cost / frames; }, set hauls(n: number) { hauls = n; } } } : {});
  return { gags: [slap, toast, thief, heist(-1), heist(1), gooseGag], update: import.meta.env.DEV ? timed : update, dispose() { for (const f of offs) f(); root.traverse((o) => { (o as THREE.SkinnedMesh).skeleton?.dispose(); }); k.spots.dispose(); pints.dispose(); sausages.dispose(); } };
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
