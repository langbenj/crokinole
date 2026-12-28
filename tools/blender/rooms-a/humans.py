"""Builds rigged background people from CC0 MakeHuman data and writes plain GLBs.

  python3 humans.py <data dir: ara3d-data/package/assets> <out dir> [name ...]

Rig convention (rooms/people.ts relies on it): feet at y=0, facing +z, metres, every joint has an
identity rest rotation, so a joint's local rotation is a world-aligned rotation in the rest pose.
"""
import sys, json, gzip, struct, io, os
import numpy as np
from PIL import Image, ImageEnhance

DATA, OUT = sys.argv[1], sys.argv[2]
DT = {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint8Array': 'u1'}

def pack(path):
    d = gzip.decompress(open(os.path.join(DATA, path), 'rb').read())
    n = struct.unpack('<I', d[4:8])[0]
    j = json.loads(d[8:8 + n]); o = 8 + n
    return j['meta'], {a['name']: np.frombuffer(d, DT[a['type']], a['length'], o + a['offset']) for a in j['arrays']}

BM, BA = pack('base.pack')
TM, TA = pack('targets.pack')
CAT = json.load(open(os.path.join(DATA, 'catalog.json')))
BODY_VERTS = 13380
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw', 'eye.L', 'eye.R']
for s in 'LR':
    KEEP += [f'{b}.{s}' for b in ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist',
             'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1'] + [f'finger{i}-{k}' for i in range(1, 6) for k in (1, 2, 3)]]

def target(name):
    a, n, s = TM['targets'][name]
    sl = slice(a, a + n)
    out = np.zeros((BM['vertexCount'], 3)); idx = np.cumsum(TA['idx'][sl].astype(np.int64))
    for i, c in enumerate('xyz'):
        v = np.cumsum(TA[c + 'lo'][sl].astype(np.int64) | (TA[c + 'hi'][sl].astype(np.int64) << 8)) & 0xffff
        out[idx, i] = v.astype(np.uint16).view(np.int16) * s
    return out

def body(p):
    """p: gender male|female, age 0.5 young .. 1 old, muscle, weight, height, ideal 0..1, race dict, extra {target: amount}"""
    v = BA['positions'].reshape(-1, 3).astype(float).copy()
    g = p['gender']; a = p.get('age', .5)
    ages = [('young', 1 - (a - .5) * 2), ('old', (a - .5) * 2)]
    tri = lambda x, lo, mid, hi: [(lo, max(0, 1 - 2 * x)), (mid, 1 - abs(2 * x - 1)), (hi, max(0, 2 * x - 1))]
    mus = tri(p.get('muscle', .5), 'minmuscle', 'averagemuscle', 'maxmuscle')
    wei = tri(p.get('weight', .5), 'minweight', 'averageweight', 'maxweight')
    h = p.get('height', .5); hs = [('minheight', max(0, 1 - 2 * h)), ('maxheight', max(0, 2 * h - 1))]
    pr = p.get('ideal', .5); ps = [('uncommonproportions', max(0, 1 - 2 * pr)), ('idealproportions', max(0, 2 * pr - 1))]
    def add(n, k):
        nonlocal v
        if k > 1e-4 and n in TM['targets']: v = v + target(n) * k
    for an, ak in ages:
        for r, rk in p.get('race', {'caucasian': 1}).items(): add(f'macrodetails/{r}-{g}-{an}', ak * rk)
        for mn, mk in mus:
            for wn, wk in wei:
                k = ak * mk * wk
                add(f'macrodetails/universal-{g}-{an}-{mn}-{wn}', k)
                for hn, hk in hs: add(f'macrodetails/height/{g}-{an}-{mn}-{wn}-{hn}', k * hk)
                for pn, pk in ps: add(f'macrodetails/proportions/{g}-{an}-{mn}-{wn}-{pn}', k * pk)
    for n, k in p.get('extra', {}).items():
        assert n in TM['targets'], n
        add(n, k)
    return v

