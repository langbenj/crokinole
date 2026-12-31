/**
 * Surfaces of the man and the hand: skin with light bleeding, layered photographic expressions, wet eyes, hair and cloth.
 * The face light lives inside these shaders (uniforms, not scene lights), so it can never touch the board or the room.
 */
import * as THREE from 'three';
import type { Quality } from '../contracts.ts';
import { RAY, type Character } from './cast.ts';
import { ARM_COLOR, ARM_HEAD, ARM_NORMAL } from './forearm.ts';
import { HairSway, FREE, SWAY_HEAD, SWAY_MOVE } from './sway.ts';
import { SPILL, SPILL_ADD, glassLight } from '../board/glass.ts';

export const EXPR = ['concentrate', 'breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'shut', 'down', 'smirk', 'brow'] as const;
export type Expr = (typeof EXPR)[number];
const SHEET: Expr[] = [...EXPR]; // order of the tiles in expr_*.webp, four to a row

type V3 = [number, number, number];
/** Light that only the man receives. Directions are in world space, toward the light. */
export class FaceLight {
  readonly key = { dir: new THREE.Vector3(0.15, 0.9, -0.55).normalize(), color: new THREE.Color(1, 0.86, 0.68), intensity: 0.9 };
  readonly rim = { dir: new THREE.Vector3(-0.75, 0.45, 0.6).normalize(), color: new THREE.Color(0.55, 0.7, 1), intensity: 0.5 };
  readonly catch = { dir: new THREE.Vector3(-0.28, 0.42, -1).normalize(), color: new THREE.Color(1, 0.93, 0.82), intensity: 1.1 };
  /** Lamp light thrown back up by the pale board: without it every fold of a smile is a black line. */
  readonly bounce = { dir: new THREE.Vector3(0, -0.5, -0.86).normalize(), color: new THREE.Color(1, 0.8, 0.58), intensity: 0.5 };
  readonly uniforms = {
    fBncDir: { value: new THREE.Vector3() }, fBncCol: { value: new THREE.Color() }, fKeyDir: { value: new THREE.Vector3() }, fKeyCol: { value: new THREE.Color() }, fRimDir: { value: new THREE.Vector3() }, fRimCol: { value: new THREE.Color() },
    fCatDir: { value: new THREE.Vector3() }, fCatCol: { value: new THREE.Color() }, fExpo: { value: 1 }, fWarm: { value: 0.27 }, fSideDir: { value: new THREE.Vector3() }, fShape: { value: 1 }, /** One pixel's share of the picture's height, times two. */ fPixel: { value: 0.002 },
  };
  /** From where the light on a face comes that gives it its form: a little from the side, so one cheek is lit and the other turns away into shade. */
  readonly side = new THREE.Vector3(0.55, 0.5, -0.67).normalize();
  /** Sets the lamp colours for a room: key like its main light, rim like what glows behind him. `far` = he sits in the far chair (seat 1). */
  room(env: string, far = true): void {
    const P: Record<string, [number, number, V3, number, number, V3]> = { // key colour, strength, direction; rim colour, strength, direction, all for the far chair looking to +z
      bar: [0xffd2a6, 0.55, [0.1, 0.8, 0.75], 0x8fa8ff, 0.5, [-0.7, 0.35, -0.65]], kitchen: [0xfff0dc, 0.75, [-0.5, 0.6, 0.8], 0xdde8ff, 0.4, [0.7, 0.4, -0.6]],
      cottage: [0xffdcb4, 0.42, [0.4, 0.6, 0.8], 0xffc890, 0.5, [-0.7, 0.35, -0.65]], hall: [0xf4f6ff, 0.32, [0, 0.8, 0.8], 0xe6f0ff, 0.3, [-0.7, 0.4, -0.6]], cafe: [0xffe8d0, 0.4, [-0.3, 0.7, 0.8], 0xffd2a0, 0.45, [0.7, 0.35, -0.65]],
    }, p = P[env] ?? P['bar']!, s = far ? 1 : -1;
    this.key.color.set(p[0]); this.key.intensity = p[1]; this.key.dir.set(p[2][0] * s, p[2][1], p[2][2] * s).normalize(); this.rim.color.set(p[3]); this.rim.intensity = p[4]; this.rim.dir.set(p[5][0] * s, p[5][1], p[5][2] * s).normalize(); this.catch.dir.set(0.2 * s, 0.42, s).normalize(); this.bounce.dir.set(0, -0.5, 0.86 * s).normalize(); this.bounce.color.copy(this.key.color).lerp(new THREE.Color(1, 0.96, 0.9), 0.35); this.bounce.intensity = p[1] * 0.55; this.side.set((p[2][0] < 0 ? -0.62 : 0.62) * s, 0.5, 0.62 * s).normalize(); this.uniforms.fShape.value = ({ bar: 0.9, kitchen: 0.75, cottage: 0.8, hall: 1, cafe: 0.85 } as Record<string, number>)[env] ?? 0.85;
    this.uniforms.fWarm.value = ({ bar: 0.27, kitchen: 0.05, cottage: 0.36, hall: 0.08, cafe: 0.16 } as Record<string, number>)[env] ?? 0.2;
  }
  /** Turns world directions into the view space the shaders work in. Called right before each draw. */
  sync(camera: THREE.Camera, exposure: number): void {
    this.uniforms.fExpo.value = exposure;
    const u = this.uniforms, m = camera.matrixWorldInverse; u.fSideDir.value.copy(this.side).transformDirection(m);
    for (const [d, c, l] of [[u.fKeyDir, u.fKeyCol, this.key], [u.fRimDir, u.fRimCol, this.rim], [u.fCatDir, u.fCatCol, this.catch], [u.fBncDir, u.fBncCol, this.bounce]] as const) {
      d.value.copy(l.dir).transformDirection(m); c.value.copy(l.color).multiplyScalar(l.intensity / Math.max(exposure, 0.05));
    }
  }
}

const LIGHTS = /* glsl */ `
// the photographs were lit warm, so under a warm lamp he turned orange: fWarm takes that much of the red and yellow out again
#define SKIN_TONE diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), fWarm ) * ( 1.0 + fWarm * vec3( -0.08, 0.0, 0.23 ) );
uniform vec3 fBncDir, fBncCol, fKeyDir, fKeyCol, fRimDir, fRimCol, fCatDir, fCatCol; uniform vec3 fSideDir; uniform float fExpo, fWarm, fShape; float gRoom = 0.0;
// light already falling here, as the screen will show it: the person's own light only fills what the room leaves dark
#define PERSON_FILL ( 1.0 / ( 1.0 + gRoom * gRoom * 0.32 ) )
// a gentle shoulder, so a very bright room cannot burn him out
#define PERSON_CAP { float cap = 1.0 / ( 1.0 + max( 0.0, gRoom - 2.4 ) * 0.36 ); reflectedLight.directDiffuse *= cap; reflectedLight.indirectDiffuse *= cap; reflectedLight.directSpecular *= cap; }
// the form of him: the side that turns from the light sinks into a warm shade, whatever the room pours on it from everywhere; and a thin warm edge where he turns away from the eye
#define PERSON_SHAPE { float sd = smoothstep( -0.55, 0.6, dot( geometryNormal, fSideDir ) ), am = fShape * 0.42; vec3 sh = mix( vec3( 1.0 - am * 0.86, 1.0 - am, 1.0 - am * 1.04 ), vec3( 1.0 + am * 0.26 ), sd ); reflectedLight.directDiffuse *= sh; reflectedLight.indirectDiffuse *= sh; reflectedLight.directSpecular *= mix( 1.0, sd, am ); float ed = pow( 1.0 - clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 ), 3.2 ) * smoothstep( -0.1, 0.8, dot( geometryNormal, fRimDir ) * 0.6 + 0.35 ); reflectedLight.directDiffuse += ( material.diffuseContribution + 0.035 ) * mix( fRimCol, fKeyCol, 0.45 ) * ed * 0.42; }
// soft and wide, no highlight: it comes from the whole board
#define PERSON_BOUNCE { float b = dot( geometryNormal, fBncDir ) * 0.5 + 0.5; reflectedLight.indirectDiffuse += material.diffuseContribution * RECIPROCAL_PI * fBncCol * PERSON_FILL * b * b * 2.4; }
#define PERSON_LIGHT(d, c) { IncidentLight pl; pl.direction = d; pl.color = ( c ) * PERSON_FILL; pl.visible = true; RE_Direct( pl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
`;
const ROOM = /* glsl */ `{ vec3 e = reflectedLight.directDiffuse / max( material.diffuseContribution, vec3( 0.02 ) ) * PI;
#ifdef RE_IndirectDiffuse
  e += irradiance;
#endif
#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectDiffuse )
  e += iblIrradiance;
#endif
  gRoom = dot( e, vec3( 0.3333 ) ) * fExpo; }`;
/**
 * What skin does with light, all strengths in one place. through: how much of a lamp of the room comes out in front of what is thin (ears, wings of the nose, fingers: thin.ts) when it stands behind it;
 * behind: the same for the person's own light from behind (FaceLight.rim), which stands for all that glows at his back and is weak.
 * wrap: how far light creeps past the edge of the lit side, red the furthest. edge: how much redder the soft rim of a shadow is, none of it in full light or full shade.
 * Cost for each lamp and pixel: some 20 plain operations, no picture (before it was one: the thickness that had been painted held only noise), and one number more from each point.
 */
export const SKIN = { through: 1.5, behind: 4.5, wrap: [0.20, 0.11, 0.075], edge: [0.34, 0.03, -0.02] } as const;
/** The light from behind, last. */
const BEHIND = `gThrough = ${SKIN.behind.toFixed(2)}; PERSON_LIGHT( fRimDir, fRimCol )`;
const v3 = (a: readonly number[]) => `vec3( ${a.map((x) => x.toFixed(4)).join(', ')} )`;
const BLEED = /* glsl */ `
vec3 gSoft; float gFront = 0.0, gThrough = ${SKIN.through.toFixed(2)}; uniform float uBleed; varying float vFlesh;
vec3 skinIrradiance( vec3 n, vec3 l, vec3 c ) {
  vec3 d = vec3( dot( normalize( mix( n, gSoft, 0.7 ) ), l ), dot( normalize( mix( n, gSoft, 0.4 ) ), l ), dot( normalize( mix( n, gSoft, 0.15 ) ), l ) );
  vec3 w = ${v3(SKIN.wrap)} * uBleed;
  vec3 wrap = clamp( ( d + w ) / ( ( 1.0 + w ) * ( 1.0 + w * 0.5 ) ), 0.0, 1.0 );
  // from behind, but not from right across the head; the thicker the flesh, the more of it only the red gets through
  float s = dot( gSoft, l ), back = clamp( 0.45 - 1.2 * s, 0.0, 1.0 ) * clamp( 2.2 + 2.2 * s, 0.0, 1.0 ), t2 = vFlesh * vFlesh;
  c *= 1.0 - gFront * ( 1.0 - smoothstep( -0.05, 0.3, l.z ) ); // a sun behind his head cannot reach his mouth, whatever slips through the shadow map
  return ( wrap + vec3( vFlesh * 0.8, t2 * 0.42, t2 * 0.2 ) * ( back * uBleed * gThrough ) ) * c;
}
vec3 skinShade( float s ) { return vec3( s ) + ${v3(SKIN.edge)} * ( s * ( 1.0 - s ) * uBleed ); }`;

const chunk = (THREE.ShaderChunk as Record<string, string>)['lights_physical_pars_fragment']!;
/** three's direct light with the diffuse part swapped for the bleeding one. */
const skinLights = (() => {
  const i = chunk.indexOf('reflectedLight.directDiffuse += irradiance', chunk.indexOf('void RE_Direct_Physical('));
  if (i < 0) throw new Error('people: this three version changed its direct light code');
  return BLEED + chunk.slice(0, i) + chunk.slice(i).replace('reflectedLight.directDiffuse += irradiance', 'reflectedLight.directDiffuse += skinIrradiance( geometryNormal, directLight.direction, directLight.color )');
})();
/** The same loop over the lamps, every shadow with its warm rim. */
export const skinShadows = (THREE.ShaderChunk as Record<string, string>)['lights_fragment_begin']!.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? get\w*Shadow\([^;]*: 1\.0);/g, 'directLight.color *= skinShade( $1 );');

