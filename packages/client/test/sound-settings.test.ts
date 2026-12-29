import { afterEach, describe, expect, test, vi } from 'vitest';
import { fxGain, musicGain } from '../src/ui/audio/engine.ts';
import { load, save } from '../src/ui/store.ts';

const kept = new Map<string, string>(), KEY = 'crokinole.settings.v1';
function opened(old: object | null) { kept.clear(); if (old) kept.set(KEY, JSON.stringify(old)); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) }); return load(); }
afterEach(() => vi.unstubAllGlobals());
/** How it was up to version 2: one volume over everything. */
const was = (volume: number, music: number) => ({ effects: volume ** 1.6, room: volume ** 1.6, music: music ** 1.6 * volume ** 1.6 });
const is = (s: { volume: number; ambience: number; music: number }) => ({ effects: fxGain(s.volume), room: fxGain(s.ambience), music: musicGain(s.music) });
const same = (a: ReturnType<typeof was>, b: ReturnType<typeof was>) => { for (const k of ['effects', 'room', 'music'] as const) expect(a[k], k).toBeCloseTo(b[k], 2); };

describe('three loudnesses', () => {
  test('a new player hears what new players heard before', () => { const s = opened(null); expect([s.volume, s.ambience, s.music]).toEqual([0.7, 0.7, 0.6]); same(is(s), was(0.7, 0.6)); });
  test('whatever was chosen before sounds the same, loud or soft', () => { for (const v of [0, 0.2, 0.7, 1]) for (const m of [0, 0.35, 0.6, 1]) for (const ver of [{}, { v: 2, ambience: 0.7 }]) same(is(opened({ volume: v, music: m, ...ver })), was(v, m)); });
  test('it is carried over once, and then left alone', () => { const a = opened({ v: 2, volume: 0.4, music: 0.8 }); save(a); for (let i = 0; i < 3; i++) { const b = load(); expect([b.volume, b.ambience, b.music]).toEqual([a.volume, a.ambience, a.music]); save(b); } });
  test('each is its own from then on, and the mute is remembered beside them', () => { const s = opened({ v: 3, volume: 0, ambience: 0.5, music: 1, muted: true }); expect([s.volume, s.ambience, s.music, s.muted]).toEqual([0, 0.5, 1, true]); });
  test('a board chosen in version 2 is still chosen', () => { expect(opened({ v: 2, skin: 'maple' }).skin).toBe('maple'); expect(opened({ v: 3, skin: 'maple' }).skin).toBe('maple'); expect(opened({ skin: 'maple' }).skin).toBe('pond'); });
});