def base_weights():
    names = [b['name'] for b in BM['bones']]; par = {b['name']: b['parent'] for b in BM['bones']}
    ki = {n: i for i, n in enumerate(KEEP)}
    def up(n):
        while n and n not in ki: n = par[n]
        return ki[n or 'root']
    m = np.array([up(n) for n in names])
    W = np.zeros((BM['vertexCount'], len(KEEP)), np.float32)
    o = BA['wOff']; vi = np.repeat(np.arange(BM['vertexCount']), np.diff(o))
    np.add.at(W, (vi, m[BA['wBone']]), BA['wVal'])
    s = W.sum(1); W[s == 0, 0] = 1; W /= W.sum(1, keepdims=True)
    parents = [KEEP.index(KEEP[up(par[n])]) if par[n] else -1 for n in KEEP]
    return W, parents
W0, PARENTS = base_weights()

def expand(P, W, fsize, fv, ft, uv):
    """quads -> indexed triangles, one vertex per position/uv pair"""
    fsize = np.asarray(fsize, np.int64); st = np.concatenate([[0], np.cumsum(fsize)[:-1]]).astype(np.int64)
    tr = []
    q = fsize >= 3
    a = st[q]; tr.append(np.stack([a, a + 1, a + 2], 1))
    a = st[fsize == 4]; tr.append(np.stack([a, a + 2, a + 3], 1))
    tr = np.concatenate(tr)
    key = fv.astype(np.int64) * 1000003 + ft
    u, first, inv = np.unique(key, return_index=True, return_inverse=True)
    vi, ti = fv[first], ft[first]
    idx = inv.reshape(-1)[tr]
    pos = P[vi]
    # smooth normals from shared positions
    fn = np.cross(P[fv[tr[:, 1]]] - P[fv[tr[:, 0]]], P[fv[tr[:, 2]]] - P[fv[tr[:, 0]]])
    N = np.zeros_like(P)
    for k in range(3): np.add.at(N, fv[tr[:, k]], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    t = uv.reshape(-1, 2)[ti].copy(); t[:, 1] = 1 - t[:, 1]
    return dict(pos=pos, nor=N[vi], uv=t, W=W[vi], idx=idx)

def proxy(file, V):
    m, a = pack(file)
    ref = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); off = a['offsets'].reshape(-1, 3)
    sc = np.array([abs(V[s[0], i] - V[s[1], i]) / s[2] for i, s in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    P = (V[ref] * w[..., None]).sum(1) + off * sc
    W = np.clip((W0[ref] * w[..., None]).sum(1), 0, None); W /= W.sum(1, keepdims=True)
    g = expand(P, W, a['faceSizes'], a['faceVerts'], a['faceUVs'], a['uvs'])
    # a few eyebrow files hold one stray vertex: drop faces with absurd edges
    e = np.stack([np.linalg.norm(g['pos'][g['idx'][:, i]] - g['pos'][g['idx'][:, i - 1]], axis=1) for i in range(3)]).max(0)
    g['idx'] = g['idx'][e < max(np.median(e) * 25, .3)]
    return m, g, a.get('deleteVerts', np.array([], int))

def img(name, tint=None, tone=None, size=None, fn=None):
    im = Image.open(os.path.join(DATA, 'textures', name))
    alpha = im.mode in ('RGBA', 'LA', 'P')
    im = im.convert('RGBA' if alpha else 'RGB')
    if size: im = im.resize((size, size), Image.LANCZOS)
    x = np.asarray(im).astype(np.float32) / 255
    if tint is not None: x = np.concatenate([np.clip(x[..., :3] * np.array(tint), 0, 1), x[..., 3:]], -1)
    if tone is not None:  # (saturation, gain, gamma)
        s, g, ga = tone; l = x[..., :3].mean(-1, keepdims=True)
        x = np.concatenate([np.clip((l + (x[..., :3] - l) * s) * g, 0, 1) ** ga, x[..., 3:]], -1)
    if fn: x = fn(x)
    im = Image.fromarray((x * 255 + .5).astype(np.uint8)); b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()

class Glb:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='crokinole rooms-a/humans.py'), scene=0, scenes=[{'nodes': []}], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[{'wrapS': 10497, 'wrapT': 10497, 'magFilter': 9729, 'minFilter': 9987}], accessors=[], bufferViews=[], buffers=[], skins=[]); s.b = bytearray()
    def view(s, d):
        while len(s.b) % 4: s.b.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=len(d))); s.b += d; return len(s.j['bufferViews']) - 1
    def acc(s, x, ct, ty, mm=False):
        a = dict(bufferView=s.view(x.tobytes()), componentType=ct, count=len(x), type=ty)
        if mm: a['min'] = x.min(0).tolist(); a['max'] = x.max(0).tolist()
        s.j['accessors'].append(a); return len(s.j['accessors']) - 1
    def tex(s, png):
        s.j['images'].append(dict(bufferView=s.view(png), mimeType='image/png')); s.j['textures'].append(dict(source=len(s.j['images']) - 1, sampler=0)); return {'index': len(s.j['textures']) - 1}
    def save(s, p):
        s.j = {k: v for k, v in s.j.items() if v != []}
        s.j['buffers'] = [dict(byteLength=len(s.b))]
        j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); s.b += b'\0' * (-len(s.b) % 4)
        open(p, 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(s.b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(s.b), b'BIN\0') + s.b)

