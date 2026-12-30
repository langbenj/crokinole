/**
 * Shared room tools: loaders, table and chairs, materials, lights, lightmaps, probes.
 *
 * Lighting model used by every room:
 *  - Static geometry carries a baked lightmap (second UV set) holding ALL light except the direct
 *    light of the one live key lamp. Its materials ignore the diffuse part of the reflection map,
 *    otherwise the bounce would be counted twice; they still take reflections from it.
 *  - Moving things (people, props in gags) are lit by an ambient cube baked at the spot they stand in,
 *    plus the live key lamp.
 *  - Only the key lamp casts shadows.
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { HEAD_REST, HUMAN } from '@crok/shared';
import type { Quality } from '../contracts.ts';

export const TABLE_TOP = -0.052;
export const FLOOR = TABLE_TOP - HUMAN.tableHeight;
export const SEAT = FLOOR + HUMAN.chairSeatHeight;
export const CHAIR_Z = 0.85;
/** Degrees the projected panoramas cover. Must match LON and LAT in panolib.py. */
export const PANO = { lon: [-68, 68] as [number, number], lat: [-44, 26] as [number, number] };

/** Six linear RGB values (irradiance / PI): +x, -x, +y, -y, +z, -z. */
export type AmbientCube = [number, number, number][];

const LIGHTMAPPED = 'crokLightmapped';
/** The line in three's shader that adds diffuse image light (three 0.188). */
const IBL_DIFFUSE = 'irradiance += getIBLIrradiance( geometryNormal );';
if (!THREE.ShaderChunk.lights_fragment_maps.includes(IBL_DIFFUSE)) console.warn('rooms/kit: three changed its image-light shader; lightmapped rooms will look too bright');

