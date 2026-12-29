"""Teeth and gums made from measurements: every tooth a rounded, tapered block of ordinary human size on an elliptic arch. Blender axes, metres."""
import numpy as np
def _ball(nu, nv):
    u = np.arange(nu) / nu * 2 * np.pi; v = np.linspace(0, np.pi, nv + 1); P = np.array([[np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)] for b in v for a in u])
    return P, np.array([t for i in range(nv) for j in range(nu) for t in ((i * nu + j, (i + 1) * nu + j, (i + 1) * nu + (j + 1) % nu), (i * nu + j, (i + 1) * nu + (j + 1) % nu, i * nu + (j + 1) % nu))])
def _out(P, F): c = P[np.unique(F)].mean(0); a, b, d = P[F[:, 0]] - c, P[F[:, 1]] - c, P[F[:, 2]] - c; return F if (a * np.cross(b, d)).sum() > 0 else F[:, ::-1]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import own
FILL, ROUND, SMALL = own('TEETH', (.985, 4.2, 1)); UNEVEN = own('UNEVEN', 0)
def row(widths, heights, rx, ry, edge, up, fine, seed, gap=0):
    """up = +1 for the upper row (crowns grow upward from the biting edge), -1 for the lower."""
    B, BF = _ball(*((10, 8) if fine else (6, 5))); rg = np.random.default_rng(seed); r2 = np.random.default_rng(seed + 40); th = np.linspace(0, np.pi / 2 * .98, 400); cx, cy = rx * np.sin(th), -ry * np.cos(th); arc = np.r_[0, np.cumsum(np.hypot(np.diff(cx), np.diff(cy)))]; PP, FF, CC = [], [], []; o = 0; S = B / ((np.abs(B) ** ROUND).sum(1, keepdims=True) ** (1 / ROUND))
    for sg in (-1, 1):
        q = gap / 2
        for i, (w, h) in enumerate(zip(widths, heights)):
            w, h = w * SMALL * (1 + UNEVEN * r2.normal() * .5), h * SMALL * (1 + UNEVEN * r2.normal())
            m = q + w / 2; q += w; t = np.interp(m, arc, th); c = np.array([sg * rx * np.sin(t), -ry * np.cos(t), 0]); tan = np.array([sg * rx * np.cos(t), ry * np.sin(t), 0]); tan /= np.linalg.norm(tan); nor = np.array([np.sin(t) * sg / rx, -np.cos(t) / ry, 0]); nor /= np.linalg.norm(nor)
            bite = np.clip((1 - S[:, 2] * up) / 2, 0, 1); wide = .5 * w * FILL * (1 - .16 * (1 - bite)); deep = (.0034 if i < 3 else .0044) * (1 - (.45 if i < 3 else .1) * bite); z = edge + up * h / 2 + S[:, 2] * h / 2 - (0 if i < 3 else .0004 * up) * -1; x = S[:, 0] * wide + rg.normal(0, .025) * (z - edge)
            P = c + nor * (S[:, 1] * deep - .0034)[:, None] + tan * x[:, None] + np.array([0, 0, 1.]) * z[:, None]; PP.append(P); FF.append(_out(P, BF) + o); o += len(P); CC.append(np.interp(m, [0, .016, .03, .05], [1, .92, .6, .3]) * rg.uniform(.97, 1.03) * (.86 + .14 * np.clip(bite * 1.6, 0, 1)))
    return np.concatenate(PP), np.concatenate(FF), np.concatenate(CC)
def gum(rx, ry, z, up):
    t = np.linspace(-1.45, 1.45, 40); a = np.linspace(0, 2 * np.pi, 9)[:-1]; P = np.array([[rx * np.sin(u) * (1 + .10 * np.cos(b)), -ry * np.cos(u) * (1 + .055 * np.cos(b)), z + up * (.0045 * np.sin(b) + .0008 * np.cos(u * 9))] for u in t for b in a]); F = np.array([q for i in range(39) for j in range(8) for q in ((i * 8 + j, i * 8 + (j + 1) % 8, i * 8 + 8 + (j + 1) % 8), (i * 8 + j, i * 8 + 8 + (j + 1) % 8, i * 8 + 8 + j))]); return P, _out(P, F)
UPPER = [.0086, .0068, .0078, .0070, .0067, .0098], [.0104, .0091, .0102, .0086, .0080, .0075]
LOWER = [.0054, .0060, .0069, .0070, .0070, .0106], [.0088, .0090, .0104, .0085, .0080, .0072]
