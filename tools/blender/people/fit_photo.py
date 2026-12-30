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
far = np.clip((V[:, 1] - .0) / .06, 0, 1); far = far * far * (3 - 2 * far); lo, hi = np.nanmin(L[ok], 0), np.nanmax(L[ok], 0) # behind the ears it stays as it is
X = np.clip(V, lo - .004, hi + .004); S = RBFInterpolator(L[ok], M[ok], smoothing=2e-6, kernel='thin_plate_spline', neighbors=80)(X); out = np.linalg.norm(V - X, axis=1); S *= (np.exp(-(out / .09) ** 2) * (1 - far))[:, None]
V2 = V + S; L2 = L + M; print('moved at most mm', np.linalg.norm(S, axis=1).max() * 1e3); np.savez(D + 'head_src.npz', v=V2, f=F, uv=U, lm=L2)
im = cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255.; t = [0, -.02, 1.63]
cv2.imwrite(D + 'a.jpg', np.hstack([view([(X_, F, U, im)], t, az, 0, 1.6, 14, 560) for az in (0, 60) for X_ in (V, V2)])[..., ::-1])
