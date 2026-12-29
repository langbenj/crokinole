"""Vera's long hair: how it hangs from head, neck and chest. (work space: Blender axes, metres, eyes 1.644 m up, z of the shoulders about 1.40)

Plan for the bust scan:
 1. align_head.py's way: landmarks of the bust onto the head's, so that shell, face and shirt share one place.
 2. shell: grey faces of the bust over the collar, thinned like the short hair (split.py: high about 16000 triangles, low 7000), kept with the scan's own uv, colour and normals. Hair that lies
    behind the back is thinned hardest: nobody sees it. What the head scan has of hair is not used.
 3. clear(): every point of the shell at least 4 mm outside shirt and neck, eased over 3 cm, so that it lies on the shoulder instead of in it.
 4. cards (hair.py): along the hairline and temples as for the others; along the open lower edge and the two front borders long thin ones, so that no edge of the shell is ever seen as an edge.
 5. weights(): below, for shell and cards alike. After skinning in the game's leaned, nodded and turned poses: measure() for stretch and for depth under the shirt.
"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D, TEX
ease = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def grey(c, cen):
    """Which faces of the bust are hair, by their colour (n x 3, 0..1) and place. Skin is much redder than blue, the t-shirt nearly black and bluish."""
    hi, lo = c.max(1), c.min(1); lum = c @ [.3, .59, .11]; brow = (cen[:, 1] < -.068) & (cen[:, 2] < 1.695) & (cen[:, 2] > 1.52) & (np.abs(cen[:, 0]) < .066)
    return ((hi - lo) < .30 * hi + .012) & ~((lum < .17) & (c[:, 2] > c[:, 0] - .012)) & ~brow
def bust(D):
    """head_src.npz with its hair told from its skin: v, f, uv, hair (per face)."""
    import cv2; from ras import tex
    h = np.load(D + 'head_src.npz'); v, f, uv = h['v'], h['f'], h['uv']; c = tex(cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255., uv.mean(1)); g0 = grey(c, v[f].mean(1)); g = g0
    for _ in range(3): n, k = np.zeros(len(v)), np.zeros(len(v)); [np.add.at(n, f[:, i], g) for i in range(3)]; [np.add.at(k, f[:, i], 1) for i in range(3)]; g = (n / np.maximum(k, 1))[f].mean(1) > .5
    red = (c[:, 0] - c[:, 2]) > .24 * c[:, 0] + .10; dark = (c @ [.3, .59, .11] < .15) & (c[:, 2] > c[:, 0] - .012)
    return v, f, uv, g & ~red & ~(dark & (v[f][..., 2].mean(1) < 1.50)), g, c
def weights(P, J):
    """Columns head, neck_01, spine_03. By height alone at any one place round the head, so a lock shears a little and never tears. Behind the neck it lets go of the head sooner: there a nod would lift it off the back."""
    H, N = np.asarray(J['head'], float), np.asarray(J['neck_01'], float); z = P[:, 2]; behind = ease(P[:, 1], H[1] - .01, H[1] + .07)[:, None]
    top, low = H[2] + .015, N[2] - .050 # as far up as the ear lobe it is the skull's; at the collar bone it lies on the chest
    k = np.clip((top - z) / (top - low), 0, 1); k = k * k * (3 - 2 * k); k = k[:, None]
    chest = np.clip(k * (1 + .25 * behind) , 0, 1) ** 1.35; head = (1 - k) ** 1.6 * (1 - .15 * behind * k); neck = 1 - chest - head
    neck = np.maximum(neck, 0); W = np.hstack([head, neck, chest]); return W / W.sum(1, keepdims=True)
def tips(V, F, fray, solid, rg, HI):
    """Soft ends: strands that begin well up in a lock of the laid shell, follow it down and run out below it, narrower and narrower."""
    from scipy.spatial import cKDTree
    e = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); P, PF, PU, PN, PC, K = [], [], [], [], [], []; o = 0; key, inv = np.unique(np.round(V, 5), axis=0, return_inverse=True); e = np.sort(inv.ravel()[e], 1); ue, n = np.unique(e, axis=0, return_counts=True); b = np.unique(ue[n == 1]); fr = np.zeros(len(key)); fr[inv.ravel()] = fray; b = b[(fr[b] > .55) & (key[b, 1] < .10)]
    low = key[fr > 0]; t = cKDTree(key[key[:, 2] < 1.56]); kv = key[key[:, 2] < 1.56]; pts = []
    for i in rg.permutation(b):
        if not pts or np.min(np.linalg.norm(np.array(pts) - key[i], axis=1)) > (.0030 if HI else .0055): pts.append(key[i])
    for p in pts:
        for _ in range(3 if HI else 2):
            q = p + rg.normal(size=3) * [.003, .002, .002]; up = [q]; h = rg.uniform(.05, .105)
            while up[-1][2] < p[2] + h:
                c = kv[t.query_ball_point(up[-1] + [0, 0, .013], .013)]; c = c[c[:, 2] > up[-1][2] + .005] if len(c) else c
                if not len(c): break
                g = solid.at(c)[1]; w = np.exp(((c - c.mean(0)) * g).sum(1) / .004) * np.exp(-np.linalg.norm(c[:, :2] - up[-1][:2], axis=1) / .006); up.append((c * w[:, None]).sum(0) / w.sum())
            if len(up) < 4: continue
            up = np.array(up)[::-1]; d = up[-1] - up[max(0, len(up) - 4)]; d /= np.linalg.norm(d); d = d * [.5, .5, 1]; ln = rg.uniform(.012, .050); s = np.linspace(0, 1, 5)[1:]; side = rg.normal() * .006; tail = q + d * ln * s[:, None] + np.c_[side * s ** 2, np.zeros(4), np.zeros(4)]; L = np.r_[up, tail]
            for _ in range(4): L[1:-1] = .5 * L[1:-1] + .25 * (L[:-2] + L[2:])
            a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; m = 8 if HI else 6; u = np.linspace(0, a[-1], m); L = np.stack([np.interp(u, a, L[:, j]) for j in range(3)], 1); dd, g = solid.at(L); g[:, 2] *= .3; g /= np.linalg.norm(g, axis=1, keepdims=True); lift = rg.uniform(.0010, .0042); L = L + g * (np.maximum(0, .0085 - dd) + lift)[:, None]
            T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); sd = np.cross(T, g); sd /= np.linalg.norm(sd, axis=1, keepdims=True); tw = rg.normal() * .25; sd = sd * np.cos(tw) + g * np.sin(tw); r = np.linspace(0, 1, m); wd = rg.uniform(.008, .015) * (1 - .62 * r ** 1.5); P.append(np.r_[L - sd * wd[:, None] / 2, L + sd * wd[:, None] / 2]); PN.append(np.r_[g, g]); tl = rg.integers(3, 8); ty, tx = divmod(tl, 4); v0 = 1 - (ty + 1) / 2 + .004
            PU.append(np.c_[np.r_[np.full(m, (tx + .03) / 4), np.full(m, (tx + .97) / 4)], np.r_[v0 + r * .49, v0 + r * .49]]); PC.append(np.full(2 * m, rg.uniform(.74, .96))); PF += [x for i in range(m - 1) for x in ([o + i, o + m + i, o + m + i + 1], [o + i, o + m + i + 1, o + i + 1])]; o += 2 * m
    print('soft tips', len(P)); return dict(V=np.concatenate(P), F=np.array(PF), U=np.concatenate(PU), N=np.concatenate(PN), C=np.concatenate(PC))
def comb(P):
    """The ends in front swing in under the tips of the collar in the scan; here they hang straight on from the lock over them."""
    k = ease(1.50 - P[:, 2], 0, .07) * ease(.03 - P[:, 1], 0, .04); a = np.abs(P[:, 0]); O = P.copy(); O[:, 0] += np.sign(P[:, 0]) * (np.maximum(a, .096 + (a - .055) * .85) - a) * k; return O
def pose(P, W, J, head, neck):
    """What the skinning does: head and neck turned (rotation matrices, both in the room's axes), the chest still."""
    H, N = np.asarray(J['head'], float), np.asarray(J['neck_01'], float); H1 = N + neck @ (H - N)
    return W[:, :1] * ((P - H) @ head.T + H1) + W[:, 1:2] * ((P - N) @ neck.T + N) + W[:, 2:] * P
def measure(P, Q, E): a = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); b = np.linalg.norm(Q[E[:, 0]] - Q[E[:, 1]], axis=1); r = b / a; return np.percentile(r, [0, 1, 50, 99, 100])
def clear(P, trimesh_body, gap=.004, reach=.03):
    """Lifts points that lie in or too near the clothes to `gap` over them."""
    import trimesh; p, d, t = trimesh.proximity.closest_point(trimesh_body, P); n = trimesh_body.face_normals[t]; s = ((P - p) * n).sum(1); need = np.where(d < reach, np.maximum(0, gap - s), 0); return P + n * need[:, None]
