/**
 * Three puts the matrix of every object together anew for every picture, furniture included. Here an object whose position, turn and size are as they were keeps the one it has.
 * It is still reported as new, as three does it: updateWorldMatrix() clears that mark on a parent without telling the children, and once the start screen's words and tiles stayed behind for it.
 */
import * as THREE from 'three';

type Kept = THREE.Object3D & { pivot: THREE.Vector3 | null; __at?: Float64Array };
const full = THREE.Object3D.prototype.updateMatrix;
THREE.Object3D.prototype.updateMatrix = function (this: Kept) {
  const p = this.position, q = this.quaternion, s = this.scale, a = this.__at;
  if (a && this.pivot === null && a[0] === p.x && a[1] === p.y && a[2] === p.z && a[3] === q.x && a[4] === q.y && a[5] === q.z && a[6] === q.w && a[7] === s.x && a[8] === s.y && a[9] === s.z && a[10] === this.matrix.elements[0] && a[11] === this.matrix.elements[12] && a[12] === this.matrix.elements[6]) { this.matrixWorldNeedsUpdate = true; return; }
  full.call(this); const b = (this.__at ??= new Float64Array(13)), e = this.matrix.elements; b[0] = p.x; b[1] = p.y; b[2] = p.z; b[3] = q.x; b[4] = q.y; b[5] = q.z; b[6] = q.w; b[7] = s.x; b[8] = s.y; b[9] = s.z; b[10] = e[0]!; b[11] = e[12]!; b[12] = e[6]!; // the last three: somebody may have written the matrix himself
};
