"""The detailed hand mesh gets hm08's finger skeleton and weights; the opponent's hm08 hands get its form and skin in return."""
import sys, os, numpy as np, cv2, trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mediapipe as mp, scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro
from wrap import D
from who import own
from ras import *
h = np.load(D + 'hhand.npz'); key, inv = np.unique(np.round(h['v'], 5), axis=0, return_inverse=True); v, f, uv = key, inv.ravel()[h['f']], h['uv']; g = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, uv = f[g], uv[g]
img = cv2.imread(D + 'hhand_Image_0.png')[..., ::-1] / 255.; SZ = 1200
im = view([(v, f, uv, img)], [0, 0, 0], 0, 0, 8, 16, SZ); r = mp.solutions.hands.Hands(static_image_mode=True, max_num_hands=1, min_detection_confidence=.2).process(im); L = np.array([(p.x * SZ, p.y * SZ) for p in r.multi_hand_landmarks[0].landmark])
fo = SZ / 2 / np.tan(np.radians(8)); d = np.stack([(L[:, 0] - SZ / 2) / fo, np.ones(21), -(L[:, 1] - SZ / 2) / fo], 1); m = trimesh.Trimesh(v, f, process=False); P = np.zeros((21, 3))
for i in range(21):
    loc = m.ray.intersects_location([[0, -8., 0]], [d[i]], multiple_hits=True)[0]; loc = loc[np.argsort(loc[:, 1])]; P[i] = (loc[0] * .56 + loc[1] * .44) if len(loc) > 1 else loc[0]
tips = []
for i, a in ((4, 3), (8, 7), (12, 11), (16, 15), (20, 19)): ax = P[i] - P[a]; ax /= np.linalg.norm(ax); q = v[np.linalg.norm(v - P[i], axis=1) < .14]; tips.append(P[i] + ax * ((q - P[i]) @ ax).max())
k = own('HAND', .185) / np.linalg.norm(tips[2] - P[0]); W0 = P[0].copy(); T = lambda x: (x - W0) * k; v = T(v); P = T(P); tips = T(np.array(tips)); print('hand scale', k, 'index tip width mm', np.ptp(v[np.abs(v[:, 2] - (tips[1][2] - .012)) < .002][np.linalg.norm(v[np.abs(v[:, 2] - (tips[1][2] - .012)) < .002] - tips[1], axis=1) < .02][:, 0]) * 1e3, 'forearm to', v[:, 2].min())
JH = {'hand': np.zeros(3), 'lowerarm': np.array([0, .004, -.262 * own('HAND', .185) / .185])}; JH['hand'][1] = P[0][1]
for n, ids, t in (('thumb', (1, 2, 3), 0), ('index', (5, 6, 7), 1), ('middle', (9, 10, 11), 2), ('ring', (13, 14, 15), 3), ('pinky', (17, 18, 19), 4)):
    for a, i in enumerate(ids): JH[f'{n}_0{a + 1}'] = P[i]
    JH[f'{n}_04'] = tips[t]
# the flexion axis runs nearer the back of a finger than its middle, and knuckle joints sit deeper than the crease above them
s = np.load(D + 'hands.npz' if os.path.exists(D + 'hands.npz') else '/tmp/crok-people/hands.npz'); names = list(s['names']); X, F0, U0, Wm, J = s['V'], s['F'], s['U'], s['W'], dict(zip(s['names'], s['J'])); R_ = X[:, 0] < 0; u = np.nonzero(R_)[0]; ix = -np.ones(len(X), int); ix[u] = np.arange(len(u)); ft = R_[F0].all(1); X, F, U, Wm = X[u], ix[F0[ft]], U0[ft], Wm[u]
def basis(a, b): a = a / np.linalg.norm(a); b = b - a * (a @ b); b /= np.linalg.norm(b); return np.stack([a, b, np.cross(a, b)], 1)
def frames(J, suf):
    j = lambda n: np.array(J[n + suf]); fwd = (j('index_01') + j('middle_01') + j('ring_01')) / 3 - j('hand'); rad = j('index_01') - j('pinky_01'); back = np.cross(basis(fwd, rad)[:, 0], basis(fwd, rad)[:, 1]); out = {}
    for n in ('lowerarm', 'hand') + tuple(f'{d_}_0{i}' for d_ in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)):
        nx = 'hand' if n == 'lowerarm' else 'middle_01' if n == 'hand' else n[:-1] + str(int(n[-1]) + 1); a = j(nx) - j(n); ref = back if not n.startswith('thumb') else back + .9 * rad / np.linalg.norm(rad); out[n] = (j(n), basis(a, ref), np.linalg.norm(a))
    return out