def cat(kind, id): return next(x for x in CAT[kind] if x['id'] == id)

def build(name, p):
    V = body(p)
    parts = []; hide = np.zeros(BM['vertexCount'], bool)
    for kind, spec in p['wear']:
        spec = dict(spec); c = cat(kind, spec['id']); m, g, dele = proxy(c['file'], V)
        if kind in ('outfits', 'shoes'): hide[dele] = True
        mat = c['material']; tx = mat['diffuse']
        if spec.get('dye'): tx = mat.get('dye', tx)
        parts.append((kind, g, dict(png=img(tx, spec.get('tint'), spec.get('tone'), fn=spec.get('fn')), nor=mat.get('normal'), alpha=mat['alpha'], double=mat['doubleSided'], rough=spec.get('rough', mat['roughness']))))
        if kind == 'outfits' and p.get('apron'):
            # a shell lifted off the front of the clothes, from the thighs to the chest
            P, N, I = g['pos'], g['nor'], g['idx']; c = P[I].mean(1); n = N[I].mean(1)
            y0, y1, width = [p['apron'][k] for k in ('low', 'high', 'half')]
            arm = [KEEP.index(b) for b in KEEP if b[:5] in ('upper', 'lower', 'wrist') and 'arm' in b or b[:5] == 'wrist']
            top = V[:BODY_VERTS, 1].max(); bot = V[:BODY_VERTS, 1].min(); yy = (c[:, 1] - bot) / (top - bot)
            half = np.where(yy > .62, width * .62, width)
            I = I[(n[:, 2] > .15) & (yy > y0) & (yy < y1) & (abs(c[:, 0]) < half) & (g['W'][I][:, :, arm].sum(2).mean(1) < .2)]
            u, inv = np.unique(I, return_inverse=True); q = dict(pos=P[u] + N[u] * .09, nor=N[u], W=g['W'][u], idx=inv.reshape(-1, 3), uv=P[u][:, :2] * p['apron'].get('uv', .3))
            parts.append(('apron', q, dict(png=p['apron']['png'](), nor=None, alpha='opaque', double=True, rough=.9)))
    _, eg, _ = proxy(CAT['eyeMesh'], V)
    parts.append(('eyes', eg, dict(png=img(cat('eyes', p.get('eyes', 'brown'))['material']['diffuse'], size=256), nor=None, alpha='mask', double=False, rough=.15)))
    fv = BA['faceVerts'].reshape(-1, 4); ft = BA['faceUVs'].reshape(-1, 4)
    ok = (fv < BODY_VERTS).all(1) & ~hide[fv].all(1)
    fv, ft = fv[ok], ft[ok]
    bg = expand(V, W0, np.full(len(fv), 4), fv.reshape(-1), ft.reshape(-1), BA['uvs'])
    parts.insert(0, ('skin', bg, dict(png=img(cat('skins', p['skin'])['material']['diffuse'], tone=p.get('skintone')), nor=None, alpha='opaque', double=False, rough=.55)))
    scale = .1; floor = min(g['pos'][:, 1].min() for _, g, _ in parts)
    fix = lambda P: (P - [0, floor, 0]) * scale
    joints = np.array([fix(V[BM['joints'][n + '____head']].mean(0)) for n in KEEP])
    G = Glb(); J = G.j
    top = fix(np.array([[0, V[:BODY_VERTS, 1].max(), 0]]))[0, 1]
    for i, n in enumerate(KEEP):
        pr = PARENTS[i]; node = dict(name=n.replace('.', '_'), translation=(joints[i] - (joints[pr] if pr >= 0 else 0)).tolist())
        ch = [k for k in range(len(KEEP)) if PARENTS[k] == i]
        if ch: node['children'] = ch
        J['nodes'].append(node)
    ibm = np.tile(np.eye(4, dtype='<f4'), (len(KEEP), 1, 1)); ibm[:, 3, :3] = -joints
    J['skins'] = [dict(joints=list(range(len(KEEP))), skeleton=0, inverseBindMatrices=G.acc(ibm.reshape(len(KEEP), 16).astype('<f4'), 5126, 'MAT4'))]
    J['scenes'][0]['nodes'].append(0); tris = 0
    for kind, g, m in parts:
        top4 = np.argsort(-g['W'], 1)[:, :4]; w = np.take_along_axis(g['W'], top4, 1); w /= w.sum(1, keepdims=True); top4 = np.where(w > 0, top4, 0)
        mat = dict(name=f'{name}-{kind}', pbrMetallicRoughness=dict(baseColorTexture=G.tex(m['png']), metallicFactor=0, roughnessFactor=m['rough']), doubleSided=m['double'])
        if m['nor']: mat['normalTexture'] = {**G.tex(open(os.path.join(DATA, 'textures', m['nor']), 'rb').read()), 'scale': .8}
        if m['alpha'] == 'mask': mat.update(alphaMode='MASK', alphaCutoff=.4)
        J['materials'].append(mat)
        at = dict(POSITION=G.acc(fix(g['pos']).astype('<f4'), 5126, 'VEC3', True), NORMAL=G.acc(g['nor'].astype('<f4'), 5126, 'VEC3'), TEXCOORD_0=G.acc(g['uv'].astype('<f4'), 5126, 'VEC2'),
                  JOINTS_0=G.acc(top4.astype('<u2'), 5123, 'VEC4'), WEIGHTS_0=G.acc(w.astype('<f4'), 5126, 'VEC4'))
        J['meshes'].append(dict(name=f'{name}-{kind}', primitives=[dict(attributes=at, indices=G.acc(g['idx'].reshape(-1).astype('<u4'), 5125, 'SCALAR'), material=len(J['materials']) - 1)]))
        J['nodes'].append(dict(name=f'{name}-{kind}', mesh=len(J['meshes']) - 1, skin=0)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
        tris += len(g['idx'])
    G.save(os.path.join(OUT, name + '.glb'))
    print(name, 'height %.3f m' % top, tris, 'tris')

from people_specs import PEOPLE  # noqa: E402
if __name__ == '__main__':
    for n, p in PEOPLE.items():
        if len(sys.argv) < 4 or n in sys.argv[3:]: build(n, p)
