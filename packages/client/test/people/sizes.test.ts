import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sizeFor } from '../../src/people/materials.ts';
test('a phone gets the halved pictures, a large screen the finest, and every file is there', () => {
  const phone = { width: 475, height: 605 }, pc = { width: 2560, height: 1440 };
  expect(sizeFor('vera/head_color', 'high', phone)).toBe('low'); expect(sizeFor('vera/head_normal', 'high', phone)).toBe('mid'); expect(sizeFor('eye', 'high', phone)).toBe('high'); expect(sizeFor('vera/head_color', 'high', pc)).toBe('high'); expect(sizeFor('head_normal', 'low', phone)).toBe('low');
  for (const d of ['', 'vera/', 'milo/']) for (const n of ['head_color', 'head_normal', 'head_orm', 'hair_color', 'cloth_color', 'cloth_normal', 'hands_color']) for (const s of [phone, pc]) { const f = `${d}${n}_${sizeFor(d + n, 'high', s)}.webp`; expect(existsSync(new URL(`../../public/textures/people/${f}`, import.meta.url)), f).toBe(true); }
});
