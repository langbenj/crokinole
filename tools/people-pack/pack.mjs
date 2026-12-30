/**
 * Makes the people's files smaller and gives every larger mesh coarser levels: more lists of triangles over the same points (extras.levels of a primitive; people/levels.ts draws them).
 *   node tools/people-pack/pack.mjs file.glb ...          packs in place; a packed file is unpacked first, so it can be run again
 *   node tools/people-pack/pack.mjs --plain file.glb ...  back to a plain file without levels, as the Python tools want it
 * Points lie on one grid of 1/131072 m (8 thousandths of a millimeter) for every mesh, so what was sewn together stays so. All other numbers but floats are kept bit for bit.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder.mjs';
import { MeshoptEncoder } from '../../node_modules/meshoptimizer/meshopt_encoder.js';
import { MeshoptSimplifier } from '../../node_modules/meshoptimizer/meshopt_simplifier.js';

const EXT = 'EXT_meshopt_compression', CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, FULL = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** The file with every view as bytes of its own. */
export function open(path) {
  const b = readFileSync(path), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  j.bufferViews.forEach((v) => {
    const x = v.extensions?.[EXT];
    if (x) { v.data = new Uint8Array(x.count * x.byteStride); MeshoptDecoder.decodeGltfBuffer(v.data, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter ?? 'NONE'); v.data = v.data.subarray(0, v.byteLength); delete v.extensions; }
    else v.data = new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    delete v.byteOffset; v.buffer = 0;
  });
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) { j[k] = j[k].filter((e) => e !== EXT); if (!j[k].length) delete j[k]; }
  return j;
}
/** Numbers of an accessor as floats, sparse ones filled in. */
export function read(j, i, raw = false) {
  const a = j.accessors[i], k = NC[a.type], T = CT[a.componentType], out = raw ? new T(a.count * k) : new Float32Array(a.count * k), s = a.normalized && !raw ? 1 / FULL[a.componentType] : 1;
  const get = (view, off, n, C, stride, size, put) => { const d = j.bufferViews[view].data, c = new C(d.slice(off, off + (n - 1) * stride + size * C.BYTES_PER_ELEMENT).buffer); for (let e = 0; e < n; e++) for (let q = 0; q < size; q++) put(e, q, c[(e * stride) / C.BYTES_PER_ELEMENT + q]); };
  if (a.bufferView !== undefined) get(a.bufferView, a.byteOffset ?? 0, a.count, T, j.bufferViews[a.bufferView].byteStride ?? k * T.BYTES_PER_ELEMENT, k, (e, q, x) => { out[e * k + q] = x * s; });
  if (a.sparse) { const n = a.sparse.count, C = CT[a.sparse.indices.componentType], at = new Uint32Array(n); get(a.sparse.indices.bufferView, a.sparse.indices.byteOffset ?? 0, n, C, C.BYTES_PER_ELEMENT, 1, (e, _q, x) => { at[e] = x; }); get(a.sparse.values.bufferView, a.sparse.values.byteOffset ?? 0, n, T, k * T.BYTES_PER_ELEMENT, k, (e, q, x) => { out[at[e] * k + q] = x * s; }); }
  return out;
}
function plain(j) {
  for (const m of j.meshes) for (const p of m.primitives) if (p.extras) { delete p.extras.levels; if (!Object.keys(p.extras).length) delete p.extras; }
  tidy(j);
}
/** Drops accessors and views that nobody uses any more. */
function tidy(j) {
  const refs = []; for (const m of j.meshes) for (const p of m.primitives) { refs.push([p, 'indices']); for (const t of [p.attributes, ...(p.targets ?? [])]) for (const k in t) refs.push([t, k]); for (const l of p.extras?.levels ?? []) refs.push([l, 'at']); } for (const s of j.skins ?? []) refs.push([s, 'inverseBindMatrices']);
  const shift = (list, rs) => { const used = [...new Set(rs.map(([o, k]) => o[k]))].sort((a, b) => a - b), to = new Map(used.map((x, i) => [x, i])); for (const [o, k] of rs) o[k] = to.get(o[k]); return used.map((i) => list[i]); };
  j.accessors = shift(j.accessors, refs); const vs = []; for (const a of j.accessors) { if (a.bufferView !== undefined) vs.push([a, 'bufferView']); if (a.sparse) vs.push([a.sparse.indices, 'bufferView'], [a.sparse.values, 'bufferView']); } j.bufferViews = shift(j.bufferViews, vs);
}

