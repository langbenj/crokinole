/** The parts of film.ts that need no browser: reading the manifest, sizes, which way a figure faces, who may decode. */
import type { Cue } from './gags.ts';

type V3 = [number, number, number];
export interface FilmLight {
  /** Times the light, as an opening of the lens: 1 = the clip as it was filmed. */
  exposure: number; tint: V3;
  /** Screen value (0..1) of the clip that counts as black: a dim clip made lighter would otherwise get grey trousers. And how much of its colour stays, 1 = all. */
  black: number; saturation: number;
  /** Contact shadow on the floor: strength 0..1 and its size, metres. */
  shadow: number; shadowSize: [number, number];
  /** What the matte leaves at the edge: values below `choke[0]` are gone, above `choke[1]` solid. */
  choke: [number, number];
  /** Colour of the old background (sRGB 0..1) and how much of it to take out of half-clear edges; green: how much green to take out everywhere. */
  key: V3; unmix: number; green: number;
}
export interface FilmClip { src: string }
export interface FilmGag extends FilmClip { id: string; weight: number; cues: Cue[]; rare: boolean; /** Only when something at the board calls for it. */ answer: boolean; /** May cut in at any moment, instead of waiting until the idle clip comes round to its first pose. */ anywhere: boolean; /** Something has fallen by its end: the last picture stays for good. */ stay: boolean }
export interface FilmSpec {
  id: string; pos: V3; size: [number, number];
  /** Row of the floor (or seat), 0 = top of the picture .. 1 = bottom, and the column over `pos`. Pixel rows are divided by `px[1]`. */
  floor: number; column: number;
  /** Which way the plane faces at rest (null = the player's chair), how far it may turn after his head and how eagerly. */
  /** Metres below the picture down to the floor, for a clip that was cut above the feet: its last row runs on downward and into the dark. */
  extend: number;
  /** Which parts of that row do so, as [from, to, how far 0..1] across the picture: legs, but not a shelf between them. None = all. At most eight. */
  legs: V3[];
  yaw: number | null; turn: number; follow: number;
  /** It moves along x by so many metres in so many seconds, bobbing on water; then a pause, and back the other way. */
  glide: { by: number; seconds: number; pause: number; bob: number } | null;
  idle: string[]; gags: FilmGag[]; poster: string | null; light: FilmLight; order: number;
  replaces: string[]; hides: string[]; mutes: string[];
}

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const strs = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []);
const nums = <T extends number[]>(v: unknown, d: T): T => (Array.isArray(v) && v.length === d.length && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? (v as T) : d);
const CUES = ['twenty', 'miss', 'win'] as const;

/** Reads a manifest. An actor with a mistake in it is left out (with a word in the console), so its 3D person stays. */
export function readManifest(json: unknown, floor: number): FilmSpec[] {
  const list = (json as { actors?: unknown } | null)?.actors; if (!Array.isArray(list)) return [];
  const out: FilmSpec[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object' || raw['off'] === true) continue;
    const id = str(raw['id']), idle = strs(raw['idle']), size = nums(raw['size'], [0, 0] as [number, number]), p = nums(raw['pos'], [NaN, NaN, NaN] as V3), flat = nums(raw['pos'], [NaN, NaN] as [number, number]);
    const pos: V3 | null = Number.isFinite(p[0]) ? p : Number.isFinite(flat[0]) ? [flat[0], floor, flat[1]] : null; // two numbers: x and z, on the floor
    if (!id || (!idle.length && !str(raw['poster'])) /* a still alone is furniture */ || !pos || size[0] <= 0 || size[1] <= 0 || out.some((o) => o.id === id)) { console.warn('films: this actor is not complete', raw); continue; }
    const row = num(raw['floorRow'], 1), px = nums(raw['px'], [0, 0] as [number, number]); if (row > 1 && !px[1]) { console.warn('films: floorRow in pixels needs px', id); continue; }
    const l = (raw['light'] ?? {}) as Record<string, unknown>;
    out.push({
      id, pos, size, floor: Math.min(1, Math.max(0, row > 1 ? row / px[1] : row)), column: num(raw['column'], 0.5), extend: Math.max(0, num(raw['extend'], 0)), legs: (Array.isArray(raw['legs']) ? raw['legs'] : []).map((q) => nums(q, [0, 0, 0] as V3)).slice(0, 8),
      yaw: typeof raw['yaw'] === 'number' ? raw['yaw'] : null, turn: num(raw['turn'], 0.3), follow: num(raw['follow'], 0.6),
      glide: ((g) => (g && num(g['by'], 0) ? { by: num(g['by'], 0), seconds: Math.max(1, num(g['seconds'], 60)), pause: num(g['pause'], 30), bob: num(g['bob'], 0) } : null))(raw['glide'] as Record<string, unknown> | undefined),
      idle, poster: str(raw['poster']), order: num(raw['order'], 0), replaces: strs(raw['replaces']), hides: strs(raw['hides']), mutes: strs(raw['mutes']),
      gags: (Array.isArray(raw['gags']) ? (raw['gags'] as Record<string, unknown>[]) : []).flatMap((g) => { const src = str(g?.['src']); return src ? [{ src, id: str(g['id']) ?? src.replace(/^.*\/|\.\w+$/g, ''), weight: Math.max(0, num(g['weight'], 1)), cues: strs(g['cues']).filter((c): c is Cue => (CUES as readonly string[]).includes(c)), rare: g['rare'] === true, answer: g['answer'] === true, anywhere: g['anywhere'] === true, stay: g['stay'] === true }] : []; }),
      light: { exposure: num(l['exposure'], 1), tint: nums(l['tint'], [1, 1, 1] as V3), black: Math.min(0.5, Math.max(0, num(l['black'], 0))), saturation: num(l['saturation'], 1), shadow: num(l['shadow'], 0.5), shadowSize: nums(l['shadowSize'], [size[0] * 0.8, 0.6] as [number, number]), choke: nums(l['choke'], [0.08, 0.94] as [number, number]), key: nums(l['key'], [0, 0, 0] as V3), unmix: num(l['unmix'], 0), green: num(l['green'], 0) },
    });
  }
  return out;
}