def cut(D):
    """split.py has made one even skin of the whole bust (hairmesh.npz: every groove between strands closed); here the hair is told from the rest and single hairs, now wires, are left out."""
    from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    v, f, uv, _, _, _ = B_ = bust(D); g = B_[3]; h = np.load(D + 'hairmesh.npz'); V, F = h['v'], h['f']; j = cKDTree(v[f].mean(1)).query(V[F].mean(1), 9)[1]; k = g[j].mean(1) > .4; import trimesh; m0 = trimesh.Trimesh(v, f, process=False); ix = np.nonzero(k)[0]; k[ix] = g[trimesh.proximity.closest_point(m0, V[F[ix]].mean(1))[2]] # skin and t-shirt have big faces: ask the surface, not the nearest middle
    for _ in range(3): n, c = np.zeros(len(V)), np.zeros(len(V)); [np.add.at(n, F[:, i], k) for i in range(3)]; [np.add.at(c, F[:, i], 1) for i in range(3)]; k = (n / np.maximum(c, 1))[F].mean(1) > .5
    n = np.array([len(x) for x in cKDTree(V).query_ball_point(V, .009)]); lone = n[F].mean(1) < .62 * np.median(n); print('wires', (lone & k).sum(), 'of', k.sum()); k &= ~lone
    e = np.r_[F[k][:, [0, 1]], F[k][:, [1, 2]]]; c = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(V), len(V))), directed=False)[1][F[:, 0]]; u, m = np.unique(c[k], return_counts=True); k &= np.isin(c, u[m > 600]); print('hair faces', k.sum(), 'parts', np.sort(m)[::-1][:6]); np.savez(D + 'haircut.npz', v=V, f=F[k], full=f[g])