// ---- levels
/** What a point does besides lying where it lies: the shapes of the face and the pull of the bones, metres, boiled down to a few numbers. */
function moves(j, p, count) {
  const cols = []; for (const t of p.targets ?? []) if (t.POSITION !== undefined) { const d = read(j, t.POSITION); for (let c = 0; c < 3; c++) { const x = new Float32Array(count); for (let i = 0; i < count; i++) x[i] = d[i * 3 + c]; cols.push(x); } }
  const J = read(j, p.attributes.JOINTS_0, true), W = read(j, p.attributes.WEIGHTS_0), by = new Map(); for (let i = 0; i < count * 4; i++) if (W[i] > 0) { let x = by.get(J[i]); if (!x) by.set(J[i], (x = new Float32Array(count))); x[i >> 2] += W[i] * 0.04; } cols.push(...by.values()); // where two bones pull apart they are some 4 cm from each other
  const n = cols.length, C = Array.from({ length: n }, () => new Float64Array(n)); for (const x of cols) { let m = 0; for (const y of x) m += y; m /= count; for (let i = 0; i < count; i++) x[i] -= m; }
  for (let a = 0; a < n; a++) for (let b = a; b < n; b++) { let s = 0; const x = cols[a], y = cols[b]; for (let i = 0; i < count; i++) s += x[i] * y[i]; C[a][b] = C[b][a] = s / count; }
  const out = []; for (let k = 0; k < 20; k++) { // the largest directions one after the other
    let v = Float64Array.from({ length: n }, (_, i) => 1 + ((i * 7919) % 13) / 13), l = 0; for (let it = 0; it < 120; it++) { const w = new Float64Array(n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) w[a] += C[a][b] * v[b]; l = Math.hypot(...w); if (!(l > 0)) break; v = w.map((x) => x / l); }
    if (!(l > 1e-10)) break; const x = new Float32Array(count); for (let a = 0; a < n; a++) { const y = cols[a], f = v[a]; if (Math.abs(f) > 1e-6) for (let i = 0; i < count; i++) x[i] += y[i] * f; } out.push(x); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) C[a][b] -= l * v[a] * v[b];
  }
  return out;
}
const key = (P, i) => `${Math.round(P[i * 3] * 131072)},${Math.round(P[i * 3 + 1] * 131072)},${Math.round(P[i * 3 + 2] * 131072)}`;
/** Places where two meshes are sewn together: a coarser level keeps every point there, or one could see in between. */
function seams(j) {
  const by = new Map(), out = new Set(); j.meshes.forEach((m, n) => { for (const p of m.primitives) { const P = read(j, p.attributes.POSITION); for (let i = 0; i < P.length / 3; i++) { const k = key(P, i), o = by.get(k); if (o === undefined) by.set(k, n); else if (o !== n) out.add(k); } } }); return out;
}
/** Triangles for each wanted error (metres): [{ index, err }]. rough: only its shadow counts. */
export function coarser(j, p, errs, rough = false, sewn = null) {
  const P = read(j, p.attributes.POSITION), count = P.length / 3, ix = Uint32Array.from(read(j, p.indices, true)), extent = MeshoptSimplifier.getScale(P, 3), att = [], put = (a, k, w) => { for (let c = 0; c < k; c++) { const x = new Float32Array(count); for (let i = 0; i < count; i++) x[i] = a[i * k + c] * w; att.push(x); } };
  if (!rough) {
    if (p.attributes.NORMAL !== undefined) put(read(j, p.attributes.NORMAL), 3, 0.0025);
    if (p.attributes.TEXCOORD_0 !== undefined) { const U = read(j, p.attributes.TEXCOORD_0); let a = 0, b = 0; for (let i = 0; i < ix.length; i += 3) { const [x, y, z] = [ix[i], ix[i + 1], ix[i + 2]], e = [0, 1, 2].map((c) => P[y * 3 + c] - P[x * 3 + c]), f = [0, 1, 2].map((c) => P[z * 3 + c] - P[x * 3 + c]); a += Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]); b += Math.abs((U[y * 2] - U[x * 2]) * (U[z * 2 + 1] - U[x * 2 + 1]) - (U[z * 2] - U[x * 2]) * (U[y * 2 + 1] - U[x * 2 + 1])); } put(U, 2, 0.7 * Math.sqrt(a / (b || 1))); }
    if (p.attributes._SHADE !== undefined) put(read(j, p.attributes._SHADE), 1, 0.002);
  }
  att.push(...moves(j, p, count)); const k = Math.min(32, att.length), A = new Float32Array(count * k); for (let c = 0; c < k; c++) for (let i = 0; i < count; i++) A[i * k + c] = att[c][i];
  const lock = sewn && new Uint8Array(count); if (lock) for (let i = 0; i < count; i++) lock[i] = sewn.has(key(P, i)) ? 1 : 0;
  return errs.map((e) => { const [index, err] = MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, k, new Array(k).fill(1 / extent), rough ? null : lock, 0, e / extent, rough ? ['Prune', 'Permissive'] : []); return { index, err: err * extent }; });
}
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

