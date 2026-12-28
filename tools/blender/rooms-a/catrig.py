"""Rigs the generated tabby for the mug joke: joints with identity rest rotation, smooth distance weights.
  python3 catrig.py cat.glb out.glb     feet at y=0, facing +z, shoulder 0.30 m."""
import sys, json, struct, numpy as np
src, out = sys.argv[1:3]; d = open(src, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[20 + n + 8:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]
    return np.frombuffer(b, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
pr = j['meshes'][0]['primitives'][0]; P, N, U = [acc(pr['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')]; I = acc(pr['indices']).reshape(-1)
lowv = P[P[:, 1] < P[:, 1].min() + .10]; paws = {}
for nm, f in (('front', lowv[lowv[:, 2] > 0]), ('back', lowv[lowv[:, 2] <= 0])):
    m = np.median(f[:, 0]); m = (f[:, 0].min() + f[:, 0].max()) / 2
    for s, q in (('L', f[f[:, 0] > m]), ('R', f[f[:, 0] <= m])): paws[nm + s] = q.mean(0)
print({k: v.round(2).tolist() for k, v in paws.items()})
cx = lambda z: np.interp(z, [-.5, .4], [(paws['backL'][0] + paws['backR'][0]) / 2, (paws['frontL'][0] + paws['frontR'][0]) / 2])
def at(z, y, x=None): return np.array([cx(z) if x is None else x, y, z])
J = dict(hips=at(-.45, .16), spine=at(-.14, .13), chest=at(.18, .12), neck=at(.40, .22), head=at(.55, .33), tail1=at(-.63, .19), tail2=at(-.80, .30), tail3=at(-.90, .48), tail4=at(-.87, .62))
E = dict(hips='spine', spine='chest', chest='neck', neck='head'); PAR = dict(hips=None, spine='hips', chest='spine', neck='chest', head='neck', tail1='hips', tail2='tail1', tail3='tail2', tail4='tail3'); END = dict(head=at(.80, .28), tail4=at(-.80, .69)); tails = ['tail1', 'tail2', 'tail3', 'tail4']
for a, bn in zip(tails, tails[1:]): E[a] = bn
for s in 'LR':
    f, k = paws['front' + s], paws['back' + s]
    J['arm' + s] = np.array([f[0], -.02, .30]); J['fore' + s] = np.array([f[0], -.33, .26]); J['paw' + s] = np.array([f[0], -.60, f[2] - .04]); PAR['arm' + s] = 'chest'; PAR['fore' + s] = 'arm' + s; PAR['paw' + s] = 'fore' + s; E['arm' + s] = 'fore' + s; E['fore' + s] = 'paw' + s; END['paw' + s] = np.array([f[0], -.68, f[2] + .05])
    J['thigh' + s] = np.array([k[0], -.02, -.42]); J['shin' + s] = np.array([k[0], -.33, -.44]); PAR['thigh' + s] = 'hips'; PAR['shin' + s] = 'thigh' + s; E['thigh' + s] = 'shin' + s; END['shin' + s] = k
names = list(J); W = np.zeros((len(P), len(names)))
rad = dict(hips=.30, spine=.30, chest=.30, neck=.22, head=.26)
for i, nm in enumerate(names):
    a = J[nm]; e = J[E[nm]] if nm in E else END[nm]; ab = e - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); dist = np.linalg.norm(P - a - t[:, None] * ab, axis=1); W[:, i] = (rad.get(nm, .12) / np.maximum(dist, .02)) ** 5
for i, nm in enumerate(names):  # legs stay on their own side, body stays out of the feet
    if nm[-1] in 'LR':
        c = cx(P[:, 2]); s = 1 if nm[-1] == 'L' else -1; W[:, i] *= np.clip(.5 + s * (P[:, 0] - c) / .08, 0, 1) * np.clip((.14 - P[:, 1]) / .22, 0, 1)
    if nm.startswith('tail'): W[:, i] *= np.clip((-.52 - P[:, 2]) / .12, 0, 1)
    if nm in ('head', 'neck'): W[:, i] *= np.clip((P[:, 2] - .22) / .2, 0, 1)
hd = np.clip((P[:, 2] - .50) / .08, 0, 1) * np.clip((P[:, 1] - .05) / .1, 0, 1); hi = names.index('head'); W /= W.sum(1, keepdims=True); W = W * (1 - hd[:, None]); W[:, hi] += hd
o4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True)
foot = P[:, 1].min(); k = .30 / (.24 - foot); off = np.array([cx(0), foot, 0]); fix = lambda p: ((p - off) * k).astype('<f4')
nb = bytearray(); views = []; accs = []
def view(x):
    while len(nb) % 4: nb.append(0)
    views.append(dict(buffer=0, byteOffset=len(nb), byteLength=len(x))); nb.extend(x); return len(views) - 1
def ac(x, ct, ty, mm=False):
    a = dict(bufferView=view(x.tobytes()), componentType=ct, count=len(x), type=ty)
    if mm: a.update(min=x.min(0).tolist(), max=x.max(0).tolist())
    accs.append(a); return len(accs) - 1
at_ = dict(POSITION=ac(fix(P), 5126, 'VEC3', True), NORMAL=ac(N.astype('<f4'), 5126, 'VEC3'), TEXCOORD_0=ac(U.astype('<f4'), 5126, 'VEC2'), JOINTS_0=ac(o4.astype('<u2'), 5123, 'VEC4'), WEIGHTS_0=ac(w4.astype('<f4'), 5126, 'VEC4')); idx = ac(I.astype('<u4'), 5125, 'SCALAR')
G = {q: fix(J[q]).astype(float) for q in names}; nodes = []
for q in names:
    p = PAR[q]; nodes.append(dict(name=q, translation=(G[q] - (G[p] if p else 0)).tolist())); ch = [names.index(c) for c in names if PAR[c] == q]
    if ch: nodes[-1]['children'] = ch
ibm = np.tile(np.eye(4, dtype='<f4'), (len(names), 1, 1)); ibm[:, 3, :3] = -np.array([G[q] for q in names]); im = ac(ibm.reshape(-1, 16), 5126, 'MAT4')
imgs = []
for q in j['images']: v = j['bufferViews'][q['bufferView']]; imgs.append(dict(mimeType=q['mimeType'], bufferView=view(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])))
nodes.append(dict(name='cat', mesh=0, skin=0)); g = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0, len(nodes) - 1])], nodes=nodes, meshes=[dict(name='cat', primitives=[dict(attributes=at_, indices=idx, material=0)])], skins=[dict(joints=list(range(len(names))), inverseBindMatrices=im)], materials=[{**j['materials'][0], 'name': 'cat', 'doubleSided': False}], textures=j['textures'], images=imgs, samplers=j.get('samplers', [{}]), accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(nb))])
js = json.dumps(g).encode(); js += b' ' * (-len(js) % 4); nb += b'\0' * (-len(nb) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(nb)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(nb), b'BIN\0') + nb); print('height', fix(P)[:, 1].max(), 'length', np.ptp(fix(P)[:, 2]))
