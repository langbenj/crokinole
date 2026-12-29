/** Two people at another table really play: discs that slide, knock, drop in the middle and are swept up at the end. Ambient, not part of any joke. */
import * as THREE from 'three';
import { FLOOR, TABLE_TOP, type Kit } from './kit.ts';
import { seeded } from './life.ts';

const R = 0.016, SURF = 0.331, PEG = 0.1016;
interface Disc { x: number; z: number; vx: number; vz: number; side: 0 | 1; state: 'off' | 'on' | 'ditch' | 'in'; t: number }
export interface TableState { /** Whose shot it is, 0 = at -x, 1 = at +x. */ turn: 0 | 1; /** 0 looking .. 1 fingers behind the disc. */ aim: number; /** Seconds since the last flick. */ since: number; /** Where the disc to be shot lies. */ at: THREE.Vector3; /** What everybody watches. */ eye: THREE.Vector3; /** The last shot dropped in the middle, this many seconds ago. */ twenty: number }

export class SideTable {
  readonly discs: Disc[]; readonly s: TableState; private readonly rnd; private wait = 2; private aimFor = 2; private shot: Disc | null = null; private launch = 0; private sweeping = 0; private left = [12, 12];
  constructor(readonly x: number, readonly z: number, seed: number, private readonly n = 14) { this.rnd = seeded(seed); this.discs = Array.from({ length: n }, () => ({ x: 0, z: 0, vx: 0, vz: 0, side: 0 as const, state: 'off' as const, t: 0 })); this.s = { turn: 0, aim: 0, since: 9, at: new THREE.Vector3(x, 0, z), eye: new THREE.Vector3(x, FLOOR + 0.8, z), twenty: 99 }; for (let i = 0; i < 7; i++) this.warm(); }
  private warm(): void { this.next(); this.aimFor = 0; for (let i = 0; i < 90; i++) this.update(0.05, false); }
  private next(): void {
    let d = this.discs.find((q) => q.state === 'off'); if (!d) { d = this.discs.filter((q) => q.state !== 'on').sort((a, b) => a.t - b.t)[0] ?? this.discs[0]!; }
    const s = this.s, g = s.turn ? 1 : -1; for (let i = 0; i < 14; i++) { this.launch = (this.rnd() - 0.5) * 0.95; const lx = g * 0.305 * Math.cos(this.launch), lz = 0.305 * Math.sin(this.launch); if (!this.discs.some((q) => q !== d && q.state === 'on' && Math.hypot(q.x - lx, q.z - lz) < 0.034)) break; } Object.assign(d, { x: g * 0.305 * Math.cos(this.launch), z: 0.305 * Math.sin(this.launch), vx: 0, vz: 0, side: s.turn, state: 'on', t: 0 }); this.shot = d; s.aim = 0; this.aimFor = 1.8 + this.rnd() * 3.2; s.at.set(this.x + d.x, 0, this.z + d.z);
  }
  update(dt: number, calm: boolean): void {
    const s = this.s; s.since += dt; s.twenty += dt; for (const d of this.discs) d.t += dt; this.wait -= dt;
    if (this.sweeping > 0) { this.sweeping -= dt; if (this.sweeping < 1.2) for (const d of this.discs) d.state = 'off'; if (this.sweeping <= 0) { this.left = [12, 12]; this.wait = 1; } return; }
    if (this.shot) { this.aimFor -= dt * (calm ? 0.6 : 1); s.aim = Math.min(1, s.aim + dt * 1.4); s.eye.set(this.x + this.shot.x, FLOOR + 0.8, this.z + this.shot.z);
      if (this.aimFor <= 0) { const foe = this.discs.filter((q) => q.state === 'on' && q !== this.shot && q.side !== s.turn), t = foe.length && this.rnd() < 0.8 ? foe[Math.floor(this.rnd() * foe.length)]! : { x: 0, z: 0 }, dx = t.x - this.shot.x, dz = t.z - this.shot.z, a = Math.atan2(dz, dx) + (this.rnd() - 0.5) * 0.09, v = Math.sqrt(2 * 0.95 * (Math.hypot(dx, dz) + (foe.length ? 0.10 + 0.25 * this.rnd() : 0.004 + 0.03 * (this.rnd() - 0.4)))); this.shot.vx = Math.cos(a) * v; this.shot.vz = Math.sin(a) * v; this.shot = null; s.since = 0; this.left[s.turn]!--; this.wait = 2.6 + this.rnd() * 1.6; } }
    this.slide(dt); const m = this.discs.find((q) => Math.hypot(q.vx, q.vz) > 0.03); if (m) s.eye.set(this.x + m.x, FLOOR + 0.8, this.z + m.z);
    if (!this.shot && this.wait <= 0) { if (this.left[0]! <= 0 && this.left[1]! <= 0) this.sweeping = 3; else { s.turn = (1 - s.turn) as 0 | 1; this.next(); } }
  }
  private slide(dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let k = 0; k < n; k++) {
      for (const d of this.discs) { if (d.state !== 'on') continue; const v = Math.hypot(d.vx, d.vz); if (v < 1e-4) continue; const w = Math.max(0, v - 0.95 * h) / v; d.vx *= w; d.vz *= w; d.x += d.vx * h; d.z += d.vz * h; const r = Math.hypot(d.x, d.z);
        if (r > SURF) { d.state = 'ditch'; d.x *= 0.349 / r; d.z *= 0.349 / r; d.vx = d.vz = 0; } else if (r < 0.011 && v < 0.75) { d.state = 'in'; d.x = d.z = d.vx = d.vz = 0; d.t = 0; this.s.twenty = 0; }
        for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4, px = PEG * Math.sin(a), pz = PEG * Math.cos(a), dx = d.x - px, dz = d.z - pz, l = Math.hypot(dx, dz); if (l < R + 0.005 && l > 0) { const nx = dx / l, nz = dz / l, q = d.vx * nx + d.vz * nz; d.x = px + nx * (R + 0.005); d.z = pz + nz * (R + 0.005); if (q < 0) { d.vx -= 1.7 * q * nx; d.vz -= 1.7 * q * nz; } } } }
      for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) { const a = this.discs[i]!, b = this.discs[j]!; if (a.state !== 'on' || b.state !== 'on') continue; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l >= 2 * R || l === 0) continue; const nx = dx / l, nz = dz / l, o = (2 * R - l) / 2, q = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; if (q > 0) { const p = 0.92 * q; a.vx -= p * nx; a.vz -= p * nz; b.vx += p * nx; b.vz += p * nz; } }
    }
    for (const d of this.discs) if (d.state === 'in' && d.t > 1.6) d.state = 'off';
  }
}
/** All the discs of all the side tables in one draw call. */
export class SideDiscs {
  readonly mesh: THREE.InstancedMesh; private readonly m = new THREE.Matrix4(); private readonly c = new THREE.Color();
  constructor(kit: Kit, private readonly tables: SideTable[]) { const n = tables.reduce((a, t) => a + t.discs.length, 0); this.mesh = new THREE.InstancedMesh(kit.keep(new THREE.CylinderGeometry(R, R, 0.010, 16)), kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.4 })), n); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) this.mesh.setColorAt(i, this.c.set(0xffffff)); }
  flush(): void { let i = 0; for (const t of this.tables) for (const d of t.discs) { const y = FLOOR + 0.742 + (d.state === 'ditch' ? 0.039 : d.state === 'in' ? 0.051 : 0.057); if (d.state === 'off') this.m.makeScale(0, 0, 0); else this.m.makeTranslation(t.x + d.x, y, t.z + d.z); this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i++, d.side ? this.c.setRGB(0.05, 0.045, 0.04) : this.c.setRGB(0.75, 0.55, 0.32)); } this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}

