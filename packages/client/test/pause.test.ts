import { expect, test, vi } from 'vitest';
import type { ServerMsg } from '../src/game/core.ts';
import { Practice } from '../src/practice.ts';

test('while the game is paused the computer does nothing at all, and goes on afterwards', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); vi.spyOn(Math, 'random').mockReturnValue(0.9); // the computer begins
  const got: ServerMsg[] = [], p = new Practice('easy', (m) => got.push(m), { name: 'a', skin: 'maple', env: 'bar', who: 'ray' }); p.start(); await vi.advanceTimersByTimeAsync(900);
  p.pause(true); await vi.advanceTimersByTimeAsync(100); const n = got.length; await vi.advanceTimersByTimeAsync(60_000); expect(got.length).toBe(n);
  p.pause(false); await vi.advanceTimersByTimeAsync(20_000); expect(got.some((m) => m.t === 'shot')).toBe(true); p.leave(); vi.useRealTimers(); vi.restoreAllMocks();
});
