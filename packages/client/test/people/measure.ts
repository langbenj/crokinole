/** Measures the opponent's hands on the skin that is drawn, not on the bones. All lengths in metres, angles in degrees. */
import * as THREE from 'three';
import type { Opponent } from '../../src/people/opponent.ts';
import { solidAt } from '../../src/people/motion.ts';

const v = () => new THREE.Vector3(), DEG = 180 / Math.PI, S = ['r', 'l'] as const, D = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const, F4 = D.slice(1);
type Side = (typeof S)[number];
class Skin {
  readonly n: number; readonly pos: Float32Array; readonly nor: Float32Array; readonly bind: Float32Array; private bn: Float32Array; private sk: Uint16Array; private w: Float32Array; private m = new THREE.Matrix4(); private bones: Float32Array;
  constructor(readonly mesh: THREE.SkinnedMesh, readonly root: THREE.Object3D) {
    const g = mesh.geometry, P = g.attributes.position!, N = g.attributes.normal!, J = g.attributes.skinIndex!, W = g.attributes.skinWeight!, n = this.n = P.count;
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.bind = new Float32Array(n * 3); this.bn = new Float32Array(n * 3); this.sk = new Uint16Array(n * 4); this.w = new Float32Array(n * 4); this.bones = new Float32Array(mesh.skeleton.bones.length * 12); const a = v();
    const nm = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix);
    for (let i = 0; i < n; i++) {
      a.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).toArray(this.bind, i * 3); a.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(this.bn, i * 3);
      let s = 0; for (let k = 0; k < 4; k++) { this.sk[i * 4 + k] = J.getComponent(i, k); s += this.w[i * 4 + k] = W.getComponent(i, k); } for (let k = 0; k < 4; k++) this.w[i * 4 + k]! /= s || 1;
    }
  }
  weight(i: number, f: (bone: string) => boolean): number { let s = 0; for (let k = 0; k < 4; k++) if (this.w[i * 4 + k]! > 0 && f(this.mesh.skeleton.bones[this.sk[i * 4 + k]!]!.name)) s += this.w[i * 4 + k]!; return s; }
  /** Into the space of `root`. The bones' world matrices must be fresh. */
  update(): void {
    const { bones, boneInverses } = this.mesh.skeleton, inv = this.root.matrixWorld.clone().invert(), B = this.bones;
    bones.forEach((b, i) => { const e = this.m.multiplyMatrices(inv, b.matrixWorld).multiply(boneInverses[i]!).elements; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) B[i * 12 + r * 4 + c] = e[c * 4 + r]!; });
    const M = new Float32Array(12), { pos, nor, bind, bn, sk, w } = this;
    for (let i = 0; i < this.n; i++) {
      M.fill(0); for (let k = 0; k < 4; k++) { const wt = w[i * 4 + k]!; if (wt > 0) { const o = sk[i * 4 + k]! * 12; for (let j = 0; j < 12; j++) M[j]! += B[o + j]! * wt; } }
      const x = bind[i * 3]!, y = bind[i * 3 + 1]!, z = bind[i * 3 + 2]!, a = bn[i * 3]!, b = bn[i * 3 + 1]!, c = bn[i * 3 + 2]!; let l = 0;
      for (let r = 0; r < 3; r++) { pos[i * 3 + r] = M[r * 4]! * x + M[r * 4 + 1]! * y + M[r * 4 + 2]! * z + M[r * 4 + 3]!; const q = nor[i * 3 + r] = M[r * 4]! * a + M[r * 4 + 1]! * b + M[r * 4 + 2]! * c; l += q * q; }
      l = 1 / Math.sqrt(l || 1); nor[i * 3]! *= l; nor[i * 3 + 1]! *= l; nor[i * 3 + 2]! *= l;
    }
  }
}
/** How deep a point lies under a cloud of surface points, judged by the nearest of them (0 when outside or nothing is near). */
class Grid {
  private cells = new Map<number, number[]>(); constructor(private s: Skin, private c = 0.014) {}
  private key(x: number, y: number, z: number) { return (Math.floor(x / this.c) + 200) * 1e6 + (Math.floor(y / this.c) + 200) * 1e3 + Math.floor(z / this.c) + 200; }
  fill(ids: Int32Array): void { this.cells.clear(); const p = this.s.pos; for (const i of ids) { const k = this.key(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!), a = this.cells.get(k); if (a) a.push(i); else this.cells.set(k, [i]); } }
  /** Distance to the nearest surface point, up to one cell. */
  near(x: number, y: number, z: number): number { const p = this.s.pos; let bd = this.c ** 2; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = this.cells.get(this.key(x + i * this.c, y + j * this.c, z + k * this.c)); if (a) for (const q of a) bd = Math.min(bd, (p[q * 3]! - x) ** 2 + (p[q * 3 + 1]! - y) ** 2 + (p[q * 3 + 2]! - z) ** 2); } return Math.sqrt(bd); }
  depth(x: number, y: number, z: number, skip?: (i: number) => boolean): number {
    const p = this.s.pos, n = this.s.nor; let bd = 1e9, b = -1;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = this.cells.get(this.key(x + i * this.c, y + j * this.c, z + k * this.c)); if (a) for (const q of a) { const d = (p[q * 3]! - x) ** 2 + (p[q * 3 + 1]! - y) ** 2 + (p[q * 3 + 2]! - z) ** 2; if (d < bd && !skip?.(q)) { bd = d; b = q; } } }
    return b < 0 ? 0 : Math.max(0, (p[b * 3]! - x) * n[b * 3]! + (p[b * 3 + 1]! - y) * n[b * 3 + 1]! + (p[b * 3 + 2]! - z) * n[b * 3 + 2]!);
  }
}
/** Middle and spread of a set of skin points: the product of the two largest spreads stands for the cross-section. */
function girth(p: Float32Array, ids: number[], axis: THREE.Vector3): number {
  let cx = 0, cy = 0, cz = 0; for (const i of ids) { cx += p[i * 3]!; cy += p[i * 3 + 1]!; cz += p[i * 3 + 2]!; } cx /= ids.length; cy /= ids.length; cz /= ids.length;
  const e1 = v().set(Math.abs(axis.x) < 0.8 ? 1 : 0, Math.abs(axis.x) < 0.8 ? 0 : 1, 0).cross(axis).normalize(), e2 = v().crossVectors(axis, e1); let a = 0, b = 0, c = 0;
  for (const i of ids) { const x = p[i * 3]! - cx, y = p[i * 3 + 1]! - cy, z = p[i * 3 + 2]! - cz, u = x * e1.x + y * e1.y + z * e1.z, w = x * e2.x + y * e2.y + z * e2.z; a += u * u; b += w * w; c += u * w; }
  return Math.sqrt(Math.max(0, a * b - c * c)) / ids.length;
}