/** Hair shines along its strands, not across them: a narrow pale light from the outside of the hair, a little toward its root, and a wide one in its own color from inside it, toward the tip (Kajiya and Kay's, in place of the round highlight of a smooth thing). */
const HAIR_HEAD = 'varying vec4 vWay; vec3 gWay; float gOpen = 1.0, gShift = 0.0;';
const hairLights = (() => {
  const a = 'vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', i = chunk.indexOf(a, chunk.indexOf('void RE_Direct_Physical(')); if (i < 0) throw new Error('people: this three version changed its direct light code');
  return `${HAIR_HEAD}
vec3 strandLight( vec3 l, vec3 v, vec3 n, vec3 base ) {
  vec3 t = normalize( gWay + vec3( 1e-5 ) ), h = normalize( l + v ); float a = dot( normalize( t + n * ( gShift - 0.10 ) ), h ), b = dot( normalize( t + n * ( gShift + 0.16 ) ), h );
  return ( vec3( HAIR_PALE ) * pow( max( 0.0, 1.0 - a * a ), 45.0 ) + base * HAIR_DEEP * pow( max( 0.0, 1.0 - b * b ), 7.0 ) ) * gOpen;
}
` + chunk.slice(0, i) + chunk.slice(i).replace(a, 'vec3 specularBRDF = strandLight( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor );');
})();

