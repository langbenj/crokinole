/** Everything drawn on the board to help the player: the glowing arc for placing, and one line for aiming. */
import * as THREE from 'three';
import { BOARD, DISC, QUADRANT_HALF, clampPlace, placePosition, type Disc, type Seat } from './core.ts';
import { shotDir } from './aim.ts';

const WARM = new THREE.Color(1.0, 0.72, 0.36);
const Y = 0.0007;

/** The line starts at the disc and never goes past the inner ring: it says which way, not what will happen. */
const LINE = { from: DISC.r * 1.12, width: 0.0135, least: DISC.r * 2.5 };
/** The first circle inside the shooting line. The line is a hint for the direction, not a path to follow. */
const SHORT = BOARD.line10R;
export function lineLength(p: { x: number; z: number }, d: { x: number; z: number }): number {
  const b = p.x * d.x + p.z * d.z, h = b * b - (p.x * p.x + p.z * p.z - SHORT ** 2); // where it meets the ring, or where it passes nearest to it
  return h >= 0 && b < 0 ? -b - Math.sqrt(h) : Math.max(LINE.least, -b);
}

export class Guides {
  root = new THREE.Group();
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pointer: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The same pointer where the player's hand is in front of it, fainter, so it is never lost. */
  private through: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Shared by the shaders: keeps the light the same strength whatever the room's exposure. */
  gain = { value: 1 };
  private arcTo = 0; private ptrTo = 0; private t = 0;

  constructor() {
    const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true, uniforms,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; varying vec3 vP; ${frag}`,
    });
    const R = BOARD.outerLineR, half = QUADRANT_HALF;
    // Seat-0 frame: ring segment centred on +z.
    const ring = new THREE.RingGeometry(R - 0.024, R + 0.0245, 96, 1, Math.PI * 1.5 - half, half * 2); flat(ring);
    this.arc = new THREE.Mesh(ring, mat(`
      uniform float a,t,place,hot,gain; uniform vec3 col; uniform vec2 blocks[12]; uniform int n;
      void main(){ float r=length(vP.xz), th=atan(vP.x,vP.z);
        float d=abs(r-${R.toFixed(5)});
        float line=smoothstep(.0021,.0009,d), glow=exp(-d*d/(2.*.0062*.0062));
        float ends=smoothstep(${half.toFixed(5)},${(half - 0.05).toFixed(5)},abs(th));
        float free=1.; for(int i=0;i<12;i++){ if(i>=n) break; free*=smoothstep(blocks[i].y-.012,blocks[i].y+.012,abs(th-blocks[i].x)); }
        float near=exp(-pow((th-place)/.2,2.));
        float on=ends*mix(.1,1.,free)*(.92+.08*sin(t*2.2));
        // A lit line with a dark bed under it, so it reads on pale maple and on black neon alike.
        float bed=exp(-d*d/(2.*.0085*.0085))*(.42+.2*near), k=max(line, glow*(.62+.3*near+.08*hot));
        vec3 c=mix(vec3(.95,.2,.015),vec3(1.5,.47,.05),line)*gain;
        float al=max(k,bed); gl_FragColor=vec4(mix(vec3(.05,.02,.0),c,k/max(al,1e-4)),al*on*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 }, t: { value: 0 }, place: { value: 0 }, hot: { value: 0 }, gain: this.gain, col: { value: WARM }, n: { value: 0 }, blocks: { value: Array.from({ length: 12 }, () => new THREE.Vector2(9, 0)) } }));
    const quad = flat(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)); // runs toward -z
    this.pointer = new THREE.Mesh(quad, mat(`
      uniform float a,p,gain; uniform vec3 col;
      void main(){ float x=abs(vUv.x-.5)*2.; float aa=fwidth(x)*1.2+.01, body=smoothstep(.42+aa,.42-aa,x), bed=smoothstep(1.,.42,x)*.85;
        float fill=smoothstep(.004,-.004,vUv.y-p)*step(.001,p);
        vec3 c=mix(vec3(.95,.84,.62),vec3(.98,.50,.08),fill)*gain;
        gl_FragColor=vec4(mix(vec3(.04,.02,.01),c,body),max(body*.96,bed)*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 }, p: { value: 0 }, gain: this.gain, col: { value: WARM } }));
    const behind = this.pointer.material.clone(); behind.uniforms = { ...this.pointer.material.uniforms, a: { value: 0 } }; behind.depthFunc = THREE.GreaterDepth; behind.polygonOffset = false;
    this.through = new THREE.Mesh(quad, behind); this.pointer.add(this.through); this.through.renderOrder = 20; this.through.frustumCulled = false;
    for (const [m, o] of [[this.arc, 3], [this.pointer, 5]] as const) { m.position.y = Y; m.renderOrder = o; m.frustumCulled = false; m.visible = false; this.root.add(m); }
  }

  setSeat(seat: Seat) { this.arc.rotation.y = seat === 0 ? 0 : Math.PI; }

  /** Angles of the line that a resting disc blocks, so the player can see where the disc will hop. */
  setBlocks(board: Disc[], seat: Seat) {
    const u = this.arc.material.uniforms, s = seat === 0 ? 1 : -1; let n = 0;
    for (const d of board) {
      const r = Math.hypot(d.x, d.z), R = BOARD.outerLineR; const c = (r * r + R * R - 4 * DISC.r * DISC.r) / (2 * r * R);
      if (r < R - 2 * DISC.r || c >= 1 || n >= 12) continue;
      (u.blocks!.value as THREE.Vector2[])[n++]!.set(Math.atan2(d.x * s, d.z * s), Math.acos(c));
    }
    u.n!.value = n;
  }

  show(arc: boolean, pointer: boolean, hot = false) { this.arcTo = arc ? 1 : 0; this.ptrTo = pointer ? 1 : 0; this.arc.material.uniforms.hot!.value = hot ? 1 : 0; }

  aim(seat: Seat, place: number, aim: number, power: number | null) {
    const p = placePosition(seat, place), d = shotDir(seat, place, aim); this.arc.material.uniforms.place!.value = clampPlace(place);
    this.pointer.position.set(p.x + d.x * LINE.from, Y, p.z + d.z * LINE.from); this.pointer.rotation.y = Math.atan2(-d.x, -d.z); this.pointer.scale.set(LINE.width, 1, Math.max(0.01, lineLength(p, d) - LINE.from));
    this.pointer.material.uniforms.p!.value = power ?? 0;
  }

  update(dt: number) {
    this.t += dt;
    const ease = (m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, to: number, w: number) => { const u = m.material.uniforms.a!; u.value += (to - u.value) * (1 - Math.exp(-dt * w)); if (Math.abs(to - u.value) < 0.004) u.value = to; m.visible = u.value > 0; };
    this.arc.material.uniforms.t!.value = this.t;
    ease(this.arc, this.arcTo, 10); ease(this.pointer, this.ptrTo, 22); this.through.material.uniforms.a!.value = this.pointer.material.uniforms.a!.value * 0.5;
  }
  dispose() { for (const m of [this.arc, this.pointer, this.through]) { m.geometry.dispose(); m.material.dispose(); } }
}
