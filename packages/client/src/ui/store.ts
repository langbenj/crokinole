import { DISC_IDS, ENVIRONMENT_IDS, SKIN_IDS, type DiscId, type EnvironmentId, type SkinId } from '@crok/shared';
import type { Settings } from '../contracts.ts';
import { WHO_IDS } from '../people/who.ts';
import { MUSIC_CURVE, type TrackId } from './audio/engine.ts';

export const SKINS: Record<SkinId, { name: string; note: string; discs: [string, string]; field: string; rail: string; line: string; rose?: boolean }> = {
  maple: { name: 'Maple', note: 'Honey maple in a walnut rail', discs: ['#f1e0c2', '#2a2725'], field: '#d9a862', rail: '#5c3a24', line: '#24231f' },
  walnut: { name: 'Walnut', note: 'Dark walnut with pale lines', discs: ['#f1e8d2', '#b4262a'], field: '#6b4429', rail: '#33211a', line: '#e6c793' },
  pond: { name: 'Pond', note: 'Water trapped under plexiglass', discs: ['#cdbd9c', '#be3431'], field: '#cfdde3', rail: '#7a5c42', line: '#33518f' },
  quilt: { name: 'Quilt', note: 'An eight-point star', discs: ['#e9ddbe', '#2a4a94'], field: '#e2a63f', rail: '#6f6459', line: '#24231f' },
  neon: { name: 'Neon', note: 'For after dark', discs: ['#0b7fb0', '#b01488'], field: '#16171c', rail: '#0b0c10', line: '#3fc4f0' },
  terrazzo: { name: 'Terrazzo', note: 'Speckled stone, terracotta pegs', discs: ['#4d7853', '#b5522d'], field: '#ece7dd', rail: '#c39a66', line: '#b9552f' },
  glass: { name: 'Stained glass', note: 'A leaded rose, lit from below', discs: ['#f4ecd9', '#232126'], field: '#231c1a', rail: '#1d1614', line: '#e6bd66', rose: true },
};
/** The ten sets, and the board's own. */
export const DISC_NAMES: Record<DiscId, string> = { board: 'Made for the board', maple: 'Maple', ebony: 'Ebony and brass', cherry: 'Cherry star', ivory: 'Ivory rings', segment: 'Two woods', paw: 'Paw print', marble: 'Green marble', flower: 'Blue flower', brass: 'Turned brass', glow: 'Glow' };
export const PLACES: Record<EnvironmentId, string> = { bar: 'Corner bar', kitchen: 'Kitchen', cottage: 'Cottage', hall: 'Community hall', cafe: 'Café' };

const KEY = 'crokinole.settings.v1';
/** Tunes for the rounds, as the settings show them. */
export const TRACKS: ReadonlyArray<[TrackId, string]> = [['random', 'A different one each round'], ['swing', 'Corner Table Swing'], ['maple', 'Maple and Rye'], ['pegs', 'Barrelhouse Pegs'], ['accordion', 'Accordion for Two'], ['cool', 'Cool Hand'], ['anthem', 'Tavern Anthem, no singing']];
export interface Saved extends Settings { muted: boolean; music: number; track: TrackId }
const media = (q: string) => { try { return matchMedia(q).matches; } catch { return false; } };
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
export const cleanName = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

export function load(): Saved {
  let s: Partial<Saved> = {};
  try { const p: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (p && typeof p === 'object') s = p as Partial<Saved>; } catch { /* private mode or damaged: defaults */ }
  const weak = media('(pointer: coarse)') && (navigator.hardwareConcurrency ?? 8) <= 4;
  const saved = num((s as { v?: number }).v, 0, 99, 0), volume = num(s.volume, 0, 1, 0.7), music = num(s.music, 0, 1, 0.6);
  return {
    who: oneOf(s.who, WHO_IDS, 'ray'), me: oneOf(s.me, WHO_IDS, 'ray'), disc: oneOf(s.disc, DISC_IDS, 'board'), disc2: oneOf(s.disc2, DISC_IDS, 'board'), name: cleanName(s.name), skin: saved >= 2 || s.skin !== 'maple' ? oneOf(s.skin, SKIN_IDS, 'pond') : 'pond' /* maple was the default until version 2, so an old maple was hardly ever chosen */, env: oneOf(s.env, ENVIRONMENT_IDS, 'bar'),
    // Until version 3 the volume was over everything: the room took its loudness from it, and so did the music on top of its own. Each keeps what was heard.
    volume, ambience: saved >= 3 ? num(s.ambience, 0, 1, 0.7) : volume, clearPieces: bool(s.clearPieces, false), briefHints: bool(s.briefHints, false), muted: bool(s.muted, false), music: saved >= 3 ? music : Math.round(Math.pow(music * volume, 1.6 / MUSIC_CURVE) * 1000) / 1000, track: oneOf(s.track, TRACKS.map(([k]) => k), 'random'), quality: weak ? 'low' : 'high', // the device decides; the scene steps down by itself where it has to
    gags: 'full', pathLine: bool(s.pathLine, false), realFlick: false, control: 'point', // the one way to shoot with a mouse, whatever was chosen before
    sensitivity: 1, leftHanded: bool(s.leftHanded, false), reducedMotion: media('(prefers-reduced-motion: reduce)') /* as the device says */,
  };
}
export function save(s: Saved): void { try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 3 })); } catch { /* not remembered, still works */ } }
