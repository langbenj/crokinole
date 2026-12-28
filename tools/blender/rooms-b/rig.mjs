// node rig.mjs <mesh dir> <work dir>: adds a skeleton with smooth weights to the still animal meshes.
// Joints rest with identity rotation, front = +z, feet at y = 0, real size. Posed by packages/client/src/rooms/beast.ts.
import fs from 'fs'; import { createRequire } from 'module';
const req = createRequire((process.env.CROK_NODE ?? '/tmp/crok-rooms-b/gt') + '/x.js'); const imp = (n) => import(req.resolve(n));
const { NodeIO, Accessor } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions'); const F = await imp('@gltf-transform/functions');
const [src, out] = process.argv.slice(2);
// joint: [parent, x, y, z] in the mesh's own units. seg: extra end point for leaf bones. r = radius of influence. box = region where the bone may act.
const S = (l, r) => ({ ...l, ...r });
const A = {
  raccoon: { scale: 0.42, joints: {
    root: [null, 0, .12, -.18], spine: ['root', 0, .16, .08], chest: ['spine', 0, .12, .32], neck: ['chest', .03, .22, .48], head: ['neck', .10, .30, .60], jaw: ['head', .17, .20, .70],
    tail1: ['root', 0, .02, -.42], tail2: ['tail1', 0, -.16, -.58], tail3: ['tail2', 0, -.32, -.74],
    armL: ['chest', .17, .0, .36], foreL: ['armL', .18, -.22, .40], pawL: ['foreL', .18, -.44, .46], armR: ['chest', -.17, .0, .36], foreR: ['armR', -.18, -.22, .40], pawR: ['foreR', -.18, -.44, .46],
    legL: ['root', .17, .0, -.16], shinL: ['legL', .18, -.22, -.14], footL: ['shinL', .18, -.44, -.18], legR: ['root', -.17, .0, -.16], shinR: ['legR', -.18, -.22, -.14], footR: ['shinR', -.18, -.44, -.18] },
    tips: { head: [.30, .22, .84], jaw: [.28, .16, .82], tail3: [0, -.46, -.9], pawL: [.18, -.5, .56], pawR: [-.18, -.5, .56], footL: [.18, -.5, -.06], footR: [-.18, -.5, -.06] },
    rad: { root: .22, spine: .22, chest: .2, neck: .13, head: .15, jaw: .03, tail1: .08, tail2: .08, tail3: .08, armL: .08, armR: .08, foreL: .06, foreR: .06, legL: .09, legR: .09, shinL: .07, shinR: .07 }, legTop: -.10, snap: true },
  goose: { scale: 0.5, joints: {
    root: [null, 0, -.18, .12], tail1: ['root', 0, -.35, -.35], neck1: ['root', 0, .14, .50], neck2: ['neck1', 0, .32, .55], neck3: ['neck2', 0, .50, .55], neck4: ['neck3', 0, .64, .56], head: ['neck4', 0, .78, .58],
    legL: ['root', .16, -.55, .12], footL: ['legL', .16, -.90, .10], legR: ['root', -.16, -.55, .12], footR: ['legR', -.16, -.90, .10] },
    tips: { head: [0, .76, .85], tail1: [0, -.55, -.8], footL: [.17, -.94, .38], footR: [-.17, -.94, .38] },
    rad: { root: .34, tail1: .12, neck1: .14, neck2: .09, neck3: .07, neck4: .07, head: .09, legL: .05, legR: .05, footL: .04, footR: .04 }, legTop: -.52 },
  dog: { scale: 0.44, joints: {
    root: [null, 0, -.48, -.14], spine: ['root', 0, -.18, .04], chest: ['spine', 0, .08, .26], neck: ['chest', 0, .28, .38], head: ['neck', .04, .50, .50], jaw: ['head', .10, .46, .62], earL: ['head', .22, .68, .48], earR: ['head', -.16, .70, .52],
    tail1: ['root', 0, -.70, -.40], tail2: ['tail1', .05, -.74, -.62], armL: ['chest', .18, -.06, .34], foreL: ['armL', .20, -.34, .38], pawL: ['foreL', .20, -.64, .44], armR: ['chest', -.18, -.06, .34], foreR: ['armR', -.20, -.34, .38], pawR: ['foreR', -.20, -.64, .44] },
    tips: { head: [.19, .60, .86], jaw: [.18, .46, .84], earL: [.30, .56, .50], earR: [-.24, .58, .56], tail2: [.12, -.76, -.88], pawL: [.2, -.76, .54], pawR: [-.2, -.76, .54] },
    rad: { root: .30, spine: .26, chest: .22, neck: .17, head: .17, jaw: .03, earL: .05, earR: .05, tail1: .06, tail2: .06, armL: .09, armR: .09, foreL: .07, foreR: .07, pawL: .07, pawR: .07 }, legTop: -.12 },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [name, a] of Object.entries(A)) {
  const doc = await io.read(`${src}/${name}.glb`); const root = doc.getRoot(); await doc.transform(F.flatten(), F.unweld ? F.dedup() : F.dedup());
  const prim = root.listMeshes()[0].listPrimitives()[0]; const node = root.listNodes().find((n) => n.getMesh()); const M = node.getWorldMatrix();
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), n = P.getCount(); const p = [0, 0, 0]; const pos = [];
  for (let i = 0; i < n; i++) { P.getElement(i, p); pos.push([M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]]); }
  const miny = Math.min(...pos.map((q) => q[1]));
  const names = Object.keys(a.joints), J = names.map((k) => a.joints[k].slice(1));
  // snap raccoon feet: find the four paw clusters on the ground
  if (a.snap) for (const [k, sx, sz] of [['pawL', 1, 1], ['pawR', -1, 1], ['footL', 1, -1], ['footR', -1, -1]]) {
    const c = pos.filter((q) => q[1] < miny + .1 && Math.sign(q[0]) === sx && (q[2] > .2 ? 1 : -1) === sz && q[2] > -.42); const m = [0, 1, 2].map((i) => c.reduce((s, q) => s + q[i], 0) / c.length);
    const i = names.indexOf(k); console.log(name, k, m.map((x) => x.toFixed(2)), c.length); J[i] = [m[0], miny + .08, m[2] - .06]; a.tips[k] = [m[0], miny + .02, m[2] + .1];
    const up = names.indexOf(k.replace('paw', 'fore').replace('foot', 'shin')); J[up][0] = m[0]; J[up][2] = m[2] - (sz > 0 ? .10 : -.02);
  }
  const kids = names.map((_, i) => names.findIndex((k, j) => a.joints[k][0] === names[i] && !/^(leg|arm|jaw|ear|tail)/.test(k)));
  const seg = names.map((k, i) => [J[i], a.tips[k] ?? (kids[i] >= 0 ? J[kids[i]] : (() => { const c = names.findIndex((q) => a.joints[q][0] === k); return c >= 0 ? J[c] : J[i]; })())]);
  const limb = names.map((k) => /^(leg|arm|fore|shin|paw|foot)/.test(k)), left = names.map((k) => k.endsWith('L')), front = names.map((k) => /^(arm|fore|paw)/.test(k));
  let W = pos.map((q) => { const w = names.map((k, i) => {
    const [s, e] = seg[i], d = e.map((x, j) => x - s[j]), L = d.reduce((t, x) => t + x * x, 0) || 1e-9; const t = Math.max(0, Math.min(1, d.reduce((u, x, j) => u + x * (q[j] - s[j]), 0) / L));
    const D = Math.hypot(...d.map((x, j) => q[j] - s[j] - x * t)) / (a.rad[k] ?? .06); let v = 1 / (Math.max(D, .35) ** 5);
    if (limb[i]) { if ((q[0] > 0) !== left[i] || (q[2] > .14) !== front[i] && a.snap) v = 0; const g = Math.max(0, Math.min(1, (a.legTop + .08 - q[1]) / .16)); v *= g * (name === 'dog' && !(q[2] > .12) ? 0 : 1); }
    else if (q[1] < a.legTop - .2 && !/tail/.test(k) && name === 'goose') v = 0;
    else if (q[1] < a.legTop - .14 && /spine|chest|root/.test(k) && a.snap && Math.abs(q[0]) > .08) v *= .02;
    else if (name === 'dog' && /spine|chest/.test(k) && q[1] < -.32 && q[2] > .2) v *= .05;
    if (/^ear/.test(k)) v *= q[1] > .54 && (k === 'earL' ? q[0] > .19 : q[0] < -.12) ? 3 : 0;
    if (k === 'jaw') v = 0;
    return v; }); return w; });
  // smooth over the surface (vertices are matched by position, seams included)
  const key = pos.map((q) => q.map((x) => Math.round(x * 5000)).join()), id = new Map(), rep = key.map((k) => { if (!id.has(k)) id.set(k, id.size); return id.get(k); });
  const m = id.size; let U = Array.from({ length: m }, () => null); rep.forEach((r, i) => { const s = W[i].reduce((x, y) => x + y, 0) || 1; U[r] ??= W[i].map((x) => x / s); });
  const adj = Array.from({ length: m }, () => new Set()), I = prim.getIndices(); for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map((k) => rep[I.getScalar(i + k)]); for (const x of t) for (const y of t) if (x !== y) adj[x].add(y); }
  for (let it = 0; it < 10; it++) U = U.map((u, i) => { const o = u.slice(); let c = 1; for (const j of adj[i]) { c++; for (let k = 0; k < o.length; k++) o[k] += U[j][k]; } return o.map((x) => x / c); });
  const ja = new Uint16Array(n * 4), wa = new Float32Array(n * 4), pa = new Float32Array(n * 3), na = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = U[rep[i]], o = u.map((x, k) => [x, k]).sort((x, y) => y[0] - x[0]).slice(0, 4), s = o.reduce((t, x) => t + x[0], 0); o.forEach(([x, k], j) => { ja[i * 4 + j] = x > 0 ? k : 0; wa[i * 4 + j] = x / s; });
    pa.set([pos[i][0] * a.scale, (pos[i][1] - miny) * a.scale, pos[i][2] * a.scale], i * 3); N.getElement(i, p); const v = [M[0] * p[0] + M[4] * p[1] + M[8] * p[2], M[1] * p[0] + M[5] * p[1] + M[9] * p[2], M[2] * p[0] + M[6] * p[1] + M[10] * p[2]], l = Math.hypot(...v) || 1; na.set(v.map((x) => x / l), i * 3);
  }
  const buf = root.listBuffers()[0], acc = (t, arr) => doc.createAccessor().setType(t).setArray(arr).setBuffer(buf);
  prim.setAttribute('POSITION', acc('VEC3', pa)).setAttribute('NORMAL', acc('VEC3', na)).setAttribute('JOINTS_0', acc('VEC4', ja)).setAttribute('WEIGHTS_0', acc('VEC4', wa)); prim.setAttribute('TANGENT', null);
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); node.setName(name);
  const Q = J.map((q) => [q[0] * a.scale, (q[1] - miny) * a.scale, q[2] * a.scale]); const bones = names.map((k) => doc.createNode(k)); const skin = doc.createSkin(name); const ib = new Float32Array(names.length * 16);
  names.forEach((k, i) => { const pr = names.indexOf(a.joints[k][0]); bones[i].setTranslation(Q[i].map((x, j) => x - (pr >= 0 ? Q[pr][j] : 0))); if (pr >= 0) bones[pr].addChild(bones[i]); skin.addJoint(bones[i]); ib.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -Q[i][0], -Q[i][1], -Q[i][2], 1], i * 16); });
  skin.setInverseBindMatrices(acc('MAT4', ib)).setSkeleton(bones[0]); const scene = root.listScenes()[0]; for (const c of scene.listChildren()) scene.removeChild(c); scene.addChild(bones[0]).addChild(node); node.setSkin(skin);
  await doc.transform(F.prune()); await io.write(`${out}/${name}.glb`, doc); console.log(name, n, 'verts', names.length, 'joints');
}
