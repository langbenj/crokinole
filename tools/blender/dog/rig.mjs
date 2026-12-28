// node rig.mjs <mesh.glb> <out.glb>: gives the Rottweiler (Higgsfield image-to-3D) a skeleton with smooth weights.
// Joints rest with identity rotation, front = +z, floor at y = 0, real size. Posed by packages/client/src/people/dog.ts.
import { createRequire } from 'module';
const req = createRequire((process.env.CROK_NODE ?? '/tmp/crok-rooms-b/gt') + '/x.js'); const imp = (n) => import(req.resolve(n));
const { NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'); const F = await imp('@gltf-transform/functions');
const [src, out] = process.argv.slice(2), SC = 0.47, OX = -0.15, OZ = 0.05;
const J = { base: [null, 0, -.85, 0], root: ['base', .10, -.55, -.32], spine: ['root', 0, -.25, -.02], chest: ['spine', -.15, .02, .24], neck: ['chest', -.27, .24, .38], head: ['neck', -.29, .53, .42], earL: ['head', -.09, .74, .46], earR: ['head', -.49, .74, .46], tail1: ['base', .20, -.72, -.48], tail2: ['tail1', .42, -.78, -.56], pawL: ['base', -.11, -.8, .66], pawR: ['base', -.55, -.8, .45] };
const names = Object.keys(J), S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), root = doc.getRoot(); await doc.transform(F.flatten(), F.dedup());
const prim = root.listMeshes()[0].listPrimitives()[0], node = root.listNodes().find((n) => n.getMesh()), M = node.getWorldMatrix(), P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), n = P.getCount(), p = [0, 0, 0], pos = [], nor = [];
for (let i = 0; i < n; i++) { P.getElement(i, p); pos.push([0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k])); N.getElement(i, p); const v = [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2]), l = Math.hypot(...v) || 1; nor.push(v.map((x) => x / l)); }
const miny = Math.min(...pos.map((q) => q[1]));
const W = pos.map(([x, y, z]) => {
  const w = Object.fromEntries(names.map((k) => [k, 0])), d = (z - .46) * .447 + (y - .39) * .894; // over (+) or under the collar
  const tail = y < -.55 && (z < -.40) ? S(.10, .34, x) * S(-.40, -.52, z) : 0, t2 = S(.34, .5, x);
  const still = Math.max(1 - S(-.72, -.30, y), z > .28 ? 1 - S(-.45, -.08, y) : 0);
  let left = 1; const take = (k, v) => { w[k] += left * v; left *= 1 - v; };
  take('tail2', tail * t2); take('tail1', tail); const muzzle = S(.60, .74, z) * S(.22, .34, y); take('head', Math.max(S(.03, .20, d), muzzle)); take('neck', S(-.26, .0, d)); take('base', still); take('chest', S(-.62, -.30, d)); take('spine', S(-.60, -.12, y)); take('root', 1);
  const e = S(.50, .56, y) * S(.26, .34, z) * (1 - S(.60, .68, z)), eL = e * S(-.115, -.045, x), eR = e * S(-.465, -.53, x); for (const [k, v] of [['earL', eL], ['earR', eR]]) { const h = w.head * v; w[k] += h; w.head -= h; }
  return names.map((k) => w[k]);
});
const key = pos.map((q) => q.map((x) => Math.round(x * 5000)).join()), id = new Map(), rep = key.map((k) => { if (!id.has(k)) id.set(k, id.size); return id.get(k); }), m = id.size;
let U = Array.from({ length: m }); rep.forEach((r, i) => { U[r] ??= W[i]; }); const adj = Array.from({ length: m }, () => new Set()), I = prim.getIndices(); for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map((k) => rep[I.getScalar(i + k)]); for (const a of t) for (const b of t) if (a !== b) adj[a].add(b); }
for (let it = 0; it < 6; it++) U = U.map((u, i) => { const o = u.slice(); let c = 1; for (const j of adj[i]) { c++; for (let k = 0; k < o.length; k++) o[k] += U[j][k]; } return o.map((x) => x / c); });
const real = ([x, y, z]) => [(x - OX) * SC, (y - miny) * SC, (z - OZ) * SC], ja = new Uint16Array(n * 4), wa = new Float32Array(n * 4), pa = new Float32Array(n * 3), na = new Float32Array(n * 3);
for (let i = 0; i < n; i++) { const o = U[rep[i]].map((x, k) => [x, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = o.reduce((t, x) => t + x[0], 0); o.forEach(([x, k], j) => { ja[i * 4 + j] = x > 0 ? k : 0; wa[i * 4 + j] = x / s; }); pa.set(real(pos[i]), i * 3); na.set(nor[i], i * 3); }
const buf = root.listBuffers()[0], acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
prim.setAttribute('POSITION', acc('VEC3', pa)).setAttribute('NORMAL', acc('VEC3', na)).setAttribute('JOINTS_0', acc('VEC4', ja)).setAttribute('WEIGHTS_0', acc('VEC4', wa)); if (prim.getAttribute('TANGENT')) prim.setAttribute('TANGENT', null);
node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).setName('rottweiler');
const Q = names.map((k) => (k === 'base' ? [0, 0, 0] : real(J[k].slice(1)))), bones = names.map((k) => doc.createNode(k)), skin = doc.createSkin('rottweiler'), ib = new Float32Array(names.length * 16);
names.forEach((k, i) => { const pr = names.indexOf(J[k][0]); bones[i].setTranslation(Q[i].map((x, j) => x - (pr >= 0 ? Q[pr][j] : 0))); if (pr >= 0) bones[pr].addChild(bones[i]); skin.addJoint(bones[i]); ib.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -Q[i][0], -Q[i][1], -Q[i][2], 1], i * 16); });
skin.setInverseBindMatrices(acc('MAT4', ib)).setSkeleton(bones[0]); const scene = root.listScenes()[0]; for (const c of scene.listChildren()) scene.removeChild(c); scene.addChild(bones[0]).addChild(node); node.setSkin(skin);
// the line a hand follows: over the skull and down the back of the neck
const line = []; for (const z of [.64, .56, .48, .40, .32, .24, .16, .06]) { let y = -9; pos.forEach((q) => { if (Math.abs(q[0] + .285 - Math.max(0, .24 - z) * .35) < .05 && Math.abs(q[2] - z) < .03) y = Math.max(y, q[1]); }); line.push([-.285 + Math.max(0, .24 - z) * .35, y, z]); }
const LINE = line.map((q, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz), joint = (q[2] - .46) * .447 + (q[1] - .39) * .894 > .1 ? 'head' : q[2] > .14 ? 'neck' : 'chest', at = real(q).map((x, k) => +(x - Q[names.indexOf(joint)][k]).toFixed(4)); return { joint, at, up: [0, +(-dz / l).toFixed(3), +(dy / l).toFixed(3)] }; });
scene.setExtras({ line: LINE }); console.log(JSON.stringify(LINE)); for (const mt of root.listMaterials()) mt.setMetallicRoughnessTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setMetallicFactor(0).setRoughnessFactor(.62);
await doc.transform(F.prune({ keepLeaves: true })); await io.write(out, doc); console.log(n, 'verts', names.length, 'joints');
