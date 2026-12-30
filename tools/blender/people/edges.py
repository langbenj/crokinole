"""Cleans the cloth picture where shirt and T-shirt (or neck) meet: the scan's picture is torn there, white and pink rags on the collar and down the front. Every place of the picture is asked where it lies on him;
which cloth it is follows from the colour of all that lies round it in space; and the shirt gets a worn, stitched hem along the line between them."""
import numpy as np, cv2
from scipy.spatial import cKDTree
from who import D
from ras import raster, interp
def places(S):
    b = np.load(D + 'scan.npz'); v, f, uv = b['v'], b['f'], b['uv']; c = v[f].mean(1); on = (c[:, 2] > .95) & (np.abs(c[:, 0]) < .23); f, uv = f[on], uv[on]
    ids, _, bc = raster(np.stack([uv[..., 0] * S, (1 - uv[..., 1]) * S], 2), np.zeros((len(uv), 3)), S, S); return ids >= 0, interp(ids, bc, v[f].astype(np.float32))
def clean(rgb, nrm):
    """rgb, nrm: 0..255, same size, before the shirt is dyed. Returns both and a mask (0..1) of the hem's stitches and worn edge for after the dyeing."""
    S = rgb.shape[0]; m, X = places(S); L = cv2.cvtColor(rgb.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); P, C = X[m], L[m]
    blue = (C[:, 2] < -7) & (C[:, 0] > 34); tee = (np.abs(C[:, 1]) < 5) & (C[:, 2] > -7) & (C[:, 0] > 55); skin = (C[:, 1] > 9) & (C[:, 0] > 35)
    s = np.random.default_rng(0).permutation(len(P))[:160000]; t = cKDTree(P[s]); lab = np.where(blue, 1., np.where(tee | skin, -1.5, 0.))[s]
    nb = t.query(P, 40, workers=2)[1] if len(P) < 9e5 else np.concatenate([t.query(p, 40, workers=2)[1] for p in np.array_split(P, 8)]); vote = lab[nb].mean(1); vote = vote[s][nb].mean(1); shirt = (vote > 0) | (P[:, 2] > 1.497) # no T-shirt that high: what is white there is the torn inside of the collar
    q = s[~shirt[s]]; d = cKDTree(P[q]).query(P, workers=2)[0] * shirt * 1e3; q2 = s[shirt[s]]; e = cKDTree(P[q2]).query(P, workers=2)[0] * ~shirt * 1e3 # millimetres from the line, on either cloth
    collar = np.clip((P[:, 2] - 1.402) / .008, 0, 1) * np.clip((.128 - np.abs(P[:, 0])) / .012, 0, 1); k = shirt * np.maximum(np.clip((5.5 - d) / 2, 0, 1), collar); good = shirt & blue & (d > 6); mu = C[good].mean(0); dev = C[:, 0] - mu[0]
    out = C.copy(); new = np.stack([mu[0] + np.clip(dev, -6, 4) * .6, np.full(len(C), mu[1]), np.full(len(C), mu[2])], 1); out = C * (1 - k[:, None]) + new * k[:, None]
    g2 = ~shirt & tee & (e > 6); mt = C[g2].mean(0); neck = ~shirt & (P[:, 2] < 1.56) & ~(skin & (P[:, 2] > 1.50)); kt = neck * np.clip((9 - e) / 3, 0, 1); nt = np.stack([mt[0] + np.clip(C[:, 0] - mt[0], -4, 4) * .6, np.full(len(C), mt[1]), np.full(len(C), mt[2])], 1); out = out * (1 - kt[:, None]) + nt * kt[:, None]
    L2 = L.copy(); L2[m] = out; r2 = np.clip(cv2.cvtColor(L2.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255
    kn = np.zeros((S, S), np.float32); kn[m] = np.maximum(k, kt) * .8; kn = kn[..., None]; n2 = nrm * (1 - kn) + np.array([128, 128, 255.]) * kn
    along = (P @ np.array([.35, .2, 1.])) * 1e3; hem = np.zeros((S, S, 2), np.float32); hem[m, 0] = shirt * (np.exp(-((d - .7) / .9) ** 2) - .55 * np.exp(-((d - 2.6) / 1.) ** 2)); hem[m, 1] = shirt * np.exp(-((d - 5.2) / .55) ** 2) * ((along / 3.2) % 1 < .68); print('edges: shirt', shirt.mean(), 'repainted', (k > .5).mean(), (kt > .5).mean(), 'mean', mu, mt); return r2, n2, hem
def sew(rgb, hem): # pale where the edge is worn, darker just inside it, then the thread
    a = rgb.astype(np.float32); w = hem[..., :1]; a = a * (1 + .42 * np.maximum(w, 0) + .5 * np.minimum(w, 0)) + 10 * np.maximum(w, 0); t = hem[..., 1:] * .6; return np.clip(a * (1 - t) + np.array([176, 160, 128.]) * t, 0, 255)