A, B = frames(J, '_r'), frames(JH, ''); M = {}
for n in A: c0, b0, l0 = A[n]; c1, b1, l1 = B[n]; M[n + '_r'] = (b1 @ np.diag([l1 / l0, 1, 1]) @ b0.T, c0, c1)
M['lowerarm_twist_r'] = M['lowerarm_r']; keep = [i for i, n in enumerate(names) if n in M]; wk = Wm[:, keep]; wk /= wk.sum(1, keepdims=True); Mb = np.einsum('ij,jkl->ikl', wk, np.stack([M[names[i]][0] for i in keep])); tb = wk @ np.stack([M[names[i]][2] - M[names[i]][0] @ M[names[i]][1] for i in keep]); Y = np.einsum('nij,nj->ni', Mb, X) + tb
# fit hm08's hand to the detailed one
scan = trimesh.Trimesh(v, f, process=False); sn = scan.face_normals; E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); n = len(Y); Lp = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); Lp = sp.diags(np.asarray(Lp.sum(1)).ravel()) - Lp; Z = Y.copy(); bot = v[:, 2].min()
for lam in (30, 10, 4, 1.5, .6, .25):
    N = normals(Z, F); p, dist, tri = trimesh.proximity.closest_point(scan, Z); w = (dist < .02) * np.clip((N * sn[tri]).sum(1), 0, 1) ** 2 * np.clip((Z[:, 2] - bot - .004) / .02, 0, 1); Z += spl.splu((sp.diags(w + 1e-5) + lam * .05 * Lp @ Lp + lam * .01 * Lp).tocsc()).solve(w[:, None] * (p - Z)); print(lam, 'mm', (dist * w).sum() / w.sum() * 1e3)
back0 = np.einsum('nij,nj->ni', np.linalg.inv(Mb), Z - tb)
# weights for the detailed hand
N = normals(v, f); t = cKDTree(Z); d_, j_ = t.query(v, 6); nz = normals(Z, F); w = 1 / (d_ + .0008) ** 2 * np.clip((N[:, None] * nz[j_]).sum(2) + .3, .02, None); w /= w.sum(1, keepdims=True); WH = (wk[j_] * w[..., None]).sum(1); e = np.unique(np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1), axis=0); Ad = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v), len(v))).tocsr(); dg = sp.diags(1 / np.maximum(np.asarray(Ad.sum(1)).ravel(), 1))
for _ in range(16): WH = .35 * WH + .65 * (dg @ Ad @ WH)
np.savez(D + 'hands_w.npz', W=wk); np.savez(D + 'handfit.npz', v=v, f=f, uv=uv, W=WH, bones=np.array([names[i] for i in keep]), JH=np.array([JH.get(names[i][:-2], JH['hand'] / 2 + JH['lowerarm'] / 2) for i in keep]), tips=tips, Z=Z, F=F, U=U, back0=back0, u=u)
cv2.imwrite(D + 'a.jpg', np.hstack([view([(v, f, uv, img)], [0, 0, .06], a, 0, 1.3, 13, 480) for a in (0, 180)] + [view([(Z, F, None, (.85, .65, .55))], [0, 0, .06], a, 0, 1.3, 13, 480) for a in (0, 180)])[..., ::-1])
