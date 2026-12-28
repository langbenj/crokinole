/** Which bone of a loaded skeleton plays which part. Animation code only ever uses the part names on the left. */
const S = ['l', 'r'] as const;
export type Side = (typeof S)[number];
export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
export type BoneMap = Record<string, string | undefined>;

/** Parts that must exist; everything else is optional and is skipped when a mesh lacks it. */
export const REQUIRED = ['pelvis', 'spine1', 'neck', 'head', ...S.flatMap((s) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, `thigh_${s}`, `calf_${s}`, `foot_${s}`])];

const digits = (f: (part: string, i: number, s: Side) => string): BoneMap => {
  const m: BoneMap = {};
  for (const s of S) for (const d of ['thumb', ...FINGERS]) for (let i = 1; i <= 4; i++) m[`${d}${i}_${s}`] = f(d, i, s);
  return m;
};
/** The rig built by tools/blender/people (Unreal-style names plus twist, eye and fingertip bones). */
export const CROK_MAP: BoneMap = {
  pelvis: 'pelvis', spine1: 'spine_01', spine2: 'spine_02', spine3: 'spine_03', neck: 'neck_01', head: 'head', eye_l: 'eye_l', eye_r: 'eye_r',
  ...Object.fromEntries(S.flatMap((s) => ['clavicle', 'upperarm', 'upperarm_twist', 'lowerarm', 'lowerarm_twist', 'hand', 'thigh', 'calf', 'foot', 'ball'].map((b) => [`${b}_${s}`, `${b}_${s}`]))),
  ...digits((d, i, s) => `${d}_0${i}_${s}`),
};
const big = (s: Side) => (s === 'l' ? 'Left' : 'Right');
/** Mixamo-style names, as auto-rigging services write them (with or without the "mixamorig:" prefix). */
export const MIXAMO_MAP: BoneMap = {
  pelvis: 'Hips', spine1: 'Spine', spine2: 'Spine1', spine3: 'Spine2', neck: 'Neck', head: 'Head', eye_l: 'LeftEye', eye_r: 'RightEye',
  ...Object.fromEntries(S.flatMap((s) => Object.entries({ clavicle: 'Shoulder', upperarm: 'Arm', lowerarm: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', ball: 'ToeBase' }).map(([k, v]) => [`${k}_${s}`, big(s) + v]))),
  ...digits((d, i, s) => `${big(s)}Hand${d[0]!.toUpperCase()}${d.slice(1)}${i}`),
};
const plain = (n: string) => n.replace(/^mixamorig\d*[:_]?/i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

/** Picks the preset that names the most bones of this skeleton. `own` overrides single parts. */
export function resolveMap(names: string[], own: BoneMap = {}): { map: Record<string, string>; missing: string[] } {
  const have = new Map(names.map((n) => [plain(n), n]));
  const tries = [CROK_MAP, MIXAMO_MAP].map((m) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries({ ...m, ...own })) { const hit = v && have.get(plain(v)); if (hit) out[k] = hit; }
    return out;
  });
  const map = tries.sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0]!;
  return { map, missing: REQUIRED.filter((r) => !map[r]) };
}
