"""Writes skinned, morphing meshes straight to GLB with compact normals and weights. Input in Blender axes, metres."""
import json, os, struct, numpy as np
def glb(path, parts, names, par, J, name='man', lean=False): # lean: shapes name only the points they move, in 1/32767 m; same faces, a third of the size
    B = bytearray(); acc = []; views = []; meshes = []; nodes = []
    def put(a, ct, ty, norm=False, target=None, mm_=False):
        while len(B) % 4: B.append(0)
        o = len(B); raw = a.tobytes(); B.extend(raw); st = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1); v = dict(buffer=0, byteOffset=o, byteLength=len(raw)); 
        if target: v['target'] = target
        if a.ndim > 1 and st % 4: raise ValueError('stride')
        views.append(v); x = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=ty)
        if norm: x['normalized'] = True
        if mm_: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(x); return len(acc) - 1
    def sparse(a, ct, idx, n): # a: rows idx of an n-row table of zeros
        def raw(b):
            while len(B) % 4: B.append(0)
            views.append(dict(buffer=0, byteOffset=len(B), byteLength=b.nbytes)); B.extend(b.tobytes()); return len(views) - 1
        x = dict(componentType=ct, count=n, type='VEC3', normalized=True, sparse=dict(count=len(idx), indices=dict(bufferView=raw(idx.astype(np.uint16)), componentType=5123), values=dict(bufferView=raw(a))), min=np.minimum(a.min(0), 0).tolist(), max=np.maximum(a.max(0), 0).tolist()); acc.append(x); return len(acc) - 1
    y = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32) # blender -> glTF
    q8 = lambda N: np.hstack([np.round(np.clip(y(N), -1, 1) * 127), np.zeros((len(N), 1))]).astype(np.int8)
    for p in parts:
        W_ = p['W'].copy(); ix = np.argsort(-W_, 1)[:, :4]; w4 = np.take_along_axis(W_, ix, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.floor(w4 * 255 + .5); w8[:, 0] += 255 - w8.sum(1)
        at = dict(POSITION=put(y(p['P']), 5126, 'VEC3', mm_=True, target=34962), NORMAL=put(q8(p['N']), 5120, 'VEC3', True, 34962), TEXCOORD_0=put(np.stack([p['U'][:, 0], 1 - p['U'][:, 1]], 1).astype(np.float32), 5126, 'VEC2', target=34962), JOINTS_0=put(ix.astype(np.uint8), 5121, 'VEC4', target=34962), WEIGHTS_0=put(w8.clip(0, 255).astype(np.uint8), 5121, 'VEC4', True, 34962))
        views[acc[at['NORMAL']]['bufferView']]['byteStride'] = 4
        if p['uv1'] is not None: at['TEXCOORD_1'] = put(p['uv1'].astype(np.float32), 5126, 'VEC2', target=34962)
        if p['col'] is not None: at['_SHADE'] = put(p['col'].astype(np.float32).reshape(-1), 5126, 'SCALAR')
        tg = []
        for k in p['M']:
            d = y(p['M'][k]); d[np.abs(d) < 2e-5] = 0; dn = np.hstack([np.round(np.clip(y(p['MN'][k]), -1, 1) * 127), np.zeros((len(d), 1))]).astype(np.int8); dn[:, :3][np.abs(d).sum(1) == 0] *= 1
            if lean:
                ix_ = np.nonzero((np.abs(d).max(1) > 4e-5) | (np.abs(dn[:, :3]).max(1) > 1))[0]; ix_ = ix_ if len(ix_) else np.array([0]); tg.append(dict(POSITION=sparse(np.round(d[ix_] * 32767).astype(np.int16), 5122, ix_, len(d)), NORMAL=sparse(dn[ix_, :3], 5120, ix_, len(d)))); continue
            tg.append(dict(POSITION=put(d, 5126, 'VEC3', mm_=True), NORMAL=put(dn, 5120, 'VEC3', True))); views[-1]['byteStride'] = 4
        prim = dict(attributes=at, indices=put(p['F'].astype(np.uint16 if lean and len(p['P']) < 65535 else np.uint32).reshape(-1), 5123 if lean and len(p['P']) < 65535 else 5125, 'SCALAR', target=34963), material=len(meshes))
        if tg: prim['targets'] = tg
        me = dict(name=p['name'], primitives=[prim])
        if tg: me['extras'] = dict(targetNames=list(p['M'])); me['weights'] = [0] * len(tg)
        meshes.append(me)
    jn = {}; jy = {k: y(np.array([J[k]]))[0] for k in names}
    for k in names: jn[k] = len(nodes); nodes.append(dict(name=k, translation=(jy[k] - (jy[par[k]] if par[k] else 0)).tolist()))
    for k in names:
        if par[k]: nodes[jn[par[k]]].setdefault('children', []).append(jn[k])
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1)); 
    for i, k in enumerate(names): ibm[i, 3, :3] = -jy[k]
    ib = put(ibm.reshape(len(names), 16), 5126, 'MAT4'); root = len(nodes); nodes.append(dict(name=name, children=[jn[k] for k in names if not par[k]]))
    for i, m in enumerate(meshes): nodes[root]['children'].append(len(nodes)); nodes.append(dict(name=m['name'], mesh=i, skin=0))
    js = dict(asset=dict(version='2.0', generator='crokinole people'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[root])], nodes=nodes, meshes=meshes, materials=[dict(name=m['name']) for m in meshes], skins=[dict(joints=[jn[k] for k in names], inverseBindMatrices=ib)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))])
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B.extend(b'\0' * (-len(B) % 4)); js_len = len(j)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + js_len + len(B))); f.write(struct.pack('<II', js_len, 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(B), 0x004E4942)); f.write(B)
    print(path, os.path.getsize(path) / 1e6, 'MB', sum(len(p['F']) for p in parts), 'tris')