/** Errors that a level may have, metres, for what is seen and for what only casts the shadow. By mesh; nothing: it stays as it is. The iris, the lashes and what lies on the lids are always drawn whole. */
const SEEN = { skin: [2e-4, 4e-4], mouth: [2e-4, 4e-4], gum: [2e-4, 4e-4], teeth: [2e-4, 4e-4], cloth: [3e-4, 6e-4, 1e-3], hair: [3e-4, 6e-4, 1e-3], haircard: [3e-4, 6e-4], myhand: [2e-4, 4e-4, 7e-4], sleeve: [2e-4, 4e-4, 8e-4] };
const SHADE = { skin: 2e-3, cloth: 3e-3, hair: 3e-3, legs: 3e-3, neckband: 2e-3, hands: 1e-3, myhand: 1e-3, sleeve: 2e-3 };
/** Drawn see-through: here the order of the triangles is part of the picture. */
const ORDER = new Set(['haircard', 'lash', 'cornea', 'wet', 'lidshade']);

/** The same triangles in the order that lets the graphics card use a finished point again. */
function sorted(index) { const ix = Uint32Array.from(index), [to] = MeshoptEncoder.reorderMesh(ix, true, false), back = new Uint32Array(to.length); to.forEach((n, old) => { if (n !== 0xffffffff) back[n] = old; }); return ix.map((i) => back[i]); }

function level(j) {
  const sewn = seams(j), add = (index, count) => { const big = count > 65535, a = big ? Uint32Array.from(index) : Uint16Array.from(index); j.bufferViews.push({ buffer: 0, byteLength: a.byteLength, target: 34963, data: bytes(a) }); j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: big ? 5125 : 5123, count: a.length, type: 'SCALAR' }); return j.accessors.length - 1; };
  for (const m of j.meshes) for (const p of m.primitives) {
    const name = j.materials[p.material].name, full = j.accessors[p.indices].count, points = j.accessors[p.attributes.POSITION].count, put = (l) => (ORDER.has(name) ? l : sorted(l)), levels = []; if (full < 600) continue; let was = full;
    if (full > 4500) for (const l of coarser(j, p, SEEN[name] ?? [], false, sewn)) if (l.index.length < was * 0.86) { was = l.index.length; levels.push({ at: add(put(l.index), points), err: +l.err.toPrecision(3) }); }
    if (SHADE[name]) { const [l] = coarser(j, p, [SHADE[name]], true); if (l.index.length < full * 0.86) levels.push({ at: add(sorted(l.index), points), err: +l.err.toPrecision(3), shadow: true }); }
    if (!ORDER.has(name)) p.indices = add(sorted(read(j, p.indices, true)), points);
    if (levels.length) p.extras = { ...p.extras, levels };
    console.log('  ', m.name.padEnd(9), full / 3, levels.map((l) => `${l.shadow ? 'shadow ' : ''}${j.accessors[l.at].count / 3}`).join(', '));
  }
  tidy(j);
}