type Shader = THREE.WebGLProgramParametersWithUniforms;
interface Patch { uniforms?: Record<string, THREE.IUniform>; vertexHead?: string; vertexUv?: string; /** moves the resting point, before the bones do */ vertexMove?: string; head?: string; color?: string; normal?: string; skin?: boolean; /** hair: it swings, and shines along its strands (how strongly: the pale light, the deep one) */ hair?: { sway: HairSway; pale: number; deep: number; /** light that gets down to the roots, 0..1 */ root: number; /** which way the strands run in the picture, across and along it, where that is the same all over */ wound?: [number, number] }; ao?: boolean; person?: string; /** no modelling light: eyes and what is in the mouth */ flat?: boolean; /** tells programs of one material apart */ key?: string }
function patch(m: THREE.Material, light: FaceLight, p: Patch): void {
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, light.uniforms, p.uniforms, p.hair?.sway.uniforms);
    if (p.hair) s.vertexShader = `${SWAY_HEAD}varying vec4 vWay;\n` + s.vertexShader.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>\nvWay = vec4( _lock.xyz, _lock.w * ${FREE.toFixed(4)} );\n#ifdef USE_SKINNING\n  vWay.xyz = ( skinMatrix * vec4( _lock.xyz, 0.0 ) ).xyz;\n#endif\nvWay.xyz = normalMatrix * vWay.xyz;`).replace('#include <skinning_vertex>', `${SWAY_MOVE}\n#include <skinning_vertex>`);
    if (p.skin) s.vertexShader = 'attribute float _thin;\nvarying float vFlesh;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlesh = _thin;');
    if (p.vertexHead) s.vertexShader = p.vertexHead + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n${p.vertexUv ?? ''}`);
    if (p.vertexMove) s.vertexShader = s.vertexShader.replace('#include <skinning_vertex>', `${p.vertexMove}\n#include <skinning_vertex>`);
    let f = s.fragmentShader;
    f = f.replace('#include <lights_physical_pars_fragment>', (p.skin ? skinLights : p.hair ? `#define HAIR_PALE ${p.hair.pale.toFixed(3)}\n#define HAIR_DEEP ${p.hair.deep.toFixed(3)}\n` + hairLights : chunk) + LIGHTS + (p.head ?? ''));
    if (p.skin) f = f.replace('#include <lights_fragment_begin>', skinShadows);
    if (p.color) f = f.replace('#include <map_fragment>', `#include <map_fragment>\n${p.color}`);
    if (p.hair) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\ngOpen = mix( ${p.hair.root.toFixed(2)}, 1.0, smoothstep( 0.0, 0.6, vWay.w ) ); diffuseColor.rgb *= gOpen; gShift += 0.9 * ( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) / max( 0.004, dot( diffuse, vec3( 0.3, 0.59, 0.11 ) ) ) - 0.3 ) * 0.1;`);
    if (p.hair) f = f.replace('#include <normal_fragment_maps>', `gWay = ${p.hair.wound ? `tbn[ 0 ] * ${p.hair.wound[0].toFixed(3)} / max( 1e-6, dot( tbn[ 0 ], tbn[ 0 ] ) ) + tbn[ 1 ] * ${p.hair.wound[1].toFixed(3)} / max( 1e-6, dot( tbn[ 1 ], tbn[ 1 ] ) )` : 'vWay.xyz'};\n#include <normal_fragment_maps>`);
    if (p.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal}`);
    f = f.replace('#include <lights_fragment_end>', `${ROOM}\n${p.person ?? 'PERSON_LIGHT( fKeyDir, fKeyCol ) PERSON_LIGHT( fRimDir, fRimCol )'}${p.hair ? ' radiance *= 0.6 * gOpen;' : ''}\n#include <lights_fragment_end>\nPERSON_CAP ${p.flat ? '' : 'PERSON_SHAPE'}`);
    if (p.ao) f = f.replace('#include <aomap_fragment>', (THREE.ShaderChunk as Record<string, string>)['aomap_fragment']!.replace('vAoMapUv ).r', 'vAoMapUv ).b'));
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `person-${m.name}${p.key ?? ''}`;
}

