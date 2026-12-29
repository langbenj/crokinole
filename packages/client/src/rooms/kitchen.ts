/**
 * Grandma's kitchen, morning sun. Scenery: tools/blender/rooms-a/kitchenscene.py, projected.
 * -z half: sunny windows, cat with a mug, toaster. +z half: grandma with the pie, fridge, stove.
 */
import { fresh } from '../files.ts';
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { FLOOR, type AmbientCube } from './kit.ts';
import { ballistic, easeIn, easeOut, smooth, track, type Gag } from './gags.ts';
import { blend, loadActor, type ActorPose } from './people.ts';
import { Busy } from './gags.ts';
import { cook } from './kitchen.cook.ts';
import { catLife } from './kitchen.cat.ts';
import { garden, type Garden } from './kitchen.garden.ts';
import { dance, stove } from './kitchen.far.ts';

const DIR = 'models/rooms/kitchen';
const H = (h: number) => FLOOR + h;
const TOP = H(0.915);

/** Sun through a window: glazing bars, curtain edges and leaves, softened. Used as the lamp's slide. */
function sunSlide(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d1814'; g.fillRect(0, 0, 256, 256);
  g.filter = 'blur(5px)';
  g.fillStyle = '#fff'; g.fillRect(26, 20, 204, 216);
  g.fillStyle = '#2b241d'; g.fillRect(122, 0, 11, 256); g.fillRect(0, 122, 256, 12);
  g.filter = 'blur(7px)';
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(60,48,30,${0.18 + r() * 0.35})`; g.beginPath(); g.ellipse(r() * 256, r() * 110, 6 + r() * 16, 4 + r() * 9, r() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A thin wisp over the pie: one small upright card that always faces the chair. */
function steam(kit: RoomCtx['kit'], t: { value: number }): THREE.Mesh {
  const m = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.2, 0.34)), kit.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t },
    vertexShader: 'varying vec2 u;\nvoid main(){ u = uv; vec4 w = modelMatrix * vec4(0., 0., 0., 1.); vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - w.xyz)); gl_Position = projectionMatrix * viewMatrix * vec4(w.xyz + side * position.x + vec3(0., position.y, 0.), 1.); }',
    fragmentShader: `varying vec2 u; uniform float t;
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1., 0.), vec2(12.99, 78.23)), dot(i + vec2(0., 1.), vec2(12.99, 78.23)), dot(i + 1., vec2(12.99, 78.23)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main(){ float y = u.y, x = (u.x - .5) * 2. + (n(vec2(y * 2.2 - t * .22, t * .07)) - .5) * 1.1 * y; float w = .22 + .42 * y;
  float a = exp(-x * x / (w * w)) * (.35 + .9 * n(vec2(x * 2.6, y * 3.4 - t * .42)) * n(vec2(x * 5. + 9., y * 5. - t * .6))) * smoothstep(0., .1, y) * smoothstep(1., .35, y) * smoothstep(1., .7, abs(u.x - .5) * 2.);
  gl_FragColor = vec4(vec3(.95, .93, .88), a * .34);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }))) as THREE.Mesh; m.name = 'pie-steam'; m.position.set(-0.71, TOP + 0.21, -2.58); m.renderOrder = 3; return m;
}

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx, low = kit.high ? '' : '-low', air = { value: 0 }, box = (l: number, r: number) => new THREE.Vector4(l / 1500, 130 / 772, r / 1500, 335 / 772); // the four curtains in near-shell.webp
  const wisp = steam(kit, air); root.add(wisp);
  const cubes = (await (await fetch(fresh(`${import.meta.env.BASE_URL}${DIR}/probes.json`))).json()) as Record<string, AmbientCube>;
  cubes['cat'] = cubes['cat']!.map((c) => c.map((v) => v * 1.7)) as AmbientCube; // measured light, lifted: he stands against a bright window
  const prop = async (n: string, cube?: string, spec = 1) => { const o = (await kit.glb(`${DIR}/${n}.glb`)).scene; if (cube) kit.ambient(o, cubes[cube]!, spec); return o; };
  const warm = (k: string, up: number) => cubes[k]!.map((c) => c.map((v) => v * up)) as AmbientCube;
  const [, environment, table, grandma, cat, mug, toastA, fork, plate, sheet] = await Promise.all([
    kit.projected(root, `${DIR}/room${low}.glb`, DIR, { air: { layer: 'near-shell', t: air, boxes: [box(420, 474), box(580, 637), box(912, 950), box(1044, 1083)] } }),
    kit.environment(`${DIR}/env.hdr`),
    kit.tableSet({ table: `${DIR}/table${low}.glb`, chair: `${DIR}/chair${low}.glb` }),
    loadActor(kit, 'grandma', undefined, 'kitchen'),
    prop(`cat${low}`, 'cat', 0.35), prop('mug', 'cat'), prop('toast', 'toast', 0.4), prop('fork', 'grandma'), prop('pie-plate', 'grandma'), prop('drawing', 'grandma', 0.3),
  ]);
  const granLight = kit.ambient(grandma.root, warm('grandma', 2.25), 0.5), lampGran = (up: number) => warm('grandma', up).forEach((v, i) => granLight[i]!.set(...v));
  const pipA = await loadActor(kit, 'pip', warm('toast', 1.7), 'kitchen'); root.add(pipA.root);
  const toastB = kit.copy(toastA);
  cat.traverse((o) => { o.frustumCulled = false; });
  root.add(table, grandma.root, cat, mug, toastA, toastB, fork, plate, sheet);

  // the sun: one shadow-casting spot standing in for it, 4.6 m up the beam
  const sun = kit.keyLight({ color: 0xffdcb4, candela: 235, position: [-1.58, 1.40, -4.06], target: [0, -0.05, 0], angle: 0.27, penumbra: 0.25, radius: 4, far: 7 });
  const lamp = sun.getObjectByName('key') as THREE.SpotLight;
  lamp.shadow.camera.near = 2.4; lamp.map = kit.keep(sunSlide());
  root.add(sun);

  // dust in the beam
  const N = kit.high ? 90 : 40, dustPos = new Float32Array(N * 3), seed = Array.from({ length: N }, (_, i) => { const f = (k: number) => { const v = Math.sin(i * 12.9898 * k + k * 78.233) * 43758.5453; return v - Math.floor(v); }; return [f(1), f(2), f(3), f(4)] as const; });
  const dustGeo = kit.keep(new THREE.BufferGeometry()); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, kit.keep(new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.0022, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })));
  dust.frustumCulled = false; root.add(dust);

  // ---------------------------------------------------------------- idle
  let now = 0;
  const br = (r: number, d = 0) => Math.sin((now + d) * Math.PI * 2 * r);
  const bone: Record<string, THREE.Object3D> = {}, home: Record<string, THREE.Vector3> = {};
  cat.traverse((o) => { if ((o as THREE.Bone).isBone) { bone[o.name] = o; home[o.name] = o.position.clone(); } });
  const YAW = 0.95, CAT = new THREE.Vector3(-1.52, TOP, -2.555), DIRX = Math.sin(YAW), DIRZ = Math.cos(YAW);
  cat.position.copy(CAT); cat.rotation.y = YAW;
  const set = (n: string, x: number, y = 0, z = 0) => bone[n]?.rotation.set(x, y, z);
  interface CatPose { headYaw: number; headPitch: number; tilt: number; paw: number; reach: number; crouch: number; tail: number; lean: number }
  const poseCat = (p: CatPose) => {
    const b = 0.012 * br(0.45);
    bone['hips']!.position.copy(home['hips']!).y -= p.crouch * 0.05;
    set('hips', p.crouch * 0.10 + p.lean * 0.10); set('spine', b + p.lean * 0.08); set('chest', -b + p.crouch * 0.12 + p.lean * 0.10, 0.10 * p.paw);
    set('neck', p.headPitch * 0.45, p.headYaw * 0.4); set('head', p.headPitch * 0.55, p.headYaw * 0.6, p.tilt);
    const lift = -(p.crouch * 0.32 + p.lean * 0.28);
    set('armL', lift * 0.6 + p.crouch * 0.5); set('foreL', -p.crouch * 0.75); set('pawL', p.crouch * 0.3);
    set('armR', lift - 0.50 * p.paw - 0.42 * p.reach, 0, 0.02); set('foreR', p.paw * (0.80 - 0.72 * p.reach)); set('pawR', p.paw * (0.45 - 0.35 * p.reach));
    set('thighL', -p.crouch * 0.5 - p.lean * 0.1); set('shinL', p.crouch * 0.8); set('thighR', -p.crouch * 0.5 - p.lean * 0.1); set('shinR', p.crouch * 0.8);
    ['tail1', 'tail2', 'tail3', 'tail4'].forEach((n, i) => set(n, 0.10 * Math.sin(now * 0.9 - i * 0.7), (0.16 + 0.25 * p.tail) * Math.sin(now * (1.1 + 2 * p.tail) - i * 0.9)));
  };
  const idleCat = (): CatPose => ({ headYaw: 0.35 * smooth(Math.sin(now * 0.31) * 2) - 0.25 * smooth(Math.sin(now * 0.19 + 2) * 2), headPitch: 0.10 + 0.05 * br(0.05), tilt: 0, paw: 0, reach: 0, crouch: 0.04, tail: 0.2 * smooth(Math.sin(now * 0.4)), lean: 0 });
  const mixCat = (a: CatPose, b: CatPose, k: number): CatPose => Object.fromEntries(Object.entries(a).map(([n, v]) => [n, v + ((b as unknown as Record<string, number>)[n]! - v) * k])) as unknown as CatPose;

  const MUG = new THREE.Vector3(CAT.x + DIRX * 0.30 - 0.03, TOP, CAT.z + DIRZ * 0.30 + 0.02);
  const EDGE = -2.325; // front edge of the counter
  let mugBack = 0, toastBack = 0, sheetBack = 0;
  const restMug = () => { mug.visible = now >= mugBack; mug.position.copy(MUG); mug.rotation.set(0, -0.7, 0); };

  const SLOT = TOP + 0.195 - 0.056 + 0.026, TX = 0.98, TZ = -2.60, PLATE = new THREE.Vector3(1.27, TOP + 0.022, -2.52);
  const restToast = () => {
    if (now >= toastBack) { toastA.position.set(TX, SLOT, TZ + 0.035); toastA.rotation.set(0, 0, 0); } else { toastA.position.copy(PLATE); toastA.rotation.set(-Math.PI / 2, 0, 0.4); }
    toastB.position.set(TX, SLOT - 0.004, TZ - 0.035); toastB.rotation.set(0, 0, 0);
  };

  const farGrandma = () => { grandma.root.position.set(1.30, FLOOR, 2.02); grandma.root.rotation.y = -Math.PI / 2; };
  const gStand: ActorPose = { leftFoot: [0.10, 0, 0.02], rightFoot: [-0.10, 0, -0.03] };
  const idleGrandma = (): ActorPose => {
    const s = Math.sin(now * 0.55);
    return {
      ...gStand, hips: [0.018 * s, 0.80, 0], tip: 0.02 * s, sway: -0.03 * s, lean: 0.05, bend: 0.16 + 0.012 * br(0.22), look: [0.32 + 0.12 * Math.sin(now * 0.37), 0.30 + 0.05 * Math.sin(now * 0.6), 0.04 * s],
      rightHand: [-0.02, 0.985, 0.26], rightPoint: [0.8, 0, 0.6], rightPalm: [0, 1, 0], rightGrip: 0.35, rightElbow: [-0.8, -1, -0.3],
      leftHand: [0.20 + 0.012 * Math.sin(now * 2.1), 1.04 + 0.01 * Math.sin(now * 2.1), 0.30], leftPoint: [0.05, 0.15, 1], leftPalm: [-0.7, -0.6, 0], leftGrip: 0.75, leftElbow: [0.8, -1, -0.3],
    };
  };
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), qA = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  const [crumbs, filling] = (() => { const a: THREE.Object3D[] = []; fork.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && /crustbit|filling/.test((m.material as THREE.Material).name)) a.push(m); }); return [a[0], a[1]]; })();
  /** Fork in her left fist aimed along `dir`, plate flat on her right palm. */
  const dress = (dir: THREE.Vector3, bite: boolean) => {
    grandma.world('finger2-2_L', vA); grandma.world('finger1-2_L', vB); fork.position.copy(vA.lerp(vB, 0.5)); fork.quaternion.copy(qA.setFromUnitVectors(Z, dir.normalize()));
    if (crumbs) crumbs.visible = bite; if (filling) filling.visible = bite;
    grandma.world('finger3-1_R', vA); plate.position.set(vA.x, vA.y + 0.022, vA.z); plate.rotation.set(0, 0.6, 0);
  };
  const FORK_DOWN = () => new THREE.Vector3(-0.8, -0.35, 0.35);
  const restGrandma = () => { grandma.pose(idleGrandma()); dress(FORK_DOWN(), false); };
  const SHEET = new THREE.Vector3(2.24, H(1.46), 2.95 - 0.68 - 0.049);
  const restSheet = () => { sheet.visible = now >= sheetBack; sheet.position.copy(SHEET); sheet.rotation.set(0, Math.PI, 0.04); };
  let side: 1 | -1 = 1;
  const rest = () => { cat.position.copy(CAT); cat.rotation.set(0, YAW, 0); if (!puss.away()) poseCat(idleCat()); restMug(); restToast(); if (side < 0) restGrandma(); restSheet(); };

  // ---------------------------------------------------------------- the jokes
  /** Eye contact is maintained throughout. */
  const catMug: Gag = {
    id: 'cat-mug', duration: 12.5, side: -1, cues: ['miss', 'twenty'],
    play(t) {
      const stare = track(t, [[2.5, 0], [3.0, 1], [6.9, 1], [7.15, 0], [8.9, 0], [9.5, 1], [11.2, 1], [12, 0]]);
      const tap = (a: number) => track(t, [[a, 0], [a + 0.28, 1], [a + 0.55, 1], [a + 0.95, 0]]);
      const paw = Math.max(track(t, [[1.0, 0], [1.4, 1], [2.1, 1], [2.5, 0]]), track(t, [[3.6, 0], [4.0, 1], [4.75, 1], [5.1, 0]]), track(t, [[5.5, 0], [5.9, 1], [7.1, 1], [7.6, 0]]));
      const reach = Math.max(tap(1.4), tap(3.95), track(t, [[5.9, 0], [6.2, 0.55], [6.45, 0.55], [6.85, 1.1], [7.1, 0]]));
      const peer = track(t, [[7.1, 0], [7.7, 1], [8.9, 1], [9.5, 0]]);
      poseCat(mixCat(idleCat(), {
        headYaw: -0.50 * stare + 0.05 * (1 - stare) + 0.05 * peer, headPitch: 0.30 * (1 - stare) - 0.02 * stare + 0.45 * peer, tilt: track(t, [[9.8, 0], [10.3, -0.22], [11.2, -0.22], [11.9, 0]]),
        paw, reach, crouch: 0.12 + 0.3 * peer, tail: track(t, [[2.5, 0.1], [3.2, 0.8], [6.8, 1], [7.2, 0.1], [10, 0.4]]), lean: Math.max(reach * 0.5, peer),
      }, track(t, [[0, 0], [0.8, 1], [11.8, 1], [12.5, 0]])));
      // the mug: 3.5 cm, 4.5 cm, a wobble on the brink, then gravity
      const s = track(t, [[1.62, 0], [1.88, 0.035], [4.17, 0.035], [4.45, 0.082], [6.1, 0.082], [6.28, 0.100], [6.55, 0.100], [6.85, 0.135, easeIn]]);
      const brink = track(t, [[6.1, 0], [6.28, 1], [6.55, 1]]) * Math.sin(t * 22) * 0.05 * Math.exp(-(t - 6.28) * 2.5 * (t > 6.28 ? 1 : 0));
      const f = t - 6.72;
      if (f < 0) { mug.visible = true; mug.position.set(MUG.x + DIRX * s, TOP, MUG.z + DIRZ * s); mug.rotation.set(0.04 * paw * reach + brink, -0.7, 0); }
      else {
        const y = TOP + ballistic(f, 0), z = Math.max(MUG.z + DIRZ * 0.12, EDGE) + 0.02 + 0.30 * f;
        mug.visible = y > FLOOR + 0.05; mug.position.set(MUG.x + DIRX * 0.12 + 0.25 * f, y, z); mug.rotation.set(1.1 * smooth(f / 0.12) + 5 * f, -0.7, 0.8 * f);
      }
    },
    reset() { mugBack = Infinity; rest(); },
  };

  /** One slice leaves the building. The other cannot be bothered. */
  const toast: Gag = {
    id: 'toast', duration: 10, side: -1, cues: ['win', 'twenty'],
    play(t) {
      const shake = t < 1.5 ? 0.0016 * smooth(t / 1.3) * Math.sin(t * 90) : 0;
      const f = t - 1.5, back = 3.75, g = t - back;
      if (f < 0) { toastA.position.set(TX + shake, SLOT + Math.abs(shake) + 0.004 * smooth(t), TZ + 0.035); toastA.rotation.set(0, 0, 0); }
      else if (g < 0) { toastA.position.set(TX + 0.02 * f, SLOT + ballistic(f, 7.6), TZ + 0.035); toastA.rotation.set(f * 9, f * 1.5, 0); toastA.visible = toastA.position.y < H(2.5) && f < 0.8; }
      else {
        // comes down flat, bounces twice, settles a little crooked
        toastA.visible = true; const from = H(2.45), T = Math.sqrt((2 * (from - PLATE.y)) / 9.81);
        const bounce = (q: number, h: number, d: number) => (q > 0 && q < d ? 4 * h * (q / d) * (1 - q / d) : 0);
        const y = g < T ? from - 0.5 * 9.81 * g * g : PLATE.y + bounce(g - T, 0.055, 0.21) + bounce(g - T - 0.21, 0.014, 0.107);
        const k = smooth(g / (T + 0.3));
        toastA.position.set(PLATE.x + 0.03 * (1 - k), y, PLATE.z); toastA.rotation.set(-Math.PI / 2 + (g < T ? (T - g) * 7 : bounce(g - T, 0.35, 0.21)), 0, 0.4 * k);
      }
      const b = t - 6.4, c = t - 8.1;
      const hop = b > 0 && b < 0.18 ? ballistic(b, 0.88) : c > 0 && c < 0.12 ? ballistic(c, 0.6) : 0;
      toastB.position.set(TX + shake + (t > 5.7 && t < 6.4 ? 0.0012 * Math.sin(t * 80) : 0), SLOT - 0.004 + Math.max(0, hop), TZ - 0.035);
      toastB.rotation.set(0, 0, 0);
      poseCat(mixCat(idleCat(), { ...idleCat(), headYaw: 0.45, headPitch: track(t, [[1.5, 0.1], [1.75, -0.5, easeOut], [3.7, -0.5], [4.2, 0.12, easeOut], [6.2, 0.1]]), crouch: track(t, [[1.45, 0.05], [1.6, 0.6, easeOut], [2.4, 0.2]]), tail: 0.8 }, track(t, [[1.4, 0], [1.6, 1], [8.6, 1], [9.6, 0]])));
    },
    reset() { toastA.visible = true; toastBack = Infinity; rest(); },
  };

  /** Caught. */
  const pie: Gag = {
    id: 'grandma-pie', duration: 14, side: 1, cues: ['miss', 'win'],
    play(t) {
      const stuck = t > 6.95 && t < 9.3; // even her breathing stops
      const base = idleGrandma();
      const mouth: [number, number, number] = [0.075, 1.29, 0.25], dip: [number, number, number] = [0.40, 1.085, 0.30], mid: [number, number, number] = [0.17, 1.17, 0.30], up: [number, number, number] = [0.20, 1.04, 0.30];
      const path = (k: [number, [number, number, number]][]) => [0, 1, 2].map((i) => track(t, k.map(([a, p]) => [a, p[i]!]))) as [number, number, number];
      const hand = path([[1.6, up], [2.4, dip], [2.9, dip], [3.7, mouth], [4.05, mouth], [4.7, up], [5.0, up], [5.55, dip], [5.95, dip], [6.75, mid], [9.6, mid], [10.7, [0.24, 0.93, 0.02]], [12.6, [0.24, 0.93, 0.02]], [13.6, up]]);
      const jaw = track(t, [[3.4, 0], [3.75, 0.24], [4.02, 0.24], [4.12, 0.02], [6.55, 0], [6.8, 0.17], [9.3, 0.17], [9.6, 0]]) + (t > 4.3 && t < 6.4 ? 0.05 + 0.05 * Math.sin(t * 13) : 0);
      const seen = track(t, [[6.95, 0], [7.55, 1]]) * track(t, [[9.8, 1], [10.6, 0]]);
      const p: ActorPose = {
        ...base, leftHand: hand, leftGrip: 0.8, leftPalm: [-0.6, -0.4, -0.3], jaw,
        leftPoint: [track(t, [[2.0, 0.05], [2.4, 0.5], [2.9, 0.5], [3.6, -0.8]]), 0.1, track(t, [[2.0, 1], [2.9, 0.6], [3.6, 0.35]])],
        look: [
          track(t, [[0.2, 0.3], [0.7, -0.7], [1.0, -0.7], [1.5, 0.75], [2.4, 0.75], [3.4, 0], [4.2, 0], [5.0, 0.2], [5.4, 0.75], [6.0, 0.75], [6.7, 0.25], [6.95, 0.25], [7.55, -0.82], [9.8, -0.82], [10.6, 0.35], [12.8, 0.35]]),
          track(t, [[1.5, 0.1], [2.4, 0.42], [3.4, 0.05], [4.1, -0.05], [4.6, -0.22], [5.0, -0.15], [5.5, 0.42], [6.7, 0.12], [7.55, 0.06], [9.8, 0.06], [10.6, -0.42], [12.8, -0.42], [13.4, 0.2]]),
          track(t, [[4.2, 0], [4.7, 0.12], [5.3, 0]]),
        ],
        eyes: [track(t, [[6.9, 0], [7.0, -0.45, easeOut], [7.5, -0.2]]), 0],
        twist: -0.42 * seen, shrug: track(t, [[0.4, 0], [0.8, 0.25], [6.9, 0.25], [7.0, 0.7, easeOut], [9.6, 0.6], [10.5, 0.1]]),
        bend: track(t, [[0.4, 0.16], [0.9, 0.26], [4.2, 0.18], [4.7, 0.08], [5.5, 0.24], [9.8, 0.2], [10.6, 0.04]]),
        rightHand: path([[9.6, [-0.02, 0.985, 0.26]], [10.7, [-0.24, 0.92, -0.02]], [12.6, [-0.24, 0.92, -0.02]], [13.6, [-0.02, 0.985, 0.26]]]),
      };
      if (stuck) { p.hips = [0, 0.80, 0]; p.tip = 0; p.sway = 0; p.leftHand = mid; }
      grandma.pose(blend(base, p, track(t, [[0, 0], [0.5, 1], [13.2, 1], [14, 0]])));
      const bite = (t > 2.75 && t < 4.03) || t > 5.85;
      const down = track(t, [[2.0, 0], [2.4, 1], [2.9, 1], [3.5, 0]]) + track(t, [[5.1, 0], [5.5, 1], [5.95, 1], [6.5, 0]]);
      dress(new THREE.Vector3(-0.75, 0.05 - 0.75 * down, -0.35 + 1.0 * down), bite && t < 12);
    },
    reset() { rest(); },
  };

  /** Modern art resists hanging. */
  const drawing: Gag = {
    id: 'fridge-drawing', duration: 11, side: 1, cues: ['miss'],
    play(t) {
      const slip = track(t, [[0.3, 0], [0.9, 0.03], [1.5, 0.03], [2.3, 0.09], [2.9, 0.09], [3.3, 0.16, easeIn], [4.6, 0.16]]);
      const swing = t < 4.6 ? 0 : 0.95 * (1 - Math.exp(-(t - 4.6) * 1.6) * Math.cos((t - 4.6) * 6.5));
      const f = t - 6.9;
      sheet.visible = true;
      if (f < 0) { sheet.position.set(SHEET.x, SHEET.y - slip, SHEET.z); sheet.rotation.set(0, Math.PI, 0.04 + swing); }
      else { // sails down side to side
        const y = Math.max(FLOOR + 0.012, SHEET.y - slip - 0.62 * f - 0.05 * Math.sin(f * 4)), land = y <= FLOOR + 0.0121, k = Math.min(f, 1.75);
        sheet.position.set(SHEET.x - 0.20 * Math.sin(k * 3.6), y, SHEET.z - 0.10 - 0.16 * k); sheet.rotation.set(land ? Math.PI / 2 : -0.9 - 0.55 * Math.cos(k * 3.6), Math.PI, 0.95 + 0.4 * Math.sin(k * 3.6));
      }
      const base = idleGrandma(), k = track(t, [[4.8, 0], [5.6, 1], [9.8, 1], [10.8, 0]]);
      grandma.pose(blend(base, { ...base, twist: -0.75, look: [track(t, [[5, -0.6], [6.0, -1.15], [9, -1.15]]), track(t, [[5.4, -0.05], [6.9, -0.05], [8.4, 0.55], [9.2, 0.55]]), 0.1], shrug: track(t, [[9.0, 0], [9.25, 0.8, easeOut], [9.8, 0]]) }, k));
      dress(FORK_DOWN(), false);
    },
    reset() { sheetBack = Infinity; rest(); },
  };
  catMug.uses = ['cat', 'mug']; toast.uses = ['toast', 'cat']; pie.uses = ['grandma']; drawing.uses = ['grandma', 'drawing'];
  const busy = new Busy(), sun1: AmbientCube = [[1.15, 1.05, 0.85], [0.75, 0.75, 0.70], [1.25, 1.2, 1.1], [0.42, 0.45, 0.30], [0.72, 0.72, 0.66], [0.9, 0.88, 0.8]];
  const puss = catLife(kit, root, cat, busy, { home: CAT, yaw: YAW, top: TOP }, sun1); let yard: Garden | null = null;
  const bakery = cook(ctx, warm('toast', 1.3), busy, grandma, pipA, () => puss.head(), () => puss.flinch());
  const cooker = stove(kit, root, warm('grandma', 1.6), bakery.gran, idleGrandma, (on) => { fork.visible = plate.visible = on; });
  bakery.show(true); fork.visible = plate.visible = false; rest();
  return {
    busy, cue(k) { bakery.cue(k); },
    environment, background: new THREE.Color(0xd9d2bf), exposure: 1,
    gags: [catMug, toast, pie, drawing, ...bakery.gags, ...puss.gags, ...cooker.gags],
    async later(alive) {
      const opa = await loadActor(kit, 'opa', undefined, 'kitchen'), light = kit.ambient(opa.root, sun1, 0.5), lampOpa = (c: AmbientCube) => c.forEach((v, i) => light[i]!.set(...v)); if (!alive()) return []; root.add(opa.root); yard = garden(kit, root, opa, busy, sun1, new THREE.Vector3(0, 0.5, 0.7)); yard.show(side > 0); if (side > 0) yard.update(0, now); const cubeIn = warm('toast', 1.8); return [...yard.gags, dance(bakery.gran, bakery.pip, yard, (k) => { lampOpa(k ? cubeIn : sun1); }, { rest: (t) => bakery.pip.stands(t) })];
    },
    update(dt, t, calm, viewer) {
      if (viewer !== side) { side = viewer; lampGran(side > 0 ? 2.25 : 1.4); bakery.show(side > 0); puss.show(side > 0); cooker.show(side < 0); yard?.show(side > 0); fork.visible = plate.visible = side < 0; if (side < 0) farGrandma(); }
      now = t; air.value = t; wisp.visible = side > 0; if (side < 0 && busy.by('grandma') !== 'gag:pot-lid') farGrandma(); rest(); if (side > 0) { bakery.update(dt, t, calm); puss.update(dt, t, calm); yard?.update(dt, t); } else { cooker.update(dt, t); bakery.update(dt, t, calm); }
      for (let i = 0; i < N; i++) {
        const [a, b, c, d] = seed[i]!;
        dustPos[i * 3] = -1.3 + a * 1.9 + 0.06 * Math.sin(t * 0.13 + d * 9); dustPos[i * 3 + 1] = -0.02 + ((b + t * 0.004 * (0.4 + d)) % 1) * 1.0; dustPos[i * 3 + 2] = -2.4 + c * 2.3 + 0.05 * Math.sin(t * 0.17 + a * 9);
      }
      dustGeo.getAttribute('position').needsUpdate = true;
    },
  };
}
