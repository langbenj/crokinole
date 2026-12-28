"""Eyes and collar: places true 24 mm eyeballs behind the lids, keeps lids on their surface in every expression, tucks the neck into the t-shirt."""
import sys, os, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from mh import load_base
from wrap import D
import scipy.sparse as sp, scipy.sparse.linalg as spl
w, e = np.load(D + 'wrap.npz'), np.load(D + 'expr.npz'); V, Dv, hf = w['V'].copy(), e['D'].copy(), w['hf']
main = w['comp']; mv = np.unique(hf[main]); ov = np.unique(hf[~main]); rim = np.intersect1d(mv, ov)
scan = trimesh.Trimesh(np.load(D + 'head_src.npz')['v'], np.load(D + 'head_src.npz')['f'], process=False)
q = e['q']; R = cv2.Rodrigues(q[:3])[0]; cam = -R.T @ q[3:6]; f = 10.0 * 1000 * 1168 / 2048; L = np.load(D + 'eyes_lm.npz')
RE = .0130; eyes = {}
uvp = e['uvp']
for s, ir in (('l', L['irisL']), ('r', L['irisR'])):
    d = np.array([(ir[0] - 584) / f, (ir[1] - 584) / f, 1]) @ R; d /= np.linalg.norm(d)
    r = rim[np.linalg.norm(uvp[rim] - ir, axis=1) < 75]; r = r[np.abs(uvp[r][:, 1] - ir[1]) < 45]
    print(s, 'rim', len(r), 'iris px', ir)
    lo, hi = 1.5, 3.2
    base = (V[r] - cam) @ d
    ts = np.linspace(base.min() - .01, base.max() + .03, 400); gap = [np.percentile(np.linalg.norm(V[r] - (cam + d * t), axis=1), 30) - RE for t in ts]
    # deepest... the eye sits so that most of the lid margin just clears it
    t = [t for t, g in zip(ts, gap) if g > .0004]; t = min(x for x in t if x > base.mean()); C = cam + d * t; eyes[s] = C
    print('  centre', C, 'lid margin gap mm', np.percentile(np.linalg.norm(V[r] - C, axis=1) - RE, [0, 25, 50, 100]) * 1e3)
print('pupil distance mm', (eyes['l'][0] - eyes['r'][0]) * 1e3)
def clear(P, C, m=.0005, reach=.021):
    """Slides points out of the ball toward the viewer (-y), softly around it, so the lid keeps a margin of skin on the eye."""
    v = P - C; n = np.linalg.norm(v, axis=1); front = (v[:, 1] < .004) & (n < reach); need = np.maximum(0, RE + m - n) * front
    rxz = np.hypot(v[:, 0], v[:, 2]); ysurf = -np.sqrt(np.maximum(0, (RE + m) ** 2 - rxz ** 2)); bad = front & (n < RE + m) & (rxz < RE)
    out = P.copy(); out[bad, 1] = C[1] + ysurf[bad]; return out
lidv = np.concatenate([mv[np.linalg.norm(V[mv] - C, axis=1) < .03] for C in eyes.values()])
def fixall(P):
    Q = P.copy()
    for C in eyes.values(): Q[lidv] = clear(Q[lidv], C)
    return Q
V1 = fixall(V)
# close the rim gap: margin vertices sit right on the ball
def seat(P):
    for C in eyes.values():
        r = rim[np.linalg.norm(V[rim] - C, axis=1) < .02]; v = P[r] - C; n = np.linalg.norm(v, axis=1, keepdims=True); tgt = C + v / n * (RE + .0006); near = np.clip(1 - (n - RE - .0006) / .004, 0, 1); P[r] = P[r] * (1 - near) + tgt * near
    return P
V1 = seat(V1)
for i in range(1, 12):
    P = seat(fixall(V + Dv[i])); Dv[i] = P - V1
# the skull is smaller than the hair that covers it
hh = np.load(D + 'split.npz')['hairfull_F']; hsv = np.load(D + 'head_src.npz')['v']; ht = cKDTree(hsv[np.unique(hh)]); sk0 = np.setdiff1d(np.unique(np.load(D + 'head_src.npz')['f']), np.unique(hh)); st = cKDTree(hsv[sk0]); up = mv[V1[mv, 2] > 1.53]
dh, ds = ht.query(V1[up])[0], st.query(V1[up])[0]; cov = np.clip((ds - .004) / .022, 0, 1) * (dh < .02); cov = cov * cov * (3 - 2 * cov); cen = np.array([0, .02, 1.655]); r = cen - V1[up]; V1[up] += r / np.linalg.norm(r, axis=1, keepdims=True) * (cov * .0095)[:, None]; print('scalp vertices tucked', (cov > .1).sum())
# neck and shoulders go inside the body scan's t-shirt
b = np.load(D + 'scan.npz'); body = trimesh.Trimesh(b['v'], b['f'], process=False)
low = mv[(V1[mv, 2] < 1.50)]; import trimesh.proximity as px
im = cv2.imread(D + 'scan_Image_0.png')[..., ::-1].astype(float)
from ras import tex
print(len(low), np.isnan(V1[mv]).sum(), V1[mv].min(0), V1[mv].max(0), body.bounds)
body = trimesh.Trimesh(b['v'], b['f'][(b['v'][b['f'], 2].min(1) > 1.2)], process=False); fmap = np.nonzero(b['v'][b['f'], 2].min(1) > 1.2)[0]
p, dist, tri = px.closest_point(body, V1[low]); n = body.face_normals[tri]; c = tex(im, np.array([b['uv'][fmap[t]].mean(0) for t in tri])); cloth = (c[:, 0] - c[:, 2]) < 12
sd = ((V1[low] - p) * n).sum(1); push = np.where(cloth & (dist < .05), np.minimum(0, -.005 - sd), 0); print('collar vertices tucked', (push < 0).sum(), 'lowest neck z of skin', V1[low][~cloth, 2].min())
V1[low] += n * push[:, None]
np.savez(D + 'prep.npz', V=V1, D=Dv, eyes=np.array([eyes['l'], eyes['r']]), RE=RE, uvp=uvp, collar=low[cloth])
