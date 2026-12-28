/** Everything drawn on the board to help the player: the glowing arc, the short pointer, the optional path line. */
import * as THREE from 'three';
import { BOARD, DISC, QUADRANT_HALF, clampPlace, firstContact, placePosition, type Disc, type Seat } from './core.ts';
import { shotDir } from './aim.ts';

const WARM = new THREE.Color(1.0, 0.72, 0.36);
const Y = 0.0007;

/** About two discs long, tapering to nothing. It says "this way", never "it will end here". */
const POINTER = { from: DISC.r * 1.25, len: DISC.r * 4, width: DISC.r * 0.85 };

export class Guides {
  root = new THREE.Group();
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pointer: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The same pointer where the player's hand is in front of it, fainter, so it is never lost. */
  private through: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The rim of the disc where the hand covers it. */
  private rim: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private path: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Shared by the shaders: keeps the light the same strength whatever the room's exposure. */
  gain = { value: 1 };
  private arcTo = 0; private ptrTo = 0; private pathOn = false; private t = 0;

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
      void main(){ float x=abs(vUv.x-.5)*2., y=vUv.y;
        float head=.60, w = y<head ? .2 : (1.-(y-head)/(1.-head))*.74;
        float aa=fwidth(x)*1.2+.01, body=smoothstep(w+aa,w-aa,x);
        float fade=smoothstep(0.,.22,y);
        float shade=smoothstep(w+aa+.26,w,x)*fade*.85;
        vec3 c=mix(vec3(1.35,.42,.045),vec3(1.1,.09,.01),p)*gain;
        gl_FragColor=vec4(mix(vec3(.04,.02,.01),c,body),max(body*fade*.96,shade)*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 }, p: { value: 0 }, gain: this.gain, col: { value: WARM } }));
    const behind = this.pointer.material.clone(); behind.uniforms = { ...this.pointer.material.uniforms, a: { value: 0 } }; behind.depthFunc = THREE.GreaterDepth; behind.polygonOffset = false;
    this.through = new THREE.Mesh(quad, behind); this.pointer.add(this.through); this.through.renderOrder = 20; this.through.frustumCulled = false;
    this.path = new THREE.Mesh(quad.clone(), mat(`
      uniform float a,len; 
      void main(){ float x=abs(vUv.x-.5)*2.; float dash=smoothstep(.42,.5,abs(fract(vUv.y*len/.014)-.5)*2.);
        gl_FragColor=vec4(1.,.9,.72,smoothstep(1.,.3,x)*(1.-dash)*.55*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 }, len: { value: 0.3 } }));
    this.ghost = new THREE.Mesh(flat(new THREE.PlaneGeometry(DISC.r * 2.4, DISC.r * 2.4)), mat(`
      uniform float a; void main(){ float r=length(vUv-.5)*2.4; float d=abs(r-.97); gl_FragColor=vec4(1.,.9,.72,smoothstep(.08,.03,d)*.6*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 } }));
    const over = mat(`uniform float a,gain; void main(){ float r=length(vP.xz)/${DISC.r.toFixed(5)}; float d=abs(r-.95); gl_FragColor=vec4(vec3(1.35,.62,.2)*gain,smoothstep(.09,.03,d)*.6*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { a: { value: 0 }, gain: this.gain }); over.depthFunc = THREE.GreaterDepth; over.polygonOffset = false;
    this.rim = new THREE.Mesh(flat(new THREE.CircleGeometry(DISC.r, 40)), over); this.rim.renderOrder = 21; this.rim.frustumCulled = false; this.rim.visible = false; this.root.add(this.rim);
    for (const [m, o] of [[this.arc, 3], [this.path, 4], [this.ghost, 4], [this.pointer, 5]] as const) { m.position.y = Y; m.renderOrder = o; m.frustumCulled = false; m.visible = false; this.root.add(m); }
    this.pointer.scale.set(POINTER.width, 1, POINTER.len);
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

  aim(board: Disc[], seat: Seat, place: number, aim: number, power: number | null, pathLine: boolean) {
    const p = placePosition(seat, place), d = shotDir(seat, place, aim), yaw = Math.atan2(-d.x, -d.z);
    this.arc.material.uniforms.place!.value = clampPlace(place);
    this.pointer.position.set(p.x + d.x * POINTER.from, Y, p.z + d.z * POINTER.from); this.pointer.rotation.y = yaw;
    this.pointer.material.uniforms.p!.value = power ?? 0; this.rim.position.set(p.x, DISC.h + 0.0006, p.z);
    this.pathOn = pathLine;
    if (pathLine) {
      const c = firstContact(board, seat, place, aim), len = Math.hypot(c.x - p.x, c.z - p.z), from = POINTER.from + POINTER.len;
      const L = Math.max(0.0001, len - from - DISC.r);
      this.path.position.set(p.x + d.x * from, Y, p.z + d.z * from); this.path.rotation.y = yaw; this.path.scale.set(0.0022, 1, L); this.path.material.uniforms.len!.value = L;
      this.ghost.position.set(c.x, Y, c.z); this.ghost.userData.on = c.kind !== 'none';
    }
  }

  update(dt: number) {
    this.t += dt;
    const ease = (m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, to: number, w: number) => { const u = m.material.uniforms.a!; u.value += (to - u.value) * (1 - Math.exp(-dt * w)); if (Math.abs(to - u.value) < 0.004) u.value = to; m.visible = u.value > 0; };
    this.arc.material.uniforms.t!.value = this.t;
    ease(this.arc, this.arcTo, 10); ease(this.pointer, this.ptrTo, 22); this.through.material.uniforms.a!.value = this.pointer.material.uniforms.a!.value * 0.5; this.rim.material.uniforms.a!.value = this.pointer.material.uniforms.a!.value; this.rim.visible = this.pointer.visible;
    const p = this.pathOn ? this.ptrTo : 0; ease(this.path, p, 22); ease(this.ghost, p && this.ghost.userData.on ? 1 : 0, 22);
  }
  dispose() { for (const m of [this.arc, this.pointer, this.through, this.rim, this.path, this.ghost]) { m.geometry.dispose(); m.material.dispose(); } }
}