export interface ExprUniforms { wU: { value: number[] }; wL: { value: number[] }; wB: { value: THREE.Vector2 } }
export interface Look { byName: Record<string, THREE.Material>; expr: ExprUniforms; light: FaceLight; /** what his hair does when he moves */ sway: HairSway; textures: THREE.Texture[] }

/** A phone's screen is smaller than the finest pictures: they would only fill its memory and be sent up in one lump. Half the size is still finer than what it shows. */
const HALF = new Set(['head_color', 'head_orm', 'hair_color', 'cloth_color', 'cloth_normal', 'hands_color', 'myhand_color', 'myhand_normal']);
export function sizeFor(name: string, quality: Quality, screen: { width: number; height: number } | undefined): 'low' | 'mid' | 'high' {
  if (quality === 'low' || !screen || Math.min(screen.width, screen.height) >= 600) return quality; const n = name.split('/').pop()!; return n === 'head_normal' ? 'mid' : HALF.has(n) ? 'low' : 'high';
}
export async function loadTexture(name: string, quality: Quality, srgb: boolean): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/people/${name}_${sizeFor(name, quality, globalThis.screen)}.webp`);
  t.flipY = false; t.anisotropy = quality === 'high' ? 8 : 2; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function manMaterials(quality: Quality, who: Character = RAY, /** only hands and clothes are wanted: no picture of a face is fetched */ armOnly = false): Promise<Look> {
  const names: [string, boolean][] = [['head_color', true], ['head_normal', false], ['head_orm', false], ['expr', false], ['hair_color', true], ['hair_normal', false], ['cloth_color', true], ['cloth_normal', false], ['cloth_orm', false], ['eye', true], ['hands_color', true], ['hands_normal', false], ['strands', false], ...(who.colors.weave ? [['weave', false] as [string, boolean]] : [])];
  const textures = await Promise.all(names.map(([n, s]) => armOnly && !/^(cloth|hands|weave)/.test(n) ? new THREE.Texture() : loadTexture(n === 'strands' ? n : who.dir + n, quality, s))), tex = (n: string) => textures[names.findIndex((x) => x[0] === n)]!;
  const headC = tex('head_color'), headN = tex('head_normal'), headO = tex('head_orm'), expr = tex('expr'), hairC = tex('hair_color'), hairN = tex('hair_normal'), clothC = tex('cloth_color'), clothN = tex('cloth_normal'), clothO = tex('cloth_orm'), eye = tex('eye'), handsC = tex('hands_color'), handsN = tex('hands_normal'), strands = tex('strands');
  expr.wrapS = expr.wrapT = THREE.ClampToEdgeWrapping;
  const light = new FaceLight();
  const e: ExprUniforms = { wU: { value: new Array(11).fill(0) }, wL: { value: new Array(11).fill(0) }, wB: { value: new THREE.Vector2() } };
  const named = <T extends THREE.Material>(n: string, m: T): T => { m.name = n; return m; };

  const skin = named('skin', new THREE.MeshPhysicalMaterial({ map: headC, normalMap: headN, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: headO, roughness: 1, metalness: 0, aoMap: headO, aoMapIntensity: 0.9, ior: 1.42 }));
  patch(skin, light, {
    skin: true, ao: true,
    uniforms: { uBleed: { value: 1 }, tExpr: { value: expr }, uTile: { value: new THREE.Vector3(...who.face.tile) }, uEyes: { value: new THREE.Vector3(...who.face.eyes) }, uSplit: { value: new THREE.Vector2(...who.face.split) }, uMouth: { value: new THREE.Vector2(...who.face.mouth) }, ...e } as unknown as Record<string, THREE.IUniform>,
    vertexHead: 'attribute vec2 uv1;\nvarying vec2 vFace;\n', vertexUv: 'vFace = uv1;',
    head: /* glsl */ `