export interface Reading { [k: string]: number }
/** Largest value allowed for every reading; readings are written so that bigger is worse. */
export const LIMITS: Reading = {
  table: 0.003, disc: 0.003, torso: 0.006, otherHand: 0.004, selfHand: 0.005, float: 0.006,
  mcpFlex: 92, mcpExt: 22, pipFlex: 112, pipExt: 2, dipFlex: 80, dipExt: 6, abduct: 24, fingerSide: 8, thumbBend: 82, thumbBack: 16, wristFlex: 72, wristExt: 62, wristRadial: 24, wristUlnar: 36, pronation: 92, supination: 80,
  thin_wrist: 0.25, thin_forearm: 0.25, thin_knuckle: 0.25, fat_wrist: 0.25, fat_forearm: 0.25, stretch: 0.6,
  tipSpeed: 2.6, tipJerk: 0.022, turnSpeed: 900,
};
export class Audit {
  private hands: Skin; private cloth: Skin; readonly ids: Record<Side, Int32Array>; private bare: Record<Side, Int32Array>; private digit: Int8Array; private far: Uint8Array; private torsoIds: Int32Array;
  private gH: Record<Side, Grid>; private gT: Grid; private gS: Record<Side, Grid>; private rings: { side: Side; kind: 'wrist' | 'forearm' | 'knuckle'; name: string; ids: number[]; a: string; b: string; g0: number }[] = [];
  private edges: Uint32Array; private el: Float32Array; private last = new Map<string, THREE.Vector3>(); private lastV = new Map<string, THREE.Vector3>(); private lastQ = new Map<string, THREE.Quaternion>();
  /** where the worst of each reading was, for tracking causes down */
  readonly at: Record<string, string> = {};
  constructor(private man: Opponent) {
    const find = (n: string) => { let r: THREE.SkinnedMesh | null = null; man.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && (m.material as THREE.Material).name === n) r = m; }); if (!r) throw new Error(`no ${n}`); return r as THREE.SkinnedMesh; };
    man.root.updateWorldMatrix(true, true); const H = this.hands = new Skin(find('hands'), man.root), C = this.cloth = new Skin(find('cloth'), man.root);
    // bind pose in root space: the model is turned half round under the root
    const digitOf = (i: number) => { let b = -1, bw = 0.35; D.forEach((d, k) => { const w = H.weight(i, (n) => n.startsWith(d)); if (w > bw) { bw = w; b = k; } }); return b; };
    this.digit = new Int8Array(H.n); for (let i = 0; i < H.n; i++) this.digit[i] = digitOf(i); this.far = new Uint8Array(H.n); for (let i = 0; i < H.n; i++) this.far[i] = H.weight(i, (n) => /_0[23]_/.test(n)) > 0.7 ? 1 : 0;
    const side = (s: Side) => Int32Array.from([...Array(H.n).keys()].filter((i) => H.weight(i, (n) => n.endsWith(`_${s}`)) > 0.5)); this.ids = { r: side('r'), l: side('l') };
    this.gH = { r: new Grid(H), l: new Grid(H) }; this.gS = { r: new Grid(H), l: new Grid(H) }; this.gT = new Grid(C, 0.02);
    this.torsoIds = Int32Array.from([...Array(C.n).keys()].filter((i) => C.weight(i, (n) => /spine|pelvis|neck|clav/.test(n)) > 0.85));
    const jb = (n: string, s: Side) => { const b = H.mesh.skeleton.bones.findIndex((x) => x.name === n + (n.includes('_t') || /hand|lowerarm|upperarm/.test(n) ? '' : '') + `_${s}`); const m = H.mesh.skeleton.boneInverses[b]!.clone().invert(); return v().setFromMatrixPosition(m); };
    this.bare = { r: new Int32Array(), l: new Int32Array() };
    for (const s of S) {
      const E = jb('lowerarm', s), W = jb('hand', s), ax = v().subVectors(W, E), L = ax.length(); ax.normalize(); const p = v();
      const along = (i: number, o: THREE.Vector3, d: THREE.Vector3) => p.fromArray(H.bind, i * 3).sub(o).dot(d);
      this.bare[s] = this.ids[s].filter((i) => this.digit[i]! >= 0 || along(i, E, ax) > L * 0.42);
      for (const [k, t] of [['forearm', 0.5], ['forearm', 0.65], ['forearm', 0.8], ['wrist', 0.93], ['wrist', 1.0], ['wrist', 1.06]] as const) { const ids = [...this.ids[s]].filter((i) => this.digit[i]! < 0 && Math.abs(along(i, E, ax) - t * L) < 0.007); if (ids.length > 8) this.rings.push({ side: s, kind: k, name: `${s} ${k} ${t}`, ids, a: 'lowerarm', b: 'hand', g0: girth(H.bind, ids, ax) }); }
      D.forEach((d, k) => { for (const j of k ? [2, 3] : [2, 3]) { const o = jb(`${d}_0${j}`, s), e = jb(`${d}_0${j + 1}`, s).sub(jb(`${d}_0${j - 1}`, s)).normalize(); const ids = [...this.ids[s]].filter((i) => this.digit[i] === k && Math.abs(along(i, o, e)) < 0.004); if (ids.length > 6) this.rings.push({ side: s, kind: 'knuckle', name: `${s} ${d}${j}`, ids, a: `${d}${j - 1}`, b: `${d}${j + 1}`, g0: girth(H.bind, ids, e) }); } });
    }
    const ix = H.mesh.geometry.index!, keep = new Set<number>(); for (const s of S) for (const i of this.bare[s]) keep.add(i); const es = new Map<number, [number, number]>();
    for (let t = 0; t < ix.count; t += 3) for (let k = 0; k < 3; k++) { const a = ix.getX(t + k), b = ix.getX(t + ((k + 1) % 3)); if (keep.has(a) && keep.has(b)) es.set(Math.min(a, b) * 65536 + Math.max(a, b), [a, b]); }
    const flat: number[] = [], len: number[] = []; for (const [a, b] of es.values()) { const l = Math.hypot(H.bind[a * 3]! - H.bind[b * 3]!, H.bind[a * 3 + 1]! - H.bind[b * 3 + 1]!, H.bind[a * 3 + 2]! - H.bind[b * 3 + 2]!); const own = (i: number) => H.weight(i, (n) => /_01_/.test(n) || n.startsWith('hand')); if (l > 0.0025 && !(this.digit[a] !== this.digit[b] || (own(a) > 0.3 && own(a) < 0.97) || (own(b) > 0.3 && own(b) < 0.97))) { flat.push(a, b); len.push(l); } } this.edges = Uint32Array.from(flat); this.el = Float32Array.from(len);
  }
  forget(): void { this.last.clear(); this.lastV.clear(); this.lastQ.clear(); }
  /** Joint angles of one hand from the posed bones. */
  angles(s: Side): Record<string, number> {
    const { rig, arms } = this.man, arm = arms[s], at = (n: string) => rig.at(`${n}_${s}`).clone(), hq = rig.delta(`hand_${s}`), f = arm.fwd.clone().applyQuaternion(hq), b = arm.back.clone().applyQuaternion(hq), r = arm.radial.clone().applyQuaternion(hq), o: Record<string, number> = {};
    const E = at('lowerarm'), W = at('hand'), U = at('upperarm'), l = v().subVectors(W, E).normalize(), u = v().subVectors(E, U).normalize();
    // wrist, measured in the hand's own axes
    o.wristFlex = Math.atan2(l.dot(b), l.dot(f)) * DEG; o.wristUlnar = Math.asin(Math.min(1, Math.max(-1, l.dot(r)))) * DEG;
    // forearm turn: 0 with the thumb up at a bent elbow, + palm down. Judged against the elbow's hinge, thumb side as the marker
    const h = v().crossVectors(u, l).normalize(), up = v().crossVectors(l, h).normalize(), rp = r.clone().addScaledVector(l, -r.dot(l)).normalize(); if (up.dot(u) > 0) up.negate();
    o.pronation = Math.atan2(rp.dot(h) * (s === 'r' ? -1 : 1), rp.dot(up)) * DEG;
    o.elbow = Math.acos(Math.min(1, u.dot(l))) * DEG;
    for (const d of F4) {
      const p = [1, 2, 3].map((i) => at(`${d}${i}`)), tip = rig.has(`${d}4_${s}`) ? rig.at(`${d}4_${s}`).clone() : null, a = [v().subVectors(p[1]!, p[0]!), v().subVectors(p[2]!, p[1]!)]; if (tip) a.push(v().subVectors(tip, p[2]!)); a.forEach((x) => x.normalize());
      const dn = -a[0]!.dot(b); o[`${d}Mcp`] = Math.atan2(dn, a[0]!.dot(f)) * DEG; o[`${d}Abd`] = Math.asin(Math.min(1, Math.max(-1, a[0]!.dot(r)))) * DEG;
      const hx = v().crossVectors(b, a[0]!).normalize(); // flexion axis of this finger; turning about it opens the finger
      for (let i = 1; i < a.length; i++) { const n = v().crossVectors(hx, a[i - 1]!).normalize(); o[`${d}${i === 1 ? 'Pip' : 'Dip'}`] = Math.atan2(a[i]!.dot(n), a[i]!.dot(a[i - 1]!)) * DEG; o[`${d}Side${i}`] = Math.asin(Math.min(1, Math.abs(a[i]!.dot(hx)))) * DEG; }
    }
    const t = [1, 2, 3, 4].map((i) => at(`thumb${i}`)), a = [0, 1, 2].map((i) => v().subVectors(t[i + 1]!, t[i]!).normalize()); // bend toward the palm side is +
    const inn = v().copy(f).multiplyScalar(0.3).addScaledVector(r, -1).addScaledVector(b, -0.6);
    for (let i = 1; i < 3; i++) o[`thumbBend${i}`] = Math.acos(Math.min(1, a[i]!.dot(a[i - 1]!))) * DEG * (v().subVectors(a[i]!, a[i - 1]!).dot(inn) >= -0.02 ? 1 : -1);
    return o;
  }
  /** Speeds and pops. Call it on every step of the clock. */
  motion(dt: number, flicking = false, o: Reading = {}): Reading {
    const { man } = this, worst = (k: string, x: number, where: string) => { if (!(x <= (o[k] ?? 0))) { o[k] = x; this.at[k] = where; } };
    for (const s of S) {
      for (const d of D) {
        const k = `${d}${s}`, tip = man.rig.at(`${d}4_${s}`).clone(), was = this.last.get(k); this.last.set(k, tip);
        if (was) { const vel = v().subVectors(tip, was).divideScalar(dt), lv = this.lastV.get(k); this.lastV.set(k, vel); if (!flicking) { worst('tipSpeed', vel.length(), `${s} ${d}`); if (lv) worst('tipJerk', vel.distanceTo(lv) * dt, `${s} ${d}`); } }
      }
      for (const b of ['hand', 'lowerarm', 'upperarm']) { const k = `${b}_${s}`, q = man.rig.delta(k).clone(), was = this.lastQ.get(k); this.lastQ.set(k, q); if (was && !flicking) worst('turnSpeed', (q.angleTo(was) * DEG) / dt, k); }
    }
    return o;
  }
  /** One frame. `resting` names the hands that ought to be lying on something. */
  read(disc: THREE.Vector3 | null, resting: Side[] = []): Reading {
    const { man, hands: H } = this, o: Reading = {}, worst = (k: string, x: number, where: string) => { if (!(x <= (o[k] ?? 0))) { o[k] = x; this.at[k] = where; } };
    man.root.updateWorldMatrix(true, true); H.update(); this.cloth.update(); const p = H.pos;
    this.gT.fill(this.torsoIds); for (const s of S) this.gH[s].fill(this.ids[s]);
    for (const s of S) {
      const o2 = s === 'r' ? 'l' : 'r'; let low = 1; const name = (i: number) => `${s} ${this.digit[i]! >= 0 ? D[this.digit[i]!] : 'palm/arm'} ${[0, 1, 2].map((k) => p[i * 3 + k]!.toFixed(3))}`;
      for (const i of this.bare[s]) {
        const x = p[i * 3]!, y = p[i * 3 + 1]!, z = p[i * 3 + 2]!, sd = solidAt(x, z, 0.001);
        if (y < sd && sd - y < 0.2) worst('table', sd - y, name(i)); if (sd > -1) low = Math.min(low, y - sd);
        const q = this.gT.depth(x, y, z); if (q > 0) worst('torso', q, name(i));
        const w = this.gH[o2].depth(x, y, z); if (w > 0) { worst('otherHand', w, name(i)); } if (w > 0) low = 0; else if (resting.includes(s) && low > 0.004) low = Math.min(low, Math.max(0, this.gH[o2].near(x, y, z) - 0.003)); // points of a coarse mesh are never quite opposite each other
        if (disc) { const dx = Math.hypot(x - disc.x, z - disc.z); if (dx < 0.016 && y < 0.01 && y > -0.002) worst('disc', Math.min(0.016 - dx, 0.01 - y), name(i)); }
        if (this.far[i]) { const g = this.digit[i]!, e = this.gH[s].depth(x, y, z, (j) => this.digit[j] === g || !this.far[j]); if (e > 0 && e < 0.02) worst('selfHand', e, name(i)); }
      }
      if (resting.includes(s)) worst('float', low, s);
      const a = this.angles(s), flex = (k: string, x: number, w: string) => worst(k, x, `${s} ${w}`);
      flex('wristFlex', a.wristFlex!, 'wrist'); flex('wristExt', -a.wristFlex!, 'wrist'); flex('wristUlnar', a.wristUlnar!, 'wrist'); flex('wristRadial', -a.wristUlnar!, 'wrist');
      if (a.elbow! > 12) { flex('pronation', a.pronation!, 'forearm'); flex('supination', -a.pronation!, 'forearm'); }
      for (const d of F4) { flex('mcpFlex', a[`${d}Mcp`]!, d); flex('mcpExt', -a[`${d}Mcp`]!, d); flex('pipFlex', a[`${d}Pip`]!, d); flex('pipExt', -a[`${d}Pip`]!, d); flex('dipFlex', a[`${d}Dip`] ?? 0, d); flex('dipExt', -(a[`${d}Dip`] ?? 0), d); flex('abduct', Math.abs(a[`${d}Abd`]!), d); flex('fingerSide', Math.max(a[`${d}Side1`]!, a[`${d}Side2`] ?? 0), d); }
      for (const i of [1, 2]) { flex('thumbBend', a[`thumbBend${i}`]!, `${i}`); flex('thumbBack', -a[`thumbBend${i}`]!, `${i}`); }
    }
    const ja = v();
    for (const r of this.rings) { ja.copy(man.rig.at(`${r.b}_${r.side}`)).sub(man.rig.at(`${r.a}_${r.side}`)).normalize(); if (r.kind === 'wrist') ja.add(man.arms[r.side].fwd.clone().applyQuaternion(man.rig.delta(`hand_${r.side}`))).normalize(); const g = girth(p, r.ids, ja) / r.g0; worst(`thin_${r.kind}`, 1 - g, r.name); if (r.kind !== 'knuckle') worst(`fat_${r.kind}`, g - 1, r.name); }
    const { edges: e, el } = this, st: [number, number][] = []; for (let i = 0; i < el.length; i++) { const a = e[i * 2]! * 3, b = e[i * 2 + 1]! * 3, l = Math.hypot(p[a]! - p[b]!, p[a + 1]! - p[b + 1]!, p[a + 2]! - p[b + 2]!) / el[i]! - 1; if (l > 0.3) st.push([l, e[i * 2]!]); } st.sort((x, y) => y[0] - x[0]); if (st[4]) { const i = st[4][1], w = [0, 1, 2, 3].map((k) => `${H.mesh.skeleton.bones[H.mesh.geometry.attributes.skinIndex!.getComponent(i, k)]!.name}:${H.mesh.geometry.attributes.skinWeight!.getComponent(i, k).toFixed(2)}`); worst('stretch', st[4][0], `${i} ${w.join(' ')} rest ${[0, 1, 2].map((k) => H.bind[i * 3 + k]!.toFixed(3))} n ${st.length}`); }
    return o;
  }
}
