import * as THREE from 'three';
import { expect, test } from 'vitest';
import { halves } from '../src/people/load.ts';

test('every point of a lash knows which way to widen: across the hair, and its partner the other way', () => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 2, 0, 0, 0, 1, 1, 1, 1, 1, 0.5, 2, 2]), 3)); halves(g);
  expect(Array.from(g.getAttribute('_half').array)).toEqual([-1, 0, 0, 1, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0, 0, 0]);
});