varying vec2 vFace; uniform sampler2D tExpr; uniform float wU[11]; uniform float wL[11]; uniform vec2 wB; uniform vec3 uTile, uEyes; uniform vec2 uSplit, uMouth;
vec2 gdx, gdy; // how fine the picture is wanted, taken before any branch: inside one a graphics card may answer with anything
vec3 tile( int i ) {
  vec2 p = ( vFace - uTile.xy ) / uTile.z;
  vec2 q = clamp( p, 0.008, 0.992 ); if ( p != q ) return vec3( 0.0 );
  return ( textureGrad( tExpr, ( q + vec2( float( i % 4 ), float( i / 4 ) ) ) / vec2( 4.0, 3.0 ), gdx, gdy ).rgb - 0.50196 ) / 1.25;
}
vec3 expression() {
  gdx = dFdx( vFace ) / uTile.z / vec2( 4.0, 3.0 ); gdy = dFdy( vFace ) / uTile.z / vec2( 4.0, 3.0 );
  vec2 px = vFace * 1168.0; float up = 1.0 - smoothstep( uSplit.x, uSplit.y, px.y ); vec3 d = vec3( 0.0 );
  vec2 lx = ( abs( px.x - uEyes.xy ) ) / 62.0; float ly = abs( px.y - uEyes.z ) / 46.0;
  vec2 lid = vec2( 1.0 ) - smoothstep( vec2( 0.7 ), vec2( 1.35 ), sqrt( lx * lx + ly * ly ) );
  for ( int i = 0; i < 11; i ++ ) {
    float w = mix( wL[ i ], wU[ i ], up ); if ( i == 7 ) w = max( w, max( lid.x * wB.x, lid.y * wB.y ) * 0.8 );
    if ( abs( w ) > 0.004 ) d += tile( i ) * w * mix( 0.68, 1.0, up );
  }
  return d;
}`,
    color: /* glsl */ `{ vec3 g = pow( diffuseColor.rgb, vec3( 1.0 / 2.2 ) ) + expression(); diffuseColor.rgb = pow( clamp( g, 0.0, 1.0 ), vec3( 2.2 ) ); } SKIN_TONE`,
    normal: 'gSoft = nonPerturbedNormal; gFront = 1.0 - smoothstep( 0.75, 1.1, length( ( vFace * 1168.0 - uMouth ) / vec2( 185.0, 130.0 ) ) );',
    person: `PERSON_LIGHT( fKeyDir, fKeyCol ) ${BEHIND} PERSON_BOUNCE`,
  });

  const hands = named('hands', new THREE.MeshPhysicalMaterial({ map: handsC, normalMap: handsN, roughness: 0.52, ior: 1.42 }));
  patch(hands, light, { skin: true, color: `${ARM_COLOR} SKIN_TONE diffuseColor.rgb *= 1.0 - 0.93 * vInside;`, vertexHead: 'attribute vec4 _arm;\nattribute float _inside;\nvarying vec4 vArm;\nvarying float vInside;\n', vertexUv: 'vArm = _arm; vInside = _inside;', uniforms: { uBleed: { value: 0.8 }, uArm: { value: new THREE.Vector2(who.arms.hair, who.arms.veins) }, ...glassLight }, head: SPILL + ARM_HEAD + '\nvarying float vInside;', normal: `gSoft = nonPerturbedNormal; ${ARM_NORMAL}`, person: `PERSON_LIGHT( fKeyDir, fKeyCol ) ${BEHIND} ${SPILL_ADD(0.8)}` });
  const mouth = named('mouth', new THREE.MeshPhysicalMaterial({ color: who.colors.mouth ?? 0x451512, roughness: 0.6, envMapIntensity: 0.25, specularIntensity: 0.4 })); patch(mouth, light, { person: '' });
  // how much light gets in between the lips to this point: teeth.py lips() wrote down how far it lies from either lip, at rest and in every look, so the shadow follows the mouth
  const slit = { uniforms: { wL: e.wL } as unknown as Record<string, THREE.IUniform>, vertexHead: 'attribute float _shade;\nattribute vec4 _lipa, _lipb, _lipc, _lipd;\nuniform float wL[11];\nvarying float vShade;\nvarying vec2 vLip, vTooth;\n',
    vertexUv: '{ vShade = _shade; vTooth = uv; vec4 a = vec4( 1.0, wL[ 1 ], wL[ 2 ], wL[ 3 ] ), b = vec4( wL[ 4 ], wL[ 5 ], wL[ 6 ], wL[ 9 ] ); vLip = 16.0 * vec2( dot( _lipa, a ) + dot( _lipb, b ), dot( _lipc, a ) + dot( _lipd, b ) ); }', // millimeters
    head: 'varying float vShade; varying vec2 vLip, vTooth; float slit() { vec2 q = max( vLip, 0.0 ); q /= sqrt( q * q + 25.0 ); return min( 1.0, 1.6 * ( 0.7 * q.x + 0.3 * q.y ) ); }' };
  const gum = named('gum', new THREE.MeshPhysicalMaterial({ color: 0x8f4640, roughness: 0.42, envMapIntensity: 0.35 })); patch(gum, light, { ...slit, color: 'if ( vShade > 0.5 ) diffuseColor.rgb *= slit(); /* the corners of the eyes know no lips */', person: 'PERSON_LIGHT( fKeyDir, fKeyCol * 0.25 )' });
  const teeth = named('teeth', new THREE.MeshPhysicalMaterial({ color: who.colors.teeth ?? 0xe0d6c6, roughness: 0.36, ior: 1.5, envMapIntensity: 0.4 }));
  patch(teeth, light, { ...slit, // a soft brown line where two teeth meet (fainter far away: it must not turn into braces), warmer at the neck, a little glassy at the edge
    color: `float lit = slit(), tone = abs( vShade ); if ( vShade < 0.0 ) lit *= 0.85 * smoothstep( 5.0, 14.0, vLip.x + vLip.y ); /* the lower row stands in the shadow of the upper one until the mouth is wide open */ { float w = fwidth( vTooth.x ) * 2.0, line = smoothstep( 0.84 - 0.6 * w, 1.0, abs( vTooth.x * 2.0 - 1.0 ) ) * 0.5 / ( 1.0 + 0.5 * w ), neck = 1.0 - smoothstep( 0.0, 0.6, vTooth.y ), edge = smoothstep( 0.80, 1.0, vTooth.y );
      diffuseColor.rgb *= tone * mix( vec3( 1.0 ), vec3( 0.95, 0.88, 0.76 ), min( 1.0, neck * 0.5 + ( 1.0 - tone ) * 1.8 ) ) * mix( vec3( 1.0 ), vec3( 0.80, 0.84, 0.88 ), edge * 0.6 ) * ( 1.0 - line * vec3( 0.80, 1.0, 1.1 ) ) * pow( vec3( lit ), vec3( 0.85, 1.0, 1.1 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), 0.25 + fWarm ); /* a warm lamp would make them yellow */ }`,
    person: 'PERSON_LIGHT( fCatDir, fCatCol * 0.4 * lit ) PERSON_BOUNCE reflectedLight.directSpecular *= lit; radiance *= lit;' });
  const tongue = named('tongue', new THREE.MeshPhysicalMaterial({ color: 0x82302a, roughness: 0.55, envMapIntensity: 0.3, specularIntensity: 0.5 })); patch(tongue, light, { ...slit, color: 'float lit = slit(); lit *= 0.8 * smoothstep( 2.0, 15.0, vLip.x + vLip.y ); diffuseColor.rgb *= lit;', person: 'reflectedLight.directSpecular *= lit; radiance *= lit;' });
  const ball = named('eye', new THREE.MeshPhysicalMaterial({ map: eye, roughness: 0.55, specularIntensity: 0.2 })); patch(ball, light, { person: 'PERSON_LIGHT( fKeyDir, fKeyCol * 0.7 ) PERSON_LIGHT( fCatDir, fCatCol * 0.12 )', flat: true });
  // clear coat of the eye: only its reflections are added on top of what lies behind
  const film = (n: string, rough: number, person: string) => { const m = named(n, new THREE.MeshPhysicalMaterial({ color: 0, roughness: rough, ior: 1.38, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); patch(m, light, { person, flat: true }); return m; };
  const cornea = film('cornea', 0.14, 'PERSON_LIGHT( fCatDir, fCatCol * 2.6 )') /* any sharper and the light in the eye is under a pixel from across the table: it came and went */, wet = film('wet', 0.12, 'PERSON_LIGHT( fCatDir, fCatCol * 0.9 ) PERSON_LIGHT( fKeyDir, fKeyCol * 0.5 )');
  cornea.polygonOffset = true; cornea.polygonOffsetFactor = 0; cornea.polygonOffsetUnits = 500; // half a millimeter further back: looking down, its bulge shone through the lower lid
  const lash = named('lash', new THREE.MeshStandardMaterial({ color: who.colors.lash, roughness: 0.7, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
  // A hair is a twelfth of a millimeter wide, far less than a pixel: drawn as it is, it broke up into black specks on lids and cheeks. So it is never drawn narrower than a pixel, and fades by as much as it was widened.
  patch(lash, light, { vertexHead: 'attribute vec3 _half;\nuniform float fPixel;\nvarying float vThin;\n', vertexUv: 'vThin = 1.0;', vertexMove: '{ float px = fPixel / projectionMatrix[ 1 ][ 1 ] * max( 0.1, - ( modelViewMatrix * vec4( transformed, 1.0 ) ).z ), k = max( 1.0, px / 0.000085 ); transformed += _half * ( k - 1.0 ); vThin = min( 1.0, 1.7 / k ); }', head: 'varying float vThin;', color: 'diffuseColor.a *= vThin;' });
  const shade = named('lidshade', new THREE.MeshBasicMaterial({ color: 0x1c0806, transparent: true, depthWrite: false }));
  shade.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float _shade;\nvarying float vShade;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvShade = _shade;');
    s.fragmentShader = 'varying float vShade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= min( 1.0, vShade * 1.35 );');
  };
  const WOUND: [number, number] = [0.669, 0.743]; // vera/hair_color
  const sway = new HairSway(who.hair, new THREE.Vector3()), strand = { sway, ...who.hair.shine };
  const hair = named('hair', new THREE.MeshPhysicalMaterial({ map: hairC, normalMap: hairN, roughness: who.colors.hairRough ?? 0.52, specularIntensity: who.colors.hairShine ?? 1, ior: 1.5, side: THREE.DoubleSide, alphaTest: who.colors.hairCut ? 0.5 : 0 }));
  const cool = who.colors.hairCool ? `diffuseColor.rgb *= 1.0 + ( 0.06 + 1.3 * fWarm ) * ${who.colors.hairCool.toFixed(3)} * vec3( -0.14, -0.05, 0.75 );` : '', key = cool ? '-cool' : '';
  if (who.colors.twists) patch(hair, light, { hair: { ...strand, wound: WOUND }, key: '-twists', vertexHead: 'attribute float _shade;\nvarying float vCord;\n', vertexUv: 'vCord = _shade;', head: 'varying float vCord;', color: 'diffuseColor.rgb *= vCord;' }); // every cord a little lighter or darker than the next, and dark at its root
  else if (!cool && !who.colors.hairFray) patch(hair, light, { hair: strand, color: who.colors.hairCut ? 'diffuseColor.a = max( diffuseColor.a, step( 0.12, vWay.w ) ); /* cut only at the edge: slits in the middle of it looked into an empty shell */' : '' }); // the strands of a fraying lock lie along it, a millimeter apart, and end one by one, each narrower toward its end
  else patch(hair, light, { hair: strand, key: `${key}-fray`, vertexHead: 'attribute float _shade;\nvarying vec3 vLock;\n', vertexUv: 'vLock = vec3( atan( position.x, position.z ) * 0.11, position.y, _shade );', head: 'varying vec3 vLock;', color: `${cool} if ( vLock.z > 0.02 ) { float u = vLock.x / 0.0013 + 0.5 * sin( vLock.y * 60.0 ) , i = floor( u ), r = fract( sin( i * 127.1 ) * 43758.5453 ), e = 0.12 + 0.86 * r; if ( abs( u - i - 0.5 ) > 0.52 * ( 1.0 - smoothstep( e - 0.45, e, vLock.z ) ) ) discard; }` });
  const card = named('haircard', new THREE.MeshPhysicalMaterial({ color: who.colors.haircard, roughness: who.colors.hairRough ?? 0.5, specularIntensity: who.colors.hairShine ?? 1, ior: 1.5, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  patch(card, light, { hair: strand, uniforms: { tStrand: { value: strands } }, vertexHead: 'attribute float _shade;\nvarying vec3 vCard;\n', vertexUv: 'vCard = vec3( uv, _shade );', head: 'varying vec3 vCard; uniform sampler2D tStrand;', color: 'vec4 sc = texture2D( tStrand, vCard.xy ); if ( vCard.z < 0.0 ) { diffuseColor.rgb *= 0.3; diffuseColor.a = - vCard.z; } /* no strands: the shade they throw on the scalp */ else { diffuseColor.rgb *= sc.r * vCard.z * 1.15; diffuseColor.a = sc.a; } if ( diffuseColor.a < 0.02 ) discard;' + cool, key });
  const cloth = named('cloth', new THREE.MeshPhysicalMaterial({ map: clothC, normalMap: clothN, roughnessMap: clothO, roughness: 1, metalness: 0, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(...who.colors.sheen), side: THREE.DoubleSide }));
  // the inside of a sleeve lies in shadow (cuff.ts says where), whatever the cloth
  const dress = (p: Patch) => patch(cloth, light, { ...p, vertexHead: `attribute vec2 _sleeve;\nvarying vec2 vSleeve;\n${p.vertexHead ?? ''}`, vertexUv: `vSleeve = _sleeve; ${p.vertexUv ?? ''}`, head: `varying vec2 vSleeve;\n${p.head ?? ''}`, color: `${p.color ?? ''} diffuseColor.rgb *= 1.0 - 0.94 * clamp( gl_FrontFacing ? vSleeve.x : vSleeve.y, 0.0, 1.0 );` });
  if (who.colors.twill) { // the threads are far finer than the picture of the clothes: a tile laid on in the shape he was measured in, from the front, the side or above. Olive takes all of it, the T-shirt a little; and what lies under collar and flap is darker
    const w = await loadTexture(`${who.dir}twill`, quality, false); textures.push(w);
    dress({ key: '-twill', uniforms: { tTwill: { value: w }, uTwill: { value: 1 / who.colors.twill } }, vertexHead: 'attribute float _shade;\nvarying float vOpen;\nvarying vec3 vAt, vTurn;\n', vertexUv: 'vOpen = _shade; vAt = position; vTurn = normal;',
      head: `varying float vOpen; varying vec3 vAt, vTurn; uniform sampler2D tTwill; uniform float uTwill; float gTwill = 0.0;