def bake(D, out):
    """Colour and strands of the bust onto the new, orderly unwrapping of both thinned shells."""
    import cv2; from PIL import Image; from ras import raster, interp, tex, normals, view; from bake_util import fill, closest, tangent_normal
    h, s = np.load(D + 'head_src.npz'), np.load(D + 'split.npz'); im, nm = (cv2.imread(D + n)[..., ::-1].astype(np.float32) / 255 for n in ('hhead_Image_0.png', 'hhead_normal.png')); k0 = bust(D); keep = k0[3]; f0, u0 = h['f'][keep], h['uv'][keep]; n0 = normals(h['v'], h['f'])
    for k, tag, S, Sn in (('hair', 'high', 2048, 2048), ('hairlo', 'low', 1024, 512)):
        V, F, U = s[k + '_V'], s[k + '_F'], s[k + '_U']; B = 2048; ids, _, bc = raster(np.stack([U[..., 0] * B, (1 - U[..., 1]) * B], 2), np.zeros((len(F), 3)), B, B); m = ids >= 0; T = lambda a: interp(ids, bc, a[F].astype(np.float32)); P, N = T(V)[m].astype(float), T(normals(V, F))[m].astype(float); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        uv, hn = closest(h['v'], f0, u0, n0, P, N)
        import trimesh; tm = trimesh.Trimesh(h['v'], f0, process=False); tr, ry, lo_ = tm.ray.intersects_id(P + N * .009, -N, multiple_hits=False, return_locations=True); ok = np.linalg.norm(lo_ - P[ry], axis=1) < .016; tr, ry, lo_ = tr[ok], ry[ok], lo_[ok]; bb = trimesh.triangles.points_to_barycentric(tm.triangles[tr], lo_)[..., None]; uv[ry] = (u0[tr] * bb).sum(1); hn[ry] = (n0[f0[tr]] * bb).sum(1); print('seen from outside', len(ry) / len(P)) # the outermost strand, as an eye would see it
        C = np.zeros((B, B, 3), np.float32); C[m] = tex(im, uv); H = np.zeros((B, B, 3), np.float32); H[m] = hn
        lab = cv2.cvtColor(C, cv2.COLOR_RGB2LAB); z = np.zeros((B, B), np.float32); z[m] = P[:, 2]; low = ease(1.62 - z, 0, .16)[..., None].astype(np.float32) # silver all the way down: the scan's lengths had gone brown and dark
        lum = lab[..., :1]; mu = lum[m].mean(); lab = np.concatenate([(lum - mu) * 1.12 + mu + 15 + 7 * low, lab[..., 1:] * (.70 - .45 * low) + np.array([1.2, -2.2], np.float32)], 2); red_ = np.clip((lab[..., 1:2] - 4) / 6, 0, 1); lab = lab * (1 - red_) + red_ * np.concatenate([np.minimum(lab[..., :1] * .9, 58), np.minimum(lab[..., 1:2], 3.5), np.minimum(lab[..., 2:], 9)], 2) # at the hairline skin shines through in the scan
        C = np.clip(cv2.cvtColor(lab.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1); print(tag, 'mean L', mu, 'cover', m.mean()); C = fill(C, m)
        NM = tangent_normal(V, F, U, ids, bc, m, H, C, .75, 2.2e-5)
        for n, a, q, z_ in (('hair_color', C * 255, 84, S), ('hair_normal', NM, 82, Sn)): Image.fromarray(np.clip(cv2.resize(a, (z_, z_), interpolation=cv2.INTER_AREA) if z_ != B else a, 0, 255).astype(np.uint8)).save(f'{out}{n}_{tag}.webp', quality=q, method=4)
        if tag == 'high': cv2.imwrite(D + 'a.jpg', np.hstack([view([(V, F, U, C)], [0, 0, 1.55], a, 0, 1.6, 20, 620, cull=False) for a in (0, 50, 180)])[..., ::-1])
class Solid:
    """Shirt and neck filled up, as a field of distances (metres, below zero inside): hair is laid over this, not over single sheets of cloth."""
    def __init__(s, meshes, lo, hi, step=.003, axis=(0, .02), sweep=22):
        from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur; import trimesh
        s.lo, s.h = np.array(lo, float), step; n = np.ceil((np.array(hi) - lo) / step).astype(int); V = np.concatenate([m[0] for m in meshes]); o = 0; F = []
        for v, f in meshes: F.append(f + o); o += len(v)
        m = trimesh.Trimesh(V, np.concatenate(F), process=False); az = np.radians(np.arange(0, 360, 1.5)); zs = lo[2] + (np.arange(n[2]) + .5) * step; O = np.array([[axis[0], axis[1], z] for z in zs for a in az]); Dn = np.array([[np.cos(a), np.sin(a), 0] for z in zs for a in az])
        loc, ray, _ = m.ray.intersects_location(O, Dn, multiple_hits=True); R = np.zeros(len(O)); np.maximum.at(R, ray, np.hypot(loc[:, 0] - axis[0], loc[:, 1] - axis[1])); R = R.reshape(len(zs), len(az))
        # the open collar ends in two free edges: hair must lie before them, not half inside. So the form reaches on past an edge, and eases off
        from scipy.ndimage import maximum_filter1d as mx, gaussian_filter as gf; hi_ = (zs > 1.40)[:, None]; Rc = np.minimum(R, .112); wide_ = gf(mx(mx(Rc, 2 * int(sweep / 1.5) + 1, axis=1, mode='wrap'), 7, axis=0), (3, 4), mode=('nearest', 'wrap')); near_ = np.minimum(wide_, R + .055); R = np.where(hi_, np.maximum(R, near_), R)
        X, Y = np.meshgrid(lo[0] + (np.arange(n[0]) + .5) * step, lo[1] + (np.arange(n[1]) + .5) * step, indexing='ij'); r = np.hypot(X - axis[0], Y - axis[1]); j = (np.degrees(np.arctan2(Y - axis[1], X - axis[0])) % 360 / 1.5).astype(int) % len(az); ins = np.stack([r < R[k][j] for k in range(len(zs))], 2)
        s.d = blur((edt(~ins) - edt(ins)) * step, 1.2); s.g = np.stack(np.gradient(s.d, step), 3)
    def at(s, P):
        from scipy.ndimage import map_coordinates as mc; c = ((P - s.lo) / s.h - .5).T; top = np.array(s.d.shape) - 1; d = mc(s.d, c, order=1, mode='nearest'); out = ((c < 0) | (c > top[:, None])).any(0); g = np.stack([mc(s.g[..., i], c, order=1, mode='nearest') for i in range(3)], 1); d[out] = 1; return d, g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
    def over(s, P, gap, soft=.016, it=10):
        """P moved so that nothing is nearer than gap; neighbours come along, so locks keep their shape."""
        from scipy.spatial import cKDTree; Q = P.copy(); t = cKDTree(P); dd, jj = t.query(P, 40, distance_upper_bound=.05); jj = np.minimum(jj, len(P) - 1); w = np.where(np.isfinite(dd), np.exp(-(np.where(np.isfinite(dd), dd, 0) / soft) ** 2), 0); w /= w.sum(1, keepdims=True)
        for _ in range(it): d, g = s.at(Q); M = g * np.maximum(0, gap - d)[:, None]; A = (M[jj] * w[..., None]).sum(1); Q = Q + np.where(np.linalg.norm(A, axis=1, keepdims=True) > np.linalg.norm(M, axis=1, keepdims=True), A, M) * .8
        for _ in range(3): d, g = s.at(Q); Q = Q + g * np.maximum(0, gap - d)[:, None]
        return Q
if __name__ == '__main__' and sys.argv[1:] == ['cut']: cut(D)
elif __name__ == '__main__' and sys.argv[1:] == ['bake']: bake(D, TEX)
elif __name__ == '__main__': # a curtain of the right size, through every way she can hold her head
    from scipy.spatial.transform import Rotation as R
    J = dict(head=[0, 0, 1.598], neck_01=[0, .046, 1.476]); nz, na = 40, 60; z = np.linspace(1.68, 1.28, nz); a = np.radians(np.linspace(35, 325, na)); P = np.array([[np.sin(t) * (.085 + .02 * ease(1.6 - q, 0, .25)), -np.cos(t) * (.095 + .02 * ease(1.6 - q, 0, .25)) + .02, q] for q in z for t in a])
    E = np.array([(i * na + j, i * na + na + j) for i in range(nz - 1) for j in range(na)] + [(i * na + j, i * na + j + 1) for i in range(nz) for j in range(na - 1)]); W = weights(P, J)
    for n, x in dict(turned=[0, 0, .75], nod=[.35, 0, 0], up=[-.2, 0, 0], tilt=[0, .3, 0], all=[.25, .2, .55]).items():
        h, k = R.from_rotvec(x).as_matrix(), R.from_rotvec(np.multiply(x, .55)).as_matrix(); Q = pose(P, W, J, h, k); rad = np.hypot(Q[:, 0], Q[:, 1] - .02) / np.hypot(P[:, 0], P[:, 1] - .02); print(f'{n:7s} stretch min/1%/50%/99%/max', measure(P, Q, E).round(2), 'narrowest', rad.min().round(2))