export function createKit(quality: Quality) {
  const disposables = new Set<{ dispose(): void }>();
  const base = import.meta.env.BASE_URL ?? '/';
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();
  const hdr = new HDRLoader();
  const url = (p: string) => (/^(https?:)?\//.test(p) ? p : base + p);

  const kit = {
    quality,
    high: quality === 'high',
    anisotropy: quality === 'high' ? 8 : 2,

    /** Path under public/, for example 'models/rooms/bar/room.glb'. The kit frees everything on dispose. */
    async glb(path: string): Promise<GLTF> {
      const g = await gltf.loadAsync(url(path));
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        disposables.add(m.geometry);
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) kit.own(mat);
      });
      return g;
    },

    /** A second copy of a skinned or plain model that shares geometry and materials. */
    copy<T extends THREE.Object3D>(o: T): T { return cloneSkinned(o) as T; },

    /** Registers a material and its textures for disposal. */
    own<T extends THREE.Material>(mat: T): T {
      disposables.add(mat);
      for (const v of Object.values(mat)) {
        if (v instanceof THREE.Texture) { v.anisotropy = kit.anisotropy; disposables.add(v); }
      }
      return mat;
    },
    keep<T extends { dispose(): void }>(x: T): T { disposables.add(x); return x; },

    /** Colour textures: srgb = true. Normal, roughness and other data: false. */
    async texture(path: string, o: { srgb?: boolean; repeat?: [number, number]; flipY?: boolean } = {}): Promise<THREE.Texture> {
      const t = await texLoader.loadAsync(url(path));
      t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.anisotropy = kit.anisotropy;
      t.flipY = o.flipY ?? false;
      if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
      disposables.add(t);
      return t;
    },

    /** The room's reflection capture: an equirect .hdr seen from the board. Give it to RoomView.environment. */
    async environment(path: string): Promise<THREE.Texture> {
      const t = await hdr.loadAsync(url(path));
      t.mapping = THREE.EquirectangularReflectionMapping;
      return t;
    },

    /** Stand-in reflections: warm above, dark below. */
    plainEnvironment(top = 0xffe2bd, bottom = 0x1a120c): THREE.Texture {
      const w = 32, h = 16, d = new Float32Array(w * h * 4);
      const a = new THREE.Color(top), b = new THREE.Color(bottom), c = new THREE.Color();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        c.copy(b).lerp(a, THREE.MathUtils.smoothstep(y / (h - 1), 0.35, 0.9));
        d.set([c.r, c.g, c.b, 1], (y * w + x) * 4);
      }
      const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    },

    /**
     * Puts a baked lightmap on every mesh under `root` (they need a second UV set, `uv1`).
     * The image holds irradiance / PI, divided by `max`, stored as sRGB. See tools/blender/rooms-a/bake.py.
     */
    lightmap(root: THREE.Object3D, map: THREE.Texture, max: number): void {
      map.channel = 1;
      map.colorSpace = THREE.SRGBColorSpace;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry.getAttribute('uv1')) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats as THREE.MeshStandardMaterial[]) {
          if (!('lightMap' in mat)) continue;
          mat.lightMap = map;
          mat.lightMapIntensity = max * Math.PI;
          kit.noDiffuseEnvironment(mat);
        }
      });
    },

    /** Reflections yes, diffuse image light no: for lightmapped surfaces. Also dims reflections in dark corners. */
    noDiffuseEnvironment(mat: THREE.MeshStandardMaterial): void {
      if (mat.userData[LIGHTMAPPED]) return;
      mat.userData[LIGHTMAPPED] = true;
      mat.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          '#include <lights_fragment_maps>',
          THREE.ShaderChunk.lights_fragment_maps
            .replace(IBL_DIFFUSE, '')
            .replace('irradiance += lightMapIrradiance;', 'irradiance += lightMapIrradiance;\n\t\tcrokOcc = clamp( dot( lightMapIrradiance, vec3( 0.333 ) ) * 4.0, 0.15, 1.0 );')
            .replace(/^/, 'float crokOcc = 1.0;\n')
            + '\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n\tradiance *= crokOcc;\n#endif\n',
        );
      };
      mat.customProgramCacheKey = () => LIGHTMAPPED;
    },

    /**
     * Lights moving things with six baked colours instead of the board's reflection map, so a man at the
     * back of the room gets that corner's light. Change the values any time through the returned array.
     */
    ambient(root: THREE.Object3D, cube: AmbientCube, spec = 0.4): THREE.Vector3[] {
      const values = cube.map((c) => new THREE.Vector3(...c));
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const swap = (src: THREE.Material) => {
          const mat = src.clone() as THREE.MeshStandardMaterial;
          mat.onBeforeCompile = (s) => {
            s.uniforms['crokCube'] = { value: values };
            s.uniforms['crokSpec'] = { value: spec };
            s.fragmentShader = s.fragmentShader
              .replace('#include <common>', `#include <common>
uniform vec3 crokCube[6];
uniform float crokSpec;
vec3 crokAmbient(vec3 viewN) {
  vec3 n = normalize((vec4(viewN, 0.0) * viewMatrix).xyz);
  vec3 q = n * n;
  return q.x * (n.x > 0.0 ? crokCube[0] : crokCube[1]) + q.y * (n.y > 0.0 ? crokCube[2] : crokCube[3]) + q.z * (n.z > 0.0 ? crokCube[4] : crokCube[5]);
}`)
              .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps
                .replace(IBL_DIFFUSE, 'irradiance += crokAmbient( geometryNormal ) * PI;')
                + '\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n\tradiance *= crokSpec;\n#endif\n');
          };
          mat.customProgramCacheKey = () => 'crokAmbient';
          return kit.own(mat);
        };
        m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
      });
      return values;
    },

    /** The one live shadow-casting lamp, over the table. Aim is the board centre. */
    keyLight(o: { color?: THREE.ColorRepresentation; candela?: number; position?: [number, number, number]; target?: [number, number, number]; angle?: number; penumbra?: number; radius?: number; far?: number } = {}): THREE.Group {
      const g = new THREE.Group();
      const l = new THREE.SpotLight(o.color ?? 0xffd2a0, o.candela ?? 8, 0, o.angle ?? 0.95, o.penumbra ?? 0.6, 2);
      l.name = 'key';
      l.position.set(...(o.position ?? [0, 1.02, 0]));
      l.target.position.set(...(o.target ?? [0, -0.052, 0]));
      l.castShadow = true;
      l.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
      l.shadow.camera.near = 0.15;
      l.shadow.camera.far = o.far ?? 3.2;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = quality === 'high' ? 0.006 : 0.014; // half as fine a shadow map needs twice the distance, or skin gets speckles
      l.shadow.radius = (o.radius ?? 5) * (quality === 'high' ? 1 : 0.4); // the soft edge is made of scattered dots, which nothing smooths afterwards on a phone
      g.add(l, l.target);
      disposables.add(l);
      return g;
    },

    /**
     * Table (1.1 m wide, top at TABLE_TOP) and two chairs on one line through the centre, facing each other
     * at x = 0, z = +-CHAIR_Z. `table` and `chair` name files in models/rooms/common.
     * Pass table: null / chair: null to leave one out and bring your own.
     */
    async tableSet(o: { table?: string | null; chair?: string | null } = {}): Promise<THREE.Group> {
      const g = new THREE.Group();
      g.name = 'table-set';
      if (o.table !== null) g.add(o.table ? (await kit.glb(o.table)).scene : simpleTable());
      if (o.chair !== null) {
        const near = o.chair ? (await kit.glb(o.chair)).scene : simpleChair();
        near.name = 'chair-near'; // seat centre at the origin of the file, floor at y = FLOOR, sitter faces -z
        const far = near.clone();
        far.name = 'chair-far';
        near.position.z = CHAIR_Z;
        far.position.z = -CHAIR_Z;
        far.rotation.y = Math.PI;
        g.add(near, far);
      }
      g.traverse((c) => { c.castShadow = c.receiveShadow = true; });
      return g;
    },

    /**
     * Path-traced scenery. `glbPath` holds bare geometry named near|far-<layer>; `<dir>/<near|far>-<layer>.webp` are
     * panoramas rendered from the two seated eyes (tools/blender/rooms-a/panolib.py) and thrown back onto it.
     * Unlit: every light, shadow and reflection is already in the picture. Returns one mesh per half and layer.
     */
    async projected(root: THREE.Object3D, glbPath: string, dir: string, o: { /** metres after which the floor's pattern comes again */ again?: number; lon?: [number, number]; lat?: [number, number]; glare?: { near: { value: THREE.Color }; far: { value: THREE.Color } }; /** cloth in the picture that moves in the air: where it hangs (left, top, right, bottom of the picture, 0 to 1 from the top) and the seconds */ air?: { layer: string; boxes: [THREE.Vector4, THREE.Vector4, THREE.Vector4, THREE.Vector4]; t: { value: number } } } = {}): Promise<Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>> {
      // glare: soft light round the neon (<half>-glare.webp), added to every layer behind it and scaled by a colour the room can flicker
      const glow = o.glare ? { near: await kit.texture(`${dir}/near-glare.webp`), far: await kit.texture(`${dir}/far-glare.webp`) } : null;
      const out = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>();
      const file = await gltf.loadAsync(url(glbPath));
      const meshes: THREE.Mesh[] = [];
      file.scene.updateMatrixWorld(true);
      file.scene.traverse((m) => { if ((m as THREE.Mesh).isMesh) meshes.push(m as THREE.Mesh); });
      const lon = o.lon ?? PANO.lon, lat = o.lat ?? PANO.lat, rad = Math.PI / 180;
      await Promise.all(meshes.map(async (m) => {
        const name = m.name, near = name.startsWith('near');
        const map = await kit.texture(`${dir}/${name}${quality === 'high' ? '' : '-low'}.webp`);
        map.generateMipmaps = true; map.anisotropy = quality === 'high' ? 4 : 1;
        const mat = kit.keep(new THREE.ShaderMaterial({
          name: `projected-${name}`, side: THREE.DoubleSide,
          defines: { ...(glow && !name.endsWith('neon') ? { GLARE: '' } : {}), ...(o.air?.layer === name ? { AIR: '' } : {}) },
          uniforms: {
            glare: { value: glow ? (near ? glow.near : glow.far) : null }, glow: (near ? o.glare?.near : o.glare?.far) ?? { value: new THREE.Color(0) },
            boxes: { value: o.air?.boxes ?? null }, air: o.air?.t ?? { value: 0 }, map: { value: map }, gain: { value: new THREE.Color(1, 1, 1) },
            eye: { value: new THREE.Vector3(0, HEAD_REST.y, near ? HEAD_REST.z : -HEAD_REST.z) },
            dir: { value: near ? 1 : -1 }, again: { value: o.again ?? 1.83 },
            range: { value: new THREE.Vector4(lon[0] * rad, lon[1] * rad, lat[0] * rad, lat[1] * rad) },
          },
          vertexShader: 'varying vec3 vW;\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec3 vW; uniform sampler2D map; uniform sampler2D glare; uniform vec3 eye, gain, glow; uniform float dir, again; uniform vec4 range;
vec2 look(vec3 p){ vec3 d = (p - eye) * vec3(dir, 1., dir); return vec2(atan(d.x, -d.z), atan(d.y, length(d.xz))); }
vec2 onto(vec2 a){ return vec2((a.x - range.x) / (range.y - range.x), (range.w - a.y) / (range.w - range.z)); }
#ifdef AIR
uniform vec4 boxes[4]; uniform float air;
float hangs(vec4 b, vec2 p){ vec2 q = (p - b.xy) / (b.zw - b.xy); return smoothstep(0., .12, q.x) * smoothstep(1., .88, q.x) * smoothstep(.15, .8, q.y) * smoothstep(1.06, .97, q.y); } // held at the rod, free at the hem
#endif
void main(){
  vec2 a = look(vW), uv = onto(a);
  #ifdef AIR
  float gust = .45 + .55 * sin(air * .23) * sin(air * .11 + 1.); uv.x += .0021 * gust * (sin(air * .9 + uv.y * 22. + uv.x * 9.) + .5 * sin(air * 1.63 + uv.x * 70.)) * (hangs(boxes[0], uv) + hangs(boxes[1], uv) + hangs(boxes[2], uv) + hangs(boxes[3], uv));
  #endif
  vec3 e = texture2D(map, uv).rgb;
  float gone = smoothstep(range.z + .07, range.z + .015, a.y); // the floor below the edge of the picture, behind the table as the player sat: the same floor from farther out, a whole number of tiles or boards on
  if (gone > 0.) e = mix(e, textureLod(map, onto(look(vW - vec3(0., 0., dir * again))), 0.).rgb, gone);
  if (vW.y < -.75) { vec2 t = abs(vW.xz); e *= 1. - .38 * smoothstep(.72, .3, max(t.x, t.y)); } // the table's own shade
  gl_FragColor = vec4(e / max(1. - e, .02) * gain, 1.);
  #ifdef GLARE
  vec3 g = texture2D(glare, uv).rgb; gl_FragColor.rgb += g / max(1. - g, .02) * glow;
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
        }));
        const mesh = new THREE.Mesh(kit.keep(m.geometry), mat);
        mesh.name = name; mesh.applyMatrix4(m.matrixWorld); mesh.matrixAutoUpdate = false;
        out.set(name, mesh); root.add(mesh);
      }));
      return out;
    },

    dispose(): void { for (const d of disposables) d.dispose(); disposables.clear(); },
  };

  function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.Mesh {
    const m = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(w, h, d)), kit.keep(new THREE.MeshStandardMaterial({ color, roughness: 0.55 })));
    m.position.set(x, y, z);
    return m;
  }
  function simpleTable(): THREE.Group {
    const g = new THREE.Group();
    g.add(box(1.1, 0.035, 1.1, 0, TABLE_TOP - 0.0175, 0, 0x6b4425));
    for (const x of [-0.48, 0.48]) for (const z of [-0.48, 0.48]) g.add(box(0.06, 0.705, 0.06, x, FLOOR + 0.3525, z, 0x54341c));
    return g;
  }
  function simpleChair(): THREE.Group {
    const g = new THREE.Group();
    g.add(box(0.42, 0.03, 0.42, 0, SEAT - 0.015, 0, 0x54341c), box(0.42, 0.45, 0.025, 0, SEAT + 0.26, 0.2, 0x54341c));
    for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) g.add(box(0.035, 0.42, 0.035, x, FLOOR + 0.21, z, 0x54341c));
    return g;
  }
  return kit;
}
export type Kit = ReturnType<typeof createKit>;
