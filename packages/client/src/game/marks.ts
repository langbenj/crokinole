/** A soft warm ring round each disc that a ruling takes off the board. It stays until the disc is lifted. */
import * as THREE from 'three';
import { DISC } from './core.ts';

const SIZE = DISC.r * 4.4, R = DISC.r * 1.36;
interface Mark { disc: THREE.Object3D; ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; a: number; to: number }

export class Marks {
  readonly root = new THREE.Group(); private all: Mark[] = []; private geo = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2);
  /** gain: shared with the guides, keeps the light the same strength whatever the room's exposure. */
  constructor(private gain: { value: number }) {}

  private ring() {
    // A lit line on a dark bed, like the guides, so it reads on pale maple and on black neon alike.
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { a: { value: 0 }, gain: this.gain },
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float a,gain; void main(){ float d=abs(length(p)-${R.toFixed(5)}), line=smoothstep(.0019,.0007,d), glow=exp(-d*d/(2.*.0036*.0036)), bed=exp(-d*d/(2.*.0052*.0052))*.5, k=max(line,glow*.5), al=max(k,bed);
        gl_FragColor=vec4(mix(vec3(.05,.02,.0),mix(vec3(.95,.3,.04),vec3(1.4,.72,.2),line)*gain,k/max(al,1e-4)),al*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const o = new THREE.Mesh(this.geo, m); o.renderOrder = 4; o.frustumCulled = false; return o;
  }
  on(disc: THREE.Object3D) { const ring = this.ring(); ring.position.set(disc.position.x, 0.0008, disc.position.z); this.root.add(ring); this.all.push({ disc, ring, a: 0, to: 1 }); }
  off(disc: THREE.Object3D) { for (const m of this.all) if (m.disc === disc) m.to = 0; }
  /** How many are still marked. */
  get count() { return this.all.filter((m) => m.to).length; }
  update(dt: number, still = false) {
    if (!this.all.length) return;
    this.all = this.all.filter((m) => { m.a = still ? m.to : m.a + Math.sign(m.to - m.a) * Math.min(Math.abs(m.to - m.a), dt / 0.22); m.ring.material.uniforms.a!.value = m.a * m.a * (3 - 2 * m.a); if (m.a > 0 || m.to) return true; m.ring.removeFromParent(); m.ring.material.dispose(); return false; });
  }
  dispose() { for (const m of this.all) m.ring.material.dispose(); this.all = []; this.geo.dispose(); }
}
