/** A soft light on the discs that are being counted: a warm sheen on the face, a fine bright edge, a little glow on the wood round it. */
import * as THREE from 'three';
import { DISC } from './core.ts';

const SIZE = DISC.r * 3.4;
interface Lamp { disc: THREE.Object3D; face: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; a: number; to: number }

export class Lights {
  readonly root = new THREE.Group(); private all: Lamp[] = []; private geo = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2);
  /** gain: shared with the guides, keeps the light the same strength whatever the room's exposure. */
  constructor(private gain: { value: number }) {}
  private lamp() {
    // Laid over what is there and not added to it, so a pale disc is still a pale disc and a black one shows it too.
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, gain: this.gain },
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float a,gain; void main(){ float r=${DISC.r.toFixed(5)}, d=length(p), e=d-r, edge=smoothstep(.0021,.0006,abs(e+.0002)), sheen=(1.-smoothstep(r-.001,r,d))*.3, halo=step(0.,e)*exp(-e/.0036)*.5*(1.-smoothstep(r*1.5,r*1.7,d)), al=max(edge*.95,max(sheen,halo));
        gl_FragColor=vec4(mix(vec3(1.,.62,.22),vec3(1.5,1.12,.6),edge)*gain,al*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const o = new THREE.Mesh(this.geo, m); o.renderOrder = 5; o.frustumCulled = false; this.root.add(o); return o;
  }
  /** Exactly these, and no others. */
  set(discs: readonly THREE.Object3D[]) {
    for (const l of this.all) l.to = discs.includes(l.disc) ? 1 : 0;
    for (const d of discs) if (!this.all.some((l) => l.disc === d)) this.all.push({ disc: d, face: this.lamp(), a: 0, to: 1 });
  }
  get lit() { return this.all.filter((l) => l.to).map((l) => l.disc); }
  update(dt: number, still = false) {
    if (!this.all.length) return;
    this.all = this.all.filter((l) => {
      l.a = still ? l.to : l.a + Math.sign(l.to - l.a) * Math.min(Math.abs(l.to - l.a), dt / (l.to ? 0.12 : 0.3)); if (l.a <= 0 && !l.to) { l.face.removeFromParent(); l.face.material.dispose(); return false; }
      const p = l.disc.position; l.face.position.set(p.x, p.y + DISC.h / 2 + 0.0005, p.z); l.face.material.uniforms.a!.value = l.a; return true; // the last twenty may still be on its way to the tray
    });
  }
  dispose() { for (const l of this.all) l.face.material.dispose(); this.all = []; this.geo.dispose(); }
}
