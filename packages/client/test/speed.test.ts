import { expect, test } from 'vitest';
import { numbers, wanted } from '../src/game/speed.ts';
test('says how many pictures a second, the slowest, and how many were late', () => {
  const n = numbers([...Array(98).fill(16), 50, 50]); expect(n.fps).toBeCloseTo(1000 * 100 / (98 * 16 + 100), 6); expect(n.worst).toBe(50); expect(n.late).toBe(2); expect(numbers([]).fps).toBe(0);
});
test('only when asked for', () => { expect(wanted('?speed')).toBe(true); expect(wanted('?room=AB&speed=1')).toBe(true); expect(wanted('?speedy')).toBe(false); expect(wanted('')).toBe(false); });
