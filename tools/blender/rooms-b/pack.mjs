// node pack.mjs in.glb out.glb [--tex 1024] [--q 85] [--simplify 0.5] [--resample]
// Shrinks textures to WebP, optionally simplifies, then Meshopt-compresses. Needs @gltf-transform/{core,extensions,functions}, meshoptimizer, sharp.
import fs from 'fs';
import { createRequire } from 'module';
const req = createRequire((process.env.CROK_NODE ?? '/tmp/crok-rooms-b/gt') + '/x.js');
const imp = async (n) => { const p = req.resolve(n); return import(p); };
const { NodeIO } = await imp('@gltf-transform/core'); const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
const F = await imp('@gltf-transform/functions'); const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await imp('meshoptimizer'); const sharpM = await imp('sharp'); const sharp = sharpM.default ?? sharpM;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const [inp, out, ...a] = process.argv.slice(2); const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp); const size = Number(opt('tex', 1024));
const steps = [F.dedup(), F.weld()];
if (a.includes('--resample')) steps.push(F.resample({ tolerance: 5e-4 }));
if (opt('simplify')) steps.push(F.simplify({ simplifier: MeshoptSimplifier, ratio: Number(opt('simplify')), error: Number(opt('error', 0.004)), lockBorder: false }));
steps.push(F.prune({ keepAttributes: true, keepLeaves: true }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: Number(opt('q', 85)), slots: /^(?!normal)/ }), F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 90, slots: /^normal/ }));
await doc.transform(...steps);
await doc.transform(F.meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 10 }));
await io.write(out, doc);
let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) t += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
console.log(out, (fs.statSync(out).size / 1024 | 0) + ' KB', t + ' tris', doc.getRoot().listTextures().length + ' textures');
