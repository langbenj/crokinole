"""Skin of the detailed hand onto the opponent's hm08 hands: colour (matched to his face), normal, roughness; forearm continued past the source's cut."""
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from wrap import D
from ras import *
from bake_util import fill, closest
from who import WHO
h = np.load(D + 'handfit.npz'); Z, F, U0 = h['Z'], h['F'], h['U']; U = U0.copy(); arm = U0[..., 0].mean(1) < .2
U[~arm] = (U0[~arm] - [.361, .012]) / [.193, .185] * [.98, .68] + [.01, .31]; U[arm] = (U0[arm] - [.009, .777]) / [.084, .093] * [.68, .28] + [.01, .01]; np.save(D + 'hands_uv.npy', U)
S = 2048; ids, _, bc = raster(np.stack([U[..., 0] * S, (1 - U[..., 1]) * S], 2), np.zeros((len(F), 3)), S, S); m = ids >= 0; T = lambda a: interp(ids, bc, a[F].astype(np.float32)); P, N = T(Z)[m].astype(float), T(normals(Z, F))[m].astype(float); N /= np.linalg.norm(N, axis=1, keepdims=True)
cut = h['v'][:, 2].min() + .018; z = P[:, 2]; over = np.maximum(0, cut - z); per = .038; r = np.mod(over, 2 * per); r = np.where(r > per, 2 * per - r, r); Q = P.copy(); Q[:, 2] = np.where(over > 0, cut + r, z)
im = cv2.imread(D + 'hhand_Image_0.png')[..., ::-1].astype(np.float32) / 255; n0 = normals(h['v'], h['f'])
c = np.r_[0, -.005]; sc = np.where(over > 0, .75, 1.)[:, None]; Q[:, :2] = c + (Q[:, :2] - c) * sc
uv, hn = closest(h['v'], h['f'], h['uv'], n0, Q, N); C = np.zeros((S, S, 3), np.float32); C[m] = tex(im, uv)
lab = cv2.cvtColor(C, cv2.COLOR_RGB2LAB); mu = lab[m].mean(0); tgt = np.array([65., 15.5, 21.] if WHO == 'vera' else [64., 16.5, 19.]); print('hand tone', mu, '->', tgt); lab += (tgt - mu) * [.85, .8, .8]; np.save(D + 'hand_shift.npy', (tgt - mu)); C = np.clip(cv2.cvtColor(lab.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1); C[~m] = 0; C = fill(C, m)
from bake_util import tangent_normal
hf = np.zeros((S, S, 3), np.float32); hf[m] = np.where((over > 0)[:, None], N, hn); NM = tangent_normal(Z, F, U, ids, bc, m, hf, C, .9, 2.2e-5)
from textures import save
save('hands_color', C * 255, 2048, 1024, 88); save('hands_normal', NM, 2048, 512, 88)
t = [0, 0, .04]; cv2.imwrite(D + 'a.jpg', np.hstack([view([(Z, F, U, C)], t, a, 0, 1.3, 15, 600) for a in (0, 180, 90)])[..., ::-1])