float twill() { vec3 k = pow( abs( vTurn ), vec3( 6.0 ) ), p = vAt * uTwill; k /= k.x + k.y + k.z + 1e-5; return dot( k, vec3( texture2D( tTwill, p.zy ).r, texture2D( tTwill, p.xz ).r, texture2D( tTwill, p.xy ).r ) ) - 0.5; }`,
      color: '{ float open = clamp( vOpen, 0.0, 1.0 ), olive = smoothstep( -0.01, 0.03, diffuseColor.g - diffuseColor.b ); gTwill = twill() * mix( 0.35, 1.0, olive ); diffuseColor.rgb *= ( 1.0 + 1.1 * gTwill ) * mix( 0.28, 1.06, smoothstep( 0.0, 0.8, open ) ); }',
      normal: '{ vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), r1 = cross( q1, normal ), r2 = cross( normal, q0 ); float det = dot( q0, r1 ); vec2 d = vec2( dFdx( gTwill ), dFdy( gTwill ) ) * 0.00035; normal = normalize( abs( det ) * normal - sign( det ) * ( d.x * r1 + d.y * r2 ) ); }' });
  }
  // threads: laid on from three sides in the shape he was built in, so they go with the cloth and know no seams of the picture; their own size, 5 cm to a tile. T-shirt, buttons and trousers are not that blue
  else if (who.colors.denim) { const w = await loadTexture('weave', quality, false); textures.push(w); dress({ key: '-denim', uniforms: { tWeave: { value: w }, uDenim: { value: who.colors.denim } }, vertexHead: 'varying vec3 vBind, vBindN;\n', vertexUv: 'vBind = position / 0.05; vBindN = normal;', head: 'varying vec3 vBind, vBindN; uniform sampler2D tWeave; uniform float uDenim;', color: '{ vec3 w = pow( abs( normalize( vBindN ) ), vec3( 5.0 ) ); w /= w.x + w.y + w.z; float t = texture2D( tWeave, vBind.zy ).r * w.x + texture2D( tWeave, vBind.xz ).r * w.y + texture2D( tWeave, vBind.xy ).r * w.z, l = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), b = smoothstep( 0.12, 0.3, ( diffuseColor.b - diffuseColor.r ) / max( l, 0.02 ) ) * smoothstep( 0.03, 0.09, l ); t = ( t - 0.502 ) * uDenim * b; diffuseColor.rgb = max( vec3( 0.0 ), diffuseColor.rgb * ( 1.0 + 2.0 * t ) + l * max( t, 0.0 ) * vec3( 0.5, 0.42, 0.2 ) ); }' }); }
  else if (who.colors.weave) dress({ key: '-weave', uniforms: { tWeave: { value: tex('weave') }, uWeave: { value: 1 / who.colors.weave } }, ...WEAVE });
  else dress({});
  const band = named('neckband', new THREE.MeshPhysicalMaterial({ color: who.colors.neckband, roughness: 0.95, sheen: 0.3, sheenColor: new THREE.Color(0.4, 0.4, 0.42), side: THREE.DoubleSide }));
  patch(band, light, { vertexHead: 'varying vec2 vRib;\n', vertexUv: 'vRib = uv;', head: 'varying vec2 vRib;', color: '{ float r = 0.5 + 0.5 * cos( vRib.x * 20.0 ), h = fract( sin( dot( floor( vRib * vec2( 40.0, 30.0 ) ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); diffuseColor.rgb *= 0.8 + 0.2 * r * ( 1.0 - fwidth( vRib.x * 3.0 ) ) + 0.1 * ( h - 0.5 ); }' });
  if (who.colors.twists) for (const t of [hairC, hairN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; }
  const gold = named('gold', new THREE.MeshPhysicalMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28, side: THREE.DoubleSide }));
  const byName: Record<string, THREE.Material> = { gold, neckband: band, skin, hands, mouth, gum, teeth, tongue, eye: ball, cornea, wet, lash, lidshade: shade, hair, haircard: card, cloth, legs: cloth };
  return { byName, expr: e, light, sway, textures };
}

/** Threads of a woven shirt and ribs of a knitted top, by where the cloth lies on the resting person: the picture of the clothes is far too coarse for either. weave: r tone, g height; both fade out before they could shimmer. */
const WEAVE: Patch = {
  vertexHead: 'varying vec3 vRest, vRestN;\n', vertexUv: 'vRest = position; vRestN = normal;',
  head: /* glsl */ `varying vec3 vRest, vRestN; uniform sampler2D tWeave; uniform float uWeave; float gBump = 0.0;
