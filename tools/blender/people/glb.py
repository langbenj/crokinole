"""Writes skinned, morphing meshes straight to GLB with compact normals and weights. Input in Blender axes, metres."""
import json, os, struct, numpy as np
from who import own
def glb(path, parts, names, par, J, name='man'):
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
    def tight(a, ct, ty): # a change that leaves half the points where they are: only the others are written down. a: whole numbers, n x 3, one unit = 1 / the type's largest
        on = np.nonzero(np.abs(a).sum(1))[0]; on = on if len(on) else np.array([0]); st = a.dtype.itemsize * 4; pad = lambda q: np.hstack([q, np.zeros((len(q), 1), q.dtype)])
        if len(on) > .7 * len(a): i = put(pad(a), ct, ty, True); views[-1]['byteStride'] = st
        else:
            it, c = (np.uint16, 5123) if len(a) < 65536 else (np.uint32, 5125); base = len(acc); put(on.astype(it), c, 'SCALAR'); iv = acc.pop()['bufferView']; tight_ = a[on]; raw = tight_.tobytes()
            while len(B) % 4: B.append(0)
            views.append(dict(buffer=0, byteOffset=len(B), byteLength=len(raw))); B.extend(raw); acc.append(dict(componentType=ct, count=len(a), type=ty, normalized=True, sparse=dict(count=len(on), indices=dict(bufferView=iv, componentType=c), values=dict(bufferView=len(views) - 1)))); i = base
        if ct == 5122: acc[i]['min'], acc[i]['max'] = [int(x) for x in np.minimum(a.min(0), 0)], [int(x) for x in np.maximum(a.max(0), 0)]
        return i
    y = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32) # blender -> glTF
    q8 = lambda N: np.hstack([np.round(np.clip(y(N), -1, 1) * 127), np.zeros((len(N), 1))]).astype(np.int8)
    place = lambda u: put(np.round(u * 65535).astype(np.uint16), 5123, 'VEC2', True, 34962) if own('TIGHT') and u.min() >= 0 and u.max() <= 1 else put(u.astype(np.float32), 5126, 'VEC2', target=34962) # places in a picture
    for p in parts:
        W_ = p['W'].copy(); ix = np.argsort(-W_, 1)[:, :4]; w4 = np.take_along_axis(W_, ix, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.floor(w4 * 255 + .5); w8[:, 0] += 255 - w8.sum(1)
        at = dict(POSITION=put(y(p['P']), 5126, 'VEC3', mm_=True, target=34962), NORMAL=put(q8(p['N']), 5120, 'VEC3', True, 34962), TEXCOORD_0=place(np.stack([p['U'][:, 0], 1 - p['U'][:, 1]], 1)), JOINTS_0=put(ix.astype(np.uint8), 5121, 'VEC4', target=34962), WEIGHTS_0=put(w8.clip(0, 255).astype(np.uint8), 5121, 'VEC4', True, 34962))
        views[acc[at['NORMAL']]['bufferView']]['byteStride'] = 4
        if p['uv1'] is not None: at['TEXCOORD_1'] = place(p['uv1'])
        if p['col'] is not None: at['_SHADE'] = put(p['col'].astype(np.float32).reshape(-1), 5126, 'SCALAR')
        if 'lip' in p: # teeth.py lips()
            for i in range(4): at['_LIP' + 'ABCD'[i]] = put(np.round(p['lip'][:, i * 4:i * 4 + 4] * 127).clip(-127, 127).astype(np.int8), 5120, 'VEC4', True, 34962)
        tg = []
        for k in p['M']:
            if own('TIGHT'):
                d = np.round(y(p['M'][k]) * 32767).clip(-32767, 32767).astype(np.int16); dn = np.round(np.clip(y(p['MN'][k]), -1, 1) * 127).astype(np.int8); dn[np.abs(dn).max(1) < 2] = 0
                t = dict(POSITION=tight(d, 5122, 'VEC3'))
                if p['name'] not in ('lash', 'lidshade', 'wet'): t['NORMAL'] = tight(dn, 5120, 'VEC3')
                tg.append(t); continue
            d = y(p['M'][k]); d[np.abs(d) < 2e-5] = 0; dn = np.hstack([np.round(np.clip(y(p['MN'][k]), -1, 1) * 127), np.zeros((len(d), 1))]).astype(np.int8); dn[:, :3][np.abs(d).sum(1) == 0] *= 1
            tg.append(dict(POSITION=put(d, 5126, 'VEC3', mm_=True), NORMAL=put(dn, 5120, 'VEC3', True))); views[-1]['byteStride'] = 4
        prim = dict(attributes=at, indices=put(p['F'].astype(np.uint32).reshape(-1), 5125, 'SCALAR', target=34963), material=len(meshes))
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