// ---- writing
/** One view on the grid: whole numbers of 2^-bits. */
function grid(data, bits) { const f = new Float32Array(data.slice().buffer), o = new Int32Array(f.length); for (let i = 0; i < f.length; i++) { const m = Math.round(f[i] * 2 ** bits); if (Math.abs(m) > 0x7fffff) throw new Error('number too large for the grid'); f[i] = m / 2 ** bits; o[i] = (-bits << 24) | (m & 0xffffff); } return { f, o: bytes(o) }; }
function save(j, path, pack) {
  const how = new Map(); // what each view holds
  if (pack) { for (const m of j.meshes) for (const p of m.primitives) { for (const i of [p.indices, ...(p.extras?.levels ?? []).map((l) => l.at)]) how.set(j.accessors[i].bufferView, { mode: 'TRIANGLES' }); for (const [k, i] of Object.entries(p.attributes)) if (j.accessors[i].componentType === 5126) how.set(j.accessors[i].bufferView, { bits: k === 'POSITION' ? 17 : k.startsWith('TEXCOORD') ? 16 : 14, a: k === 'POSITION' ? j.accessors[i] : null }); }
    for (const a of j.accessors) if (a.sparse && a.sparse.indices.componentType !== 5121) how.set(a.sparse.indices.bufferView, { mode: 'INDICES' }); }
  const parts = []; let at = 0, loose = 0; const put = (d) => { const o = at; parts.push(Buffer.from(d)); at += d.length; const pad = -at & 3; if (pad) { parts.push(Buffer.alloc(pad)); at += pad; } return o; };
  const views = j.bufferViews.map((v, i) => {
    const { data, ...out } = v, h = how.get(i) ?? {}; out.byteLength = data.length; if (!pack || data.length < 256) return { ...out, buffer: 0, byteOffset: put(data) };
    let src = data, mode = h.mode ?? 'ATTRIBUTES', filter, size = j.accessors.find((a) => a.bufferView === i)?.componentType === 5125 ? 4 : 2;
    if (h.bits) { const g = grid(data, h.bits); src = g.o; filter = 'EXPONENTIAL'; if (h.a) for (let c = 0; c < 3; c++) { let lo = Infinity, hi = -Infinity; for (let e = c; e < g.f.length; e += 3) { lo = Math.min(lo, g.f[e]); hi = Math.max(hi, g.f[e]); } h.a.min[c] = lo; h.a.max[c] = hi; } }
    if (mode === 'INDICES') size = j.accessors.find((a) => a.sparse?.indices.bufferView === i).sparse.indices.componentType === 5125 ? 4 : 2;
    if (mode === 'ATTRIBUTES') { const a = j.accessors.find((x) => x.bufferView === i), k = a ? NC[a.type] * CT[a.componentType].BYTES_PER_ELEMENT : 0; size = out.byteStride ?? (k && k % 4 === 0 && k <= 64 ? k : 12); if (src.length % size) { const w = new Uint8Array(Math.ceil(src.length / size) * size); w.set(src); src = w; } } // three numbers of one or two bytes are packed four or two at a time
    const n = src.length / size, e = MeshoptEncoder.encodeGltfBuffer(src, n, size, mode, 0); out.byteLength = src.length; const o = loose; loose += src.length + (-src.length & 3);
    return { ...out, buffer: 1, byteOffset: o, extensions: { [EXT]: { buffer: 0, byteOffset: put(e), byteLength: e.length, byteStride: size, count: n, mode, ...(filter ? { filter } : {}) } } };
  });
  const J = { ...j, bufferViews: views, buffers: [{ byteLength: at }, ...(loose ? [{ byteLength: loose, extensions: { [EXT]: { fallback: true } } }] : [])] }; if (loose) for (const k of ['extensionsUsed', 'extensionsRequired']) J[k] = [...(j[k] ?? []), EXT];
  let t = Buffer.from(JSON.stringify(J)); t = Buffer.concat([t, Buffer.alloc(-t.length & 3, 32)]); const h = Buffer.alloc(20), c = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + at, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4e4f534a, 16); c.writeUInt32LE(at, 0); c.writeUInt32LE(0x004e4942, 4); writeFileSync(path, Buffer.concat([h, t, c, ...parts]));
}

if (import.meta.filename === process.argv[1]) { const back = process.argv.includes('--plain'); for (const f of process.argv.slice(2).filter((x) => !x.startsWith('--'))) { const j = open(f), n = readFileSync(f).length; plain(j); if (!back) level(j); save(j, f, !back); console.log(f, n, '->', readFileSync(f).length); } }