vec3 bumped( vec3 n, float h ) { vec3 p = -vViewPosition, x = dFdx( p ), y = dFdy( p ), a = cross( y, n ), b = cross( n, x ); float d = dot( x, a ); vec3 g = sign( d ) * ( dFdx( h ) * a + dFdy( h ) * b ); return normalize( abs( d ) * n - g ); }`,
  color: /* glsl */ `{ vec3 w = pow( abs( vRestN ), vec3( 6.0 ) ); w /= w.x + w.y + w.z; vec3 c = diffuseColor.rgb; float shirt = smoothstep( 1.9, 2.6, c.r / ( c.g + 0.004 ) ) * smoothstep( 0.03, 0.08, c.r ), knit = smoothstep( 0.18, 0.3, c.b ) * ( 1.0 - shirt );
    vec4 t = texture2D( tWeave, vRest.zy * uWeave ) * w.x + texture2D( tWeave, vRest.xz * uWeave ) * w.y + texture2D( tWeave, vRest.xy * uWeave ) * w.z; float fine = 1.0 - smoothstep( 0.0003, 0.0011, length( fwidth( vRest ) ) );
    float u = vRest.x * 380.0, soft = 1.0 - smoothstep( 0.25, 0.6, fwidth( u ) ), rib = abs( sin( u * 3.14159 ) );
    diffuseColor.rgb *= mix( 1.0, t.r * 2.0, shirt * 0.75 ) * mix( 1.0, 0.76 + 0.30 * sqrt( rib ), knit * soft ); gBump = shirt * fine * t.g * 0.0001 + knit * soft * rib * 0.0004; }`,
  normal: 'normal = bumped( normal, gBump );',
};

export async function handMaterials(quality: Quality): Promise<{ byName: Record<string, THREE.Material>; light: FaceLight; textures: THREE.Texture[] }> {
  const textures = await Promise.all((['myhand_color', 'myhand_normal', 'myhand_orm', 'knit'] as const).map((n) => loadTexture(n, quality, n === 'myhand_color')));
  const [color, normal, orm, knit] = textures as [THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture], light = new FaceLight();
  light.key.intensity = 0.25; light.rim.intensity = 0.1; light.key.dir.set(0.1, 1, -0.3).normalize();
  const skin = new THREE.MeshPhysicalMaterial({ map: color, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: orm, roughness: 0.95, metalness: 0, ior: 1.42 }); skin.name = 'myhand';
  patch(skin, light, { skin: true, uniforms: { uBleed: { value: 0.85 } }, normal: 'gSoft = nonPerturbedNormal;' });
  // deep navy sweatshirt, a little faded on the raised stitches
  const sleeve = new THREE.MeshPhysicalMaterial({ color: 0x1b2438, normalMap: knit, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.92, sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.16, 0.2, 0.32), side: THREE.DoubleSide }); sleeve.name = 'sleeve';
  patch(sleeve, light, { color: 'diffuseColor.rgb *= 0.55 + 0.6 * texture2D( normalMap, vNormalMapUv ).a;' });
  return { byName: { myhand: skin, sleeve }, light, textures };
}
