/**
 * Three works out the place of every object anew for every picture, furniture included. Here an object whose position, turn, size and parent are as they were is passed over,
 * and so is all under it that stands still too. On a phone that was a tenth of our own work. Import once, before the first picture.
 */
import * as THREE from 'three';

type Kept = THREE.Object3D & { __at?: Float64Array; __in?: THREE.Object3D | null };
const full = THREE.Object3D.prototype.updateMatrix;
THREE.Object3D.prototype.updateMatrix = function (this: Kept) {
  const p = this.position, q = this.quaternion, s = this.scale, a = this.__at;
  if (a && this.__in === this.parent && a[0] === p.x && a[1] === p.y && a[2] === p.z && a[3] === q.x && a[4] === q.y && a[5] === q.z && a[6] === q.w && a[7] === s.x && a[8] === s.y && a[9] === s.z && a[10] === this.matrix.elements[0] && a[11] === this.matrix.elements[12] && a[12] === this.matrix.elements[6]) return;
  full.call(this); const b = (this.__at ??= new Float64Array(13)), e = this.matrix.elements; b[0] = p.x; b[1] = p.y; b[2] = p.z; b[3] = q.x; b[4] = q.y; b[5] = q.z; b[6] = q.w; b[7] = s.x; b[8] = s.y; b[9] = s.z; b[10] = e[0]!; b[11] = e[12]!; b[12] = e[6]!; this.__in = this.parent; // the last three: somebody may have written the matrix himself
};
