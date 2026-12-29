import { afterEach, describe, expect, test, vi } from 'vitest';
import { Bank } from '../src/ui/audio/bank.ts';
import { buzz, buzzMs } from '../src/ui/audio/buzz.ts';
import { audio } from '../src/ui/audio/engine.ts';
import { MERGE, SAME, VOICES, Voices } from '../src/ui/audio/voices.ts';
afterEach(() => vi.unstubAllGlobals());

describe('who may sound', () => {
  test('two hits of a kind within a few ms are one, and the harder one is heard', () => {
    const v = new Voices(), a = v.ask('disc', 0.3, 1, 0.2)!; expect(v.ask('disc', 0.2, 1 + MERGE / 2, 0.2)).toBeNull(); expect(v.ask('disc', 0.6, 1 + MERGE / 2, 0.2)).toEqual({ slot: a.slot, cut: 1 }); expect(v.live(1.05)).toBe(1);
    expect(v.ask('peg', 0.1, 1, 0.2)!.slot).not.toBe(a.slot); expect(v.ask('disc', 0.2, 1.05, 0.2)!.slot).not.toBe(a.slot);
  });
  test('never more than so many of one kind, nor in all', () => {
    const v = new Voices(); for (let i = 0; i < 40; i++) v.ask('disc', 1, 1 + i * 0.015, 5); expect(v.live(1.7)).toBe(SAME);
    for (let i = 0; i < 400; i++) v.ask(`k${i % 9}`, 1, 2 + i * 0.002, 5); expect(v.live(2.9)).toBe(VOICES);
  });
  test('a faint one does not push out a loud one, a loud one takes the faintest place', () => { const v = new Voices(); for (let i = 0; i < SAME; i++) v.ask('disc', i === 2 ? 0.2 : 1, 1 + i * 0.013, 5); expect(v.ask('disc', 0.001, 1.07, 5)).toBeNull(); expect(v.ask('disc', 0.9, 1.07, 5)).toEqual({ slot: 2, cut: 1.07 }); });
  test('a place is free again when its sound is over', () => { const v = new Voices(); for (let i = 0; i < 200; i++) expect(v.ask('disc', 0.1, i * 0.1, 0.09)).not.toBeNull(); });
});

test('rendered ahead: nothing is rendered while playing, and never the same one twice running', () => {
  let made = 0, bytes = 0; const ctx = { sampleRate: 48000, createBuffer: (_c: number, n: number) => { made++; bytes += n * 4; const d = new Float32Array(n); return { duration: n / 48000, getChannelData: () => d }; } } as unknown as BaseAudioContext, b = new Bank(ctx);
  while (b.next()); const all = made; expect(bytes).toBeLessThan(5e6); let was: unknown = null;
  for (const k of ['disc', 'peg', 'rail', 'rim', 'ditch', 'hole', 'flick', 'down', 'tap', 'count'] as const) for (let i = 0; i < 60; i++) { const h = b.pick(k, k === 'disc' ? 1 : i / 12); if (k === 'disc') { expect(h.buffer).not.toBe(was); was = h.buffer; } expect(h.gain * h.peak).toBeLessThan(1.3); }
  expect(made).toBe(all); const f = [0.1, 0.5, 1, 2, 4].map((v) => { const h = b.pick('disc', v); return h.gain * h.peak; }); expect([...f].sort((x, y) => x - y)).toEqual(f);
});

describe('what the hand feels', () => {
  test('very short, a flick by its power', () => { expect(buzzMs('flick', 4)).toBeGreaterThan(buzzMs('flick', 0.5)); for (const k of ['down', 'flick', 'hole']) expect(buzzMs(k, 9)).toBeLessThan(40); expect(buzzMs('disc', 3)).toBe(0); });
  test('nothing breaks where there is no motor, or where it is forbidden', () => { vi.stubGlobal('navigator', {}); expect(() => buzz('flick', 1)).not.toThrow(); vi.stubGlobal('navigator', { vibrate() { throw new Error('no'); } }); expect(() => buzz('flick', 1)).not.toThrow(); vi.stubGlobal('navigator', undefined); expect(() => buzz('flick', 1)).not.toThrow(); });
  test('only his own doing, and never while the effects are off', () => {
    const vibrate = vi.fn(); vi.stubGlobal('navigator', { vibrate }); const e = { kind: 'flick', speed: 1, pan: 0 } as const;
    audio.setLevels(0.7, 0.7, false); audio.sound(e); expect(vibrate).not.toHaveBeenCalled(); audio.sound({ ...e, feel: true }); expect(vibrate).toHaveBeenCalledTimes(1);
    audio.setLevels(0, 0.7, false); audio.sound({ ...e, feel: true }); audio.setLevels(0.7, 0.7, true); audio.sound({ ...e, feel: true }); expect(vibrate).toHaveBeenCalledTimes(1);
  });
});
