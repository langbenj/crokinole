"""Brings the head source to the proportions of the front photograph: every landmark goes, at its own depth, to where the photograph has it, and the skin between goes along. Run after align_head.py."""
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.interpolate import RBFInterpolator
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from who import D, SRC
from wrap import proj
from ras import view
if not os.path.exists(D + 'head_src0.npz') or 'again' in sys.argv: os.replace(D + 'head_src.npz', D + 'head_src0.npz')
h = np.load(D + 'head_src0.npz'); V, F, U, L = h['v'], h['f'], h['uv'], h['lm']; P = np.load(D + 'photo_lm.npy')[:468, :2]; ok = np.isfinite(L[:, 0])
# no landmark that fell through a lid or a lip onto something deep
med = np.array([np.median(L[ok][j, 1]) for j in cKDTree(L[ok][:, [0, 2]]).query(np.nan_to_num(L[:, [0, 2]]), 9)[1]]); ok &= np.abs(np.nan_to_num(L[:, 1]) - med) < .010
q0 = np.r_[cv2.Rodrigues(np.array([[1, 0, 0], [0, 0, -1.], [0, 1., 0]]))[0].ravel(), 0, 1.62]; q = None
for fl in (5.5, 7.5, 10, 14):
    r = least_squares(lambda q: (proj(np.r_[q, fl], L[ok]) - P[ok]).ravel(), np.r_[q0, fl * .22], loss='soft_l1', f_scale=10)
    if q is None or r.cost < q[0]: q = (r.cost, np.r_[r.x, fl])
q = q[1]; R = cv2.Rodrigues(q[:3])[0]; d = P - proj(q, L); dep = (np.nan_to_num(L) @ R.T + q[3:6])[:, 2]; M = np.c_[d, np.zeros(468)] * (dep / (q[6] * 1000))[:, None] @ R; print('before mm', np.linalg.norm(M[ok], axis=1).mean() * 1e3, 'most', np.linalg.norm(M[ok], axis=1).max() * 1e3, 'camera', q)
OV = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]; M[~ok] = 0
for _ in range(6): M[OV] = (np.roll(M[OV], 1, 0) + 2 * M[OV] + np.roll(M[OV], -1, 0)) / 4 # the outline is only guessed from place to place: its long wave counts
inner = np.setdiff1d(np.nonzero(ok)[0], OV); dd, jj = cKDTree(L[inner]).query(L[OV], 6); M[OV] = .5 * M[OV] + .5 * M[inner][jj].mean(1)
far = np.clip((V[:, 1] - .0) / .06, 0, 1); far = far * far * (3 - 2 * far); lo, hi = np.nanmin(L[ok], 0), np.nanmax(L[ok], 0) # behind the ears it stays as it is
X = np.clip(V, lo - .004, hi + .004); S = RBFInterpolator(L[ok], M[ok], smoothing=3e-4, kernel='thin_plate_spline')(X); out = np.linalg.norm(V - X, axis=1); S *= (np.exp(-(out / .09) ** 2) * (1 - far))[:, None]
V2 = V + S
# the scan's cheeks have grooves that no photograph shows: ironed out over about 8 mm
import scipy.sparse as sp
E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); n = len(V); A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
g = lambda i, r: np.exp(-(np.maximum(0, np.linalg.norm(V2 - L[i], axis=1) - r) / .008) ** 2)[:, None]; k = np.maximum.reduce([g(i, .016) for i in (213, 433, 214, 434, 138, 367, 215, 435, 192, 416)]); mouth = L[[61, 291, 57, 287]]; k = k * np.clip((cKDTree(mouth).query(V2)[0] - .010) / .012, 0, 1)[:, None]; col = V2 * 0; step = np.median(np.linalg.norm(V2[E[:, 0]] - V2[E[:, 1]], axis=1)); its = int((.008 / step) ** 2 * 2); print('iron', its)
for _ in range(min(its, 600)): V2 = V2 + .6 * k * (A @ V2 - V2)
L2 = L + M; print('moved at most mm', np.linalg.norm(S, axis=1).max() * 1e3); np.savez(D + 'head_src.npz', v=V2, f=F, uv=U, lm=L2)
im = cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255.; t = [0, -.02, 1.63]
cv2.imwrite(D + 'a.jpg', np.hstack([view([(X_, F, None, (.8, .62, .54))], t, az, 0, 1.6, 14, 560) for az in (0, 50) for X_ in (V, V2)])[..., ::-1])