/** The half of the room somebody stands in, as gags name it. */
export const sideOf = (z: number): -1 | 1 => (z < 0 ? -1 : 1);

/** Angle of the plane about its upright axis: toward the eye, but only some of the way and never far. +z = 0. */
export function facing(s: Pick<FilmSpec, 'pos' | 'yaw' | 'turn' | 'follow'>, eye: { x: number; z: number }): number {
  const [x, , z] = s.pos, rest = s.yaw ?? Math.atan2(-x, (z < 0 ? 1.1 : -1.1) - z), to = Math.atan2(eye.x - x, eye.z - z), TAU = Math.PI * 2;
  let d = (to - rest) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  return rest + Math.max(-s.turn, Math.min(s.turn, d * s.follow));
}

/** Names under which gags speak of a 3D person: 'actor-../../hall/hall-caretaker' is 'caretaker' in their `uses`. */
export function callNames(object: string): string[] { const n = object.replace(/^actor-/, '').replace(/^.*\//, ''); return [...new Set([n, n.replace(/^(hall|lake|street)-/, '')])]; }

/**
 * Who may decode: a phone has only a few video decoders. First come those who play a gag, then those who play already (no needless
 * switching), then as the manifest lists them. Everybody else holds his last picture, or shows his still.
 */
export function shareDecoders(list: readonly { wants: boolean; gag: boolean; plays: boolean }[], max: number): boolean[] {
  const rank = list.map((a, i) => ({ i, r: !a.wants ? 9 : a.gag ? 0 : a.plays ? 1 : 2 })).filter((a) => a.r < 9).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, Math.max(0, max)), out = list.map(() => false);
  for (const a of rank) out[a.i] = true; return out;
}

/** Clips started so far: the speed readout tells whether a stop came with one. */
export const filmStarts = { n: 0 };
/** Of those who may play, only one that is not playing yet starts at a time, and only when it is time for one. The one whose last turn is longest ago goes first, so one that cannot start holds nobody up. */
export function oneByOne(plays: readonly boolean[], may: readonly boolean[], turn: readonly number[], time: boolean): boolean[] {
  let who = -1; may.forEach((m, i) => { if (m && !plays[i] && (who < 0 || turn[i]! < turn[who]!)) who = i; }); return may.map((m, i) => m && (plays[i]! || (time && i === who)));
}

/** How many videos may run at once, 0 = stills only. */
export function decoders(o: { low: boolean; touch: boolean; memory?: number; cores?: number; saveData?: boolean }): number {
  if (o.saveData) return 0;
  const weak = (o.memory ?? 8) <= 3 || (o.cores ?? 8) <= 4; // iPhones tell nothing about memory and always count as able
  if (o.low) return o.touch && weak ? 0 : 2;
  return o.touch ? 3 : 4;
}

/** The game's tone curve backwards for one value (three's ACES fit), so that a clip comes out of it as it went in. */
export function unfit(y: number): number { y = Math.min(0.95, Math.max(0, y)); const a = 1 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -0.000090537 - 0.238081 * y; return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); }
