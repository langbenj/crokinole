import { expect, test } from 'vitest';
import * as THREE from 'three';
import '../src/game/standing.ts';
const X = (o: THREE.Object3D) => o.matrixWorld.elements[12];
test('what moves, or stands in what moves, is followed; what stands still costs nothing', () => {
  const s = new THREE.Scene(), a = new THREE.Group(), b = new THREE.Mesh(), c = new THREE.Group(); s.add(a, c); a.add(b); a.position.x = 1; b.position.x = 2; s.updateMatrixWorld(); expect(X(b)).toBe(3);
  a.position.x = 5; s.updateMatrixWorld(); expect(X(b)).toBe(7); b.position.x = 1; s.updateMatrixWorld(); expect(X(b)).toBe(6); b.rotation.y = 1; s.updateMatrixWorld(); expect(b.matrixWorld.elements[0]).toBeCloseTo(Math.cos(1)); b.scale.setScalar(2); s.updateMatrixWorld(); expect(b.matrixWorld.elements[5]).toBe(2);
  c.position.x = 10; s.updateMatrixWorld(); c.add(b); s.updateMatrixWorld(); expect(X(b)).toBe(11); // a new parent that stands still
  let n = 0; const m = THREE.Matrix4.prototype.compose; THREE.Matrix4.prototype.compose = function (...q) { n++; return m.apply(this, q); }; s.updateMatrixWorld(); THREE.Matrix4.prototype.compose = m; expect(n).toBe(0);
});
test('a matrix that somebody wrote himself is put right as three would', () => { const a = new THREE.Object3D(); a.position.x = 3; a.updateMatrixWorld(); a.matrix.makeTranslation(9, 0, 0); a.updateMatrixWorld(); expect(X(a)).toBe(3); });
