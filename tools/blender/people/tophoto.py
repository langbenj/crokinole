"""The scan made from the pictures is a little wider and shorter in the face than the pictures are: every landmark goes sideways to where the front photograph has it, the head around it goes along, depth stays.
Then a thinned copy, for fitting only. Between align_head.py and wrap.py: `P tophoto.py`, `B tophoto.py thin`."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from who import D
if sys.argv[-1] == 'thin':
    import bpy; h = np.load(D + 'head_src.npz'); u = np.unique(h['f']); m = -np.ones(len(h['v']), int); m[u] = np.arange(len(u)); me = bpy.data.meshes.new('h'); me.from_pydata(h['v'][u].tolist(), [], m[h['f']].tolist()); o = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, 110000 / len(h['f'])); o.modifiers.new('t', 'TRIANGULATE'); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', v); f = np.zeros(len(e.polygons) * 3, int); e.polygons.foreach_get('vertices', f); np.savez(D + 'head_thin.npz', v=v.reshape(-1, 3), f=f.reshape(-1, 3)); print('thin', len(f) // 3); sys.exit()
import cv2; from scipy.optimize import least_squares; from scipy.interpolate import RBFInterpolator; from scipy.spatial import cKDTree; from wrap import proj, W
h = dict(np.load(D + 'head_src.npz')); V, L, lp = h['v'], h['lm'], np.load(D + 'photo_lm.npy')[:468, :2]; ok = np.isfinite(L[:, 0]); r0 = cv2.Rodrigues(np.array([[1, 0, 0], [0, 0, -1.], [0, 1., 0]]))[0].ravel(); FL = 8. # a portrait lens; which one the picture maker had in mind nobody knows
q = np.r_[least_squares(lambda q: (proj(np.r_[q, FL], L[ok]) - lp[ok]).ravel(), np.r_[r0, 0, 1.62, FL * .22], loss='soft_l1', f_scale=10).x, FL]; R = cv2.Rodrigues(q[:3])[0]
for it in range(3):
    p = proj(q, L[ok]); d = lp[ok] - p; print('to go px', np.median(np.hypot(*d.T)), 'most', np.hypot(*d.T).max()); f = RBFInterpolator(p, d, smoothing=60, kernel='thin_plate_spline', neighbors=80); hull = cv2.convexHull(p.astype(np.float32))[:, 0]; c = hull.mean(0)
    def move(X):
        P = proj(q, X); A = np.array([cv2.pointPolygonTest(hull[:, None], (float(a), float(b)), True) for a, b in P]); inn = A >= 0; Q = P.copy(); g = np.linspace(0, 1, 257)[:-1]; ring = np.concatenate([hull[i] + (hull[(i + 1) % len(hull)] - hull[i]) * np.linspace(0, 1, 12)[:-1, None] for i in range(len(hull))]); Q[~inn] = ring[cKDTree(ring).query(P[~inn])[1]]
        k = np.exp(-(np.maximum(0, -A) / 330) ** 2) * np.clip((.05 - X[:, 1]) / .10, 0, 1); z = (X @ R.T + q[3:6])[:, 2:]; o = np.zeros_like(X); s = f(Q) * k[:, None]; return X + (np.c_[s, np.zeros(len(X))] * z / (q[6] * 1000)) @ R
    V, L2 = move(V), L.copy(); L2[ok] = move(L[ok]); L = L2
print('moved at most mm', np.linalg.norm(V - h['v'], axis=1).max() * 1e3); h.update(v=V, lm=L); np.savez(D + 'head_src.npz', **h)
