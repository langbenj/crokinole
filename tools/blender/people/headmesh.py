"""Blender: subdivides the wrapped head once, for the neutral face and every expression, and writes head_sub.npz for baking and export."""
import sys, os, numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mh import load_base, rig, SRC
from who import own
D = SRC + '/'
LV = int(sys.argv[1]) if len(sys.argv) > 1 else 1; TAG = 'head_sub.npz' if LV else 'head_sub_low.npz'
p, w = np.load(D + 'prep.npz'), np.load(D + 'wrap.npz'); V, Dv = p['V'], p['D']
_, T, F, FT, G = load_base(); V0 = np.load(D + 'mhface.npz')['V']
body = [i for i, g in enumerate(G) if g == 'body']; hi = V0[:, 2] > .52
tri = [(i, a) for i in body for a in ((0, 1, 2), (0, 2, 3)) if all(hi[F[i][j]] for j in a)]; assert len(tri) == len(w['isl'])
cnt = {}; [cnt.setdefault(t[0], []).append(k) for k, t in enumerate(tri)]
quads = [i for i in body if len(cnt.get(i, [])) == 2]; first = [cnt[i][0] for i in quads]
isl = w['isl'][first]; outer = w['comp'][first]; face_c = int(w['face_c'])
# drop what the clothes always hide, keep the neck
zc = np.array([V[F[i], 2].mean() for i in quads]); rad = np.array([np.hypot(V[F[i], 0].mean(), V[F[i], 1].mean() - own('NECK_RAD', (.125, .03))[1]) for i in quads])
keep = [k for k in range(len(quads)) if zc[k] > own('NECK_CUT', 1.40) and (isl[k] == face_c or not outer[k] or rad[k] < own('NECK_RAD', (.125, .03))[0])]
Q = np.array([F[quads[k]] for k in keep]); QT = np.array([FT[quads[k]] for k in keep]); inner = ~outer[keep]; fi = isl[keep] == face_c
uv = T[QT].copy()
uv[fi] = (uv[fi] - [.641, .149]) / [.353, .669] * [.988, .81] + [.006, .184]
n = ~fi & ~inner; uv[n] = (uv[n] - [.171, .772]) / [.419, .202] * [.70, .165] + [.006, .006]
uv[inner] = uv[inner] * 0 + [.9, .08]
used = np.unique(Q); idx = -np.ones(len(V), int); idx[used] = np.arange(len(used)); Qi = idx[Q]
def sub(P, first=False):
    me = bpy.data.meshes.new('h'); me.from_pydata(P[used].tolist(), [], Qi.tolist()); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv.ravel())
    a = me.attributes.new('inner', 'INT', 'FACE'); a.data.foreach_set('value', inner.astype(np.int32))
    if first:
        for i, x in enumerate((p['uvp'][:, 0], p['uvp'][:, 1])): at = me.attributes.new('p%d' % i, 'FLOAT', 'POINT'); at.data.foreach_set('value', x[used].astype(np.float32))
        at = me.attributes.new('ix', 'FLOAT', 'POINT')
    o = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('s', 'SUBSURF'); m.levels = LV; m.boundary_smooth = 'PRESERVE_CORNERS'; m.uv_smooth = 'PRESERVE_BOUNDARIES'
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); nv = len(e.vertices); c = np.zeros(nv * 3); e.vertices.foreach_get('co', c); r = [c.reshape(-1, 3)]
    if first:
        f = np.zeros(len(e.polygons) * 4, int); e.polygons.foreach_get('vertices', f); u = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', u); inn = np.zeros(len(e.polygons), np.int32); e.attributes['inner'].data.foreach_get('value', inn)
        pp = [np.zeros(nv, np.float32) for _ in range(2)]; [e.attributes['p%d' % i].data.foreach_get('value', pp[i]) for i in range(2)]; r += [f.reshape(-1, 4), u.reshape(-1, 4, 2), inn.astype(bool), np.stack(pp, 1)]
    bpy.data.objects.remove(o); return r
b, f, u, inn, uv1 = sub(V, True)
E = np.stack([sub(V + Dv[i])[0] - b for i in range(12)]); half = sub(V + p['HALF'])[0] - b if 'HALF' in p.files else b * 0
# skin weights are interpolated the same way by pushing them through the subdivision as positions
bones, bn, W = rig(np.stack([V0[:, 0], V0[:, 2], -V0[:, 1]], 1) * 10); act = [k for k in range(len(bn)) if W[used][:, k].max() > .01]
cols = []
for a in range(0, len(act), 3):
    P = np.zeros((len(V), 3)); ch = act[a:a + 3]; P[:, :len(ch)] = W[:, ch]; cols.append(sub(P)[0][:, :len(ch)])
Ws = np.clip(np.hstack(cols), 0, 1); Ws /= Ws.sum(1, keepdims=True)
np.savez(D + TAG, V=b, Q=f, uv=u, inner=inn, uvp=uv1, E=E, half=half, W=Ws, wn=np.array([bn[k] for k in act]))
print('head verts', len(b), 'quads', len(f), 'inner quads', inn.sum())