/** Takes the pieces that lie wholly inside `inside` out of baked scenery (or copies them), light and all. Pivot = their new origin. */
export function lift(kit: Kit, scene: THREE.Object3D, inside: (p: THREE.Vector3) => boolean, pivot: THREE.Vector3, take = true): THREE.Group {
  const out = new THREE.Group(), p = new THREE.Vector3();
  scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry.index) return; const g = m.geometry, ix = g.index!, pos = g.getAttribute('position'), yes = new Uint8Array(pos.count); m.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i++) yes[i] = inside(p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)) ? 1 : 0;
    const keep: number[] = [], got: number[] = []; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); (yes[a] && yes[b] && yes[c] ? got : keep).push(a, b, c); } if (!got.length) return;
    const cut = kit.keep(new THREE.BufferGeometry()); for (const [n, a] of Object.entries(g.attributes)) cut.setAttribute(n, a); cut.setIndex(got); if (take) g.setIndex(keep);
    const d = new THREE.Mesh(cut, m.material); d.applyMatrix4(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(m.matrixWorld)); d.castShadow = false; d.receiveShadow = m.receiveShadow; d.renderOrder = m.renderOrder; d.frustumCulled = false; out.add(d);
  });
  return out;
}

/** The players' drinks stood at each one's left hand, where the sign with the score is now (game/tabletop.ts): they go to the right hand. x: from where to where, by its size. */
export function otherHand(kit: Kit, scene: THREE.Object3D, x: [number, number]): THREE.Group {
  const out = new THREE.Group(), by = x[0] + x[1]; for (const s of [-1, 1]) { const g = lift(kit, scene, (p) => p.x * s > x[0] && p.x * s < x[1] && -p.z * s > 0.33 && -p.z * s < 0.5 && p.y > TABLE_TOP - 0.001 && p.y < 0.3, new THREE.Vector3()); g.position.x = -s * by; out.add(g); }
  out.traverse((o) => { o.castShadow = o instanceof THREE.Mesh; }); return out;
}
