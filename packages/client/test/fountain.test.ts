import * as THREE from 'three';
import { expect, test } from 'vitest';
import { BOARD } from '../src/game/core.ts';
import { FOUNTAIN, Fountain, ringAt } from '../src/game/fountain.ts';
import { GLOW, TwentyGlow } from '../src/game/twenty.ts';

test('the fountain plays once and is gone, on phones with fewer sparks', () => {
  const f = new Fountain({ value: 1 }), sparks = f.root.children.map((o) => (o as THREE.Mesh).geometry).find((g): g is THREE.InstancedBufferGeometry => g instanceof THREE.InstancedBufferGeometry)!; expect(f.root.visible).toBe(false); f.update(1); expect(f.root.visible).toBe(false);
  f.start(); expect(f.root.visible).toBe(true); f.update(0.5); const all = sparks.instanceCount; f.update(0.1, true); expect(sparks.instanceCount).toBeLessThan(all); let t = 0.6; while (f.on && t < 9) { f.update(1 / 60); t += 1 / 60; } expect(t).toBeCloseTo(FOUNTAIN.end, 1); expect(f.root.visible).toBe(false);
  f.start(); f.update(0.3); f.start(); f.update(0.1); expect(f.on).toBe(true); f.stop(); expect(f.root.visible).toBe(false); f.dispose();
});
test('the ring runs from the hole to the rail, and every spark is out before the end', () => {
  expect(ringAt(0)).toBeCloseTo(BOARD.holeR, 6); expect(ringAt(FOUNTAIN.rail)).toBeCloseTo(BOARD.surfaceR + BOARD.ditchWidth, 6); let r = 0; for (let t = 0; t < 1; t += 0.02) { expect(ringAt(t)).toBeGreaterThanOrEqual(r); r = ringAt(t); }
  const f = new Fountain({ value: 1 }), life = (f.root.children[3] as THREE.Mesh).geometry.getAttribute('life'); for (let i = 0; i < life.count; i++) expect(life.getX(i) + life.getY(i)).toBeLessThan(FOUNTAIN.end); f.dispose();
});
test('no lamp is added: one more would make the whole room be built again', () => { const f = new Fountain({ value: 1 }); f.root.traverse((o) => expect((o as THREE.Light).isLight).toBeFalsy()); f.dispose(); });
test('under the fountain the hole glows as long as the sparks fly', () => { const g = new TwentyGlow(), on = (long: boolean) => { g.start(long); let n = 0; for (let i = 0; i < 300; i++) if (g.update(1 / 60) > 0) n++; return n / 60; }; expect(on(true)).toBeCloseTo(GLOW.long.end, 1); expect(on(false)).toBeLessThan(1); });
