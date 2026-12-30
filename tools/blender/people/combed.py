"""Short combed hair: one smooth shell over the skull, unrolled from the crown into a single picture, with every strand drawn along the way the hair lies and ending by itself at the hairline.
The scan says where hair is and how high it stands; everything finer is made here. P combed.py: shell for split.npz, picture and relief for textures.py, loose hairs (cards.npz) for assemble.py."""
import os, sys, numpy as np, cv2, numba as nb
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from who import D, own
from ras import raster, interp, normals, tex
C0 = np.array([0, .02, 1.655]); TH = 2.35; nz = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12); bl = lambda a, s: cv2.GaussianBlur(np.asarray(a, np.float32), (0, 0), s); sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
POLE = nz(np.array([.0, .28, 1.])); EX = nz(np.cross([0, 1., 0], POLE)); EY = np.cross(POLE, EX) # the seamless middle of the picture lies near the crown
def chart(P): # share of the picture, x to the right and y down
    d = nz(P - C0); th = np.arccos(np.clip(d @ POLE, -1, 1)); s = np.stack([d @ EX, d @ EY], -1); s = s / (np.linalg.norm(s, axis=-1, keepdims=True) + 1e-9); return .5 + s * (th / TH)[..., None] * .5
def rays(S): y, x = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; r = np.hypot(x, y) + 1e-9; th = np.minimum(r, 1.3) * TH; return (np.cos(th)[..., None] * POLE + np.sin(th)[..., None] * ((x / r)[..., None] * EX + (y / r)[..., None] * EY)), r < .97
def lay(V, F, S): # outermost surface in every direction
    p = chart(V)[F] * S; ok = np.linalg.norm(p[:, 0] - p[:, 1], axis=1) + np.linalg.norm(p[:, 0] - p[:, 2], axis=1) < S * .2; F = F[ok]; r = np.linalg.norm(V - C0, axis=1); ids, z, bc = raster(p[ok], -r[F], S, S); return ids, np.where(ids >= 0, -z, 0).astype(np.float32), bc, ok
@nb.njit(parallel=True)
def drawn(N, W, m, n):
    O = np.zeros_like(N); H = N.shape[0]
    for y in nb.prange(H):
        for x in range(H):
            if not m[y, x]: continue
            a = 0.; k = 0.
            for sg in (-1., 1.):
                px, py = float(x), float(y)
                for i in range(n):
                    ix, iy = int(px + .5), int(py + .5)
                    if ix < 0 or iy < 0 or ix >= H or iy >= H or not m[iy, ix]: break
                    w = 1. - i / n; a += N[iy, ix] * w; k += w; px += W[iy, ix, 0] * sg; py += W[iy, ix, 1] * sg
            O[y, x] = a / np.sqrt(k + 1e-6)
    return O
def flow(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; PART = .043; left = sm((x - PART) / .010 + .5)[..., None]; top = sm((z - 1.712) / .035)[..., None]; one = np.ones_like(x)
    side = np.stack([np.sign(x) * .05, .62 * one, -.80 * one], -1); over = np.array([-.88, .36, .05]) * (1 - left) + np.array([.80, .40, -.35]) * left; fr = sm((-.040 - y) / .035)[..., None]; over = over * (1 - fr) + (np.array([-.72, .40, .50]) * (1 - left) + np.array([.55, .45, .45]) * left) * fr
    t = side * (1 - top) + over * top; cr = np.array(own('CROWN')); r = P - cr; r = r + np.cross([0, 0, 1.], r) * .5; r = nz(r) + [0, 0, -.45]; k = sm((y - cr[1] + .045) / .055)[..., None]; k = k * (1 - .6 * sm((1.70 - z) / .05)[..., None]); return t * (1 - k) + r * k
def main():
    h = np.load(D + 'head_src.npz'); V, F, U = h['v'], h['f'], h['uv']; hs = np.load(D + 'head_sub.npz'); q = hs['Q'][~hs['inner']]; HV = hs['V']; HF = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    c = np.mean([tex(cv2.imread(D + 'hhead_Image_0.png')[..., ::-1] / 255., (U * np.array(k)[:, None]).sum(1)) for k in ((.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7))], 0); cen = V[F].mean(1); lum = c @ [.3, .59, .11]; hair = (lum < .47) & (cen[:, 2] > 1.52) & ~((cen[:, 1] < -.075) & (cen[:, 2] < 1.70)) & ((cen[:, 1] > -.055) | (cen[:, 2] > 1.70)); warm = c[:, 0] - c[:, 2]; hair &= warm > .02
    S = 1024; ids, R, F_, ok = lay(V, F, S); is_h = np.zeros((S, S), np.float32); is_h[ids >= 0] = hair[ok][ids[ids >= 0]]; d, inside = rays(S); hid, RS, hb_, hok = lay(HV, HF, S); hu = interp(hid, hb_, np.r_[hs['uv'][~hs['inner']][:, [0, 1, 2]], hs['uv'][~hs['inner']][:, [0, 2, 3]]][hok].astype(np.float32)); fc_ = cv2.imread(D + 'head_color.png', cv2.IMREAD_REDUCED_COLOR_2)[..., ::-1].astype(np.float32) / 255; dark = bl(cv2.cvtColor(np.ascontiguousarray(tex(fc_, hu)).astype(np.float32), cv2.COLOR_RGB2LAB)[..., 0], 1.5) < 47; RS = np.where(RS > 0, RS, np.where(R > 0, R - .008, .10)); RS = bl(RS, 2).astype(np.float64)
    PS = C0 + d * RS[..., None]; is_h[dark & (hid >= 0) & (PS[..., 2] > 1.662) & (PS[..., 1] < .0) & (cv2.dilate(is_h, np.ones((49, 49))) > 0)] = 1 # the hairline of the photograph, where it comes further in than the scan's
    P = C0 + d * np.where(is_h * (R < RS) > 0, RS, R)[..., None]; line = np.interp(P[..., 2], *own('SIDEBURN')); is_h[(np.abs(P[..., 0]) > .050) & (P[..., 2] < 1.662) & (P[..., 1] < line)] = 0; is_h[(ids < 0) | (P[..., 2] < 1.535)] = 0
    m = bl(cv2.morphologyEx(cv2.morphologyEx(is_h, cv2.MORPH_CLOSE, np.ones((9, 9))), cv2.MORPH_OPEN, np.ones((9, 9))), 5) > .5; n, lb, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8)); m = lb == 1 + st[1:, 4].argmax(); m = m | (lambda q: np.isin(q[1], 1 + np.nonzero(q[2][1:, 4] < 4000)[0]))(cv2.connectedComponentsWithStats((~m).astype(np.uint8))) # one piece without holes
    mm = 2 * TH * .118 / S * 1e3; e = (cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((~m).astype(np.uint8), cv2.DIST_L2, 5)) * mm; e = bl(e, 3); cv2.imwrite(D + 'comb_mask.png', np.dstack([m, is_h, ids >= 0]).astype(np.uint8) * 255); print('hair share', m.mean(), 'mm a dot', mm)
    w = m.astype(np.float32); Rh = np.where(m, np.maximum(R, RS), 0); R = np.maximum(R, RS); g = 5.5; Rb = bl(Rh, g) / (bl(w, g) + 1e-3); hi = np.where(m, np.maximum(R - Rb, 0), 0); Rb = Rb + bl(hi, g) / (bl(w, g) + 1e-3) * .7 - own('HAIR_IN', .006); up = np.maximum(Rb - RS, .0022); up = bl(up * w, 5) / (bl(w, 5) + 1e-3); R2 = RS + .0012 + (up + .0004) * sm((e + 2.) / 9.) ** .8; R2 = bl(R2, 1.6); P = C0 + d * R2[..., None]
    np.savez(D + 'comb.npz', e=e.astype(np.float32), P=P.astype(np.float32))
    # --- the shell: an even net
    for tag, n in (('hair', 124), ('hairlo', 82)):
        g_ = (np.arange(n + 1) / n) * (S - 1); at = lambda a: cv2.remap(np.asarray(a, np.float32), *np.meshgrid(g_.astype(np.float32), g_.astype(np.float32)), cv2.INTER_LINEAR); PV = at(P).reshape(-1, 3).astype(float); ev = at(e).ravel(); uv = np.stack(np.meshgrid((g_ + .5) / S, 1 - (g_ + .5) / S), -1).reshape(-1, 2); i = np.arange(n * (n + 1)).reshape(n, n + 1)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + n + 2, i + n + 1], 1); Q = Q[(ev[Q].max(1) > -.5) & (PV[Q][..., 2].min(1) > 1.528)]; T = np.r_[Q[:, [0, 2, 1]], Q[:, [0, 3, 2]]]; N = normals(PV, T); flip = (N[T[:, 0]] * (PV[T[:, 0]] - C0)).sum(1).mean() < 0; T = T[:, ::-1] if flip else T; u = np.unique(T); k = -np.ones(len(PV), int); k[u] = np.arange(len(u)); out[tag + '_V'], out[tag + '_F'], out[tag + '_U'] = PV[u], k[T], uv[T]; print(tag, len(T))
    np.savez(D + 'comb_mesh.npz', **out)
    # --- the picture
    S2 = 2048; P2 = cv2.resize(P.astype(np.float32), (S2, S2), interpolation=cv2.INTER_CUBIC).astype(np.float64); e2 = cv2.resize(e.astype(np.float32), (S2, S2)); N2 = nz(np.cross(np.gradient(P2, axis=1), np.gradient(P2, axis=0))); N2 *= np.sign((N2 * (P2 - C0)).sum(2, keepdims=True)); t = flow(P2); t = nz(t - N2 * (t * N2).sum(2, keepdims=True)); px, py = np.gradient(P2, axis=1), np.gradient(P2, axis=0); a, b, c_ = (px * px).sum(2), (px * py).sum(2), (py * py).sum(2); det = a * c_ - b * b + 1e-24; x, y = (t * px).sum(2), (t * py).sum(2); W = np.stack([(c_ * x - b * y) / det, (a * y - b * x) / det], 2); size = np.sqrt(np.sqrt(det)); del px, py
    rg = np.random.default_rng(12); wave = lambda s, k: (lambda q: q / q.std() * k)(bl(rg.normal(size=(S2, S2)), s)); ang = wave(26, .10) + wave(9, .055); ca, sa = np.cos(ang), np.sin(ang); W = nz(np.stack([W[..., 0] * ca - W[..., 1] * sa, W[..., 0] * sa + W[..., 1] * ca], 2)).astype(np.float32); M = e2 > -9 # locks do not lie quite even
    line = lambda s, n: (lambda q: q / q[M].std())(drawn((bl(rg.normal(size=(S2, S2)), s) if s else rg.normal(size=(S2, S2))).astype(np.float32), W, M, n)); fine, mid, wide = line(.6, 60), line(1.9, 90), line(6., 120); end = line(1.0, 40); tuft = line(12., 140); deep = np.clip(.72 + wave(34, .30), .2, 1.15) * (1 - .35 * sm((P2[..., 2] - 1.72) / .03)); hh = (fine * .7 + mid * .55 + wide * .3) * deep
    tone = own('HAIR_TONE'); part = np.exp(-((P2[..., 0] - .043) / .0035) ** 2) * sm((P2[..., 2] - 1.725) / .01) * sm((.045 - P2[..., 1]) / .02); l = tone[0] + np.clip(fine * 4.0 + mid * 2.6 + wide * 1.6 + tuft * 2.0, -14, 17) - 5 * part - 5 * sm((1.60 - P2[..., 2]) / .05) - 2.5 * (1 - sm(e2 / 6)); l = np.clip(l, 8, 68); warm = l - tone[0]; ab = np.stack([tone[1] + warm * .06 + tuft * .5, tone[2] + warm * .22 + wide * .7], 2); rgb = np.clip(cv2.cvtColor(np.dstack([l, ab]).astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1)
    rank = .5 + .5 * np.tanh(end * .8); alpha = np.clip((e2 - 9.5 * rank ** 1.3 + 1.2) / .8 + .5, 0, 1) # each strand begins somewhere of its own within the last millimetres
    dxy = [cv2.Sobel(hh.astype(np.float32), cv2.CV_32F, *k) / 8 * own('RELIEF', 3.2e-5) / size for k in ((1, 0), (0, 1))]; n3 = nz(np.stack([-np.clip(dxy[0], -.6, .6), np.clip(dxy[1], -.6, .6), np.ones_like(size)], 2)); np.savez(D + 'comb_tex.npz', rgba=(np.dstack([rgb, alpha]) * 255).round().astype(np.uint8), n=((n3 * .5 + .5) * 255).round().astype(np.uint8), rank=rank.astype(np.float32))
    # --- loose hairs, close to the shell
    N1, W1 = (cv2.resize(a.astype(np.float32), (S, S), interpolation=cv2.INTER_AREA) for a in (N2, W)); W1 = nz(W1); O = dict(V=[], F=[], U=[], N=[], C=[]); o = 0; step = mm * 1e-3
    def card(p, ln, wd, lift, shade, tile, seg, out_, way=1.):
        nonlocal o
        q = np.array(p, float); pts, nn = [], []
        for i in range(seg + 1):
            ix, iy = int(np.clip(q[0], 0, S - 1)), int(np.clip(q[1], 0, S - 1))
            if e[iy, ix] < -out_: return
            pts.append(P[iy, ix] + N1[iy, ix] * (lift[0] + lift[1] * (i / seg) ** 1.6)); nn.append(N1[iy, ix])
            for _ in range(4): ix, iy = int(np.clip(q[0], 0, S - 1)), int(np.clip(q[1], 0, S - 1)); q += way * W1[iy, ix] * ln / seg / 4 / step
        pts, nn = np.array(pts), nz(np.array(nn)); dd = nz(np.gradient(pts, axis=0)); sd = nz(np.cross(dd, nn)); t_ = np.linspace(0, 1, seg + 1); ty, tx = divmod(int(tile), 4); v0 = 1 - (ty + 1) / 2 + .004; k = seg + 1; w_ = (wd * (1 - .5 * t_))[:, None]
        O['V'].append(np.r_[pts - sd * w_ / 2, pts + sd * w_ / 2]); O['N'].append(np.r_[nn, nn]); O['U'].append(np.stack([np.r_[np.full(k, (tx + .03) / 4), np.full(k, (tx + .97) / 4)], np.r_[v0 + t_ * .49, v0 + t_ * .49]], 1)); O['C'].append(np.full(2 * k, shade)); O['F'].extend([f for i in range(seg) for f in ((o + i, o + k + i, o + k + i + 1), (o + i, o + k + i + 1, o + i + 1))]); o += 2 * k
    def scatter(sel, n, ln, wd, lift, tiles, seg=3, out_=3., way=1.):
        y, x = np.nonzero(sel); i = rg.integers(0, len(x), n)
        for a_, b_ in zip(x[i], y[i]): card((a_, b_), rg.uniform(*ln), rg.uniform(*wd), (.0003, rg.uniform(*lift)), rg.uniform(.8, 1.25), rg.integers(*tiles), seg, out_, way)
    a_, b_, c_ = own('COMBED'); z = P[..., 2]
    scatter((e > -1.2) & (e < 5) & (z > 1.60), a_, (.010, .021), (.0026, .0046), (.0002, .0010), (0, 5), 3, 6.); scatter((e > 6) & (z > 1.60), b_, (.022, .042), (.005, .009), (.0002, .0014), (2, 8), 4); scatter((e > 8) & (z > 1.735), c_, (.020, .036), (.002, .0035), (.002, .006), (0, 2), 4)
    n_ = own('EDGE_HAIRS', 0); front = (z > 1.668) & (P[..., 1] < .0) # single short hairs lying out over the skin: against the combing at the forehead, along it at sideburn and nape
    scatter((e > .5) & (e < 6) & front, n_, (.007, .015), (.0014, .0026), (.0001, .0006), (0, 3), 3, 9., -1.); scatter((e > .5) & (e < 7) & ~front, n_, (.008, .016), (.0014, .0026), (.0001, .0006), (0, 3), 3, 10.)
    scatter((e > 9) & (z > 1.62), n_ // 4, (.014, .026), (.0012, .0020), (.0010, .0032), (0, 2), 4) # and a few that do not lie quite down, for the outline
    np.savez(D + 'cards.npz', **{k: np.array(v) if k == 'F' else np.concatenate(v) for k, v in O.items()}); print('cards', len(O['V']), 'tris', len(O['F']))
out = {}
def scalp(rgb, hz):
    """The same strands on the skin under the last of the hair, and clean skin where the scan's painted scalp was."""
    from bake_util import fill
    S = rgb.shape[0]; h = np.load(D + 'head_sub.npz'); Q, uv, V, inn = h['Q'], h['uv'], h['V'], h['inner']; F = np.r_[Q[~inn][:, [0, 1, 2]], Q[~inn][:, [0, 2, 3]]]; U = np.r_[uv[~inn][:, [0, 1, 2]], uv[~inn][:, [0, 2, 3]]]; ids, _, bc = raster(np.stack([U[..., 0] * S, (1 - U[..., 1]) * S], 2), np.zeros((len(F), 3)), S, S); m = ids >= 0; P = interp(ids, bc, V[F].astype(np.float32)); del bc
    k = np.load(D + 'comb.npz'); t = np.load(D + 'comb_tex.npz'); uv_ = chart(P.astype(np.float64)).astype(np.float32); ev = cv2.remap(k['e'], uv_[..., 0] * 1024 - .5, uv_[..., 1] * 1024 - .5, cv2.INTER_LINEAR, borderValue=-99.); u2 = [uv_[..., i] * 2048 - .5 for i in (0, 1)]; col = cv2.remap(t['rgba'][..., :3], *u2, cv2.INTER_LINEAR).astype(np.float32); rk = cv2.remap(t['rank'], *u2, cv2.INTER_LINEAR); del u2, uv_
    hz = cv2.resize(hz.astype(np.float32), (S, S)); bad = m & (cv2.dilate(((hz > .03) | (ev > -14) & (P[..., 2] > 1.655) & (P[..., 1] < .0) & (bl(cv2.cvtColor(rgb.astype(np.float32) / 255, cv2.COLOR_RGB2LAB)[..., 0], 2) < 56)).astype(np.uint8), np.ones((15, 15))) > 0) & (P[..., 2] > 1.53); good = m & ~bad; skin = fill(np.where(good[..., None], rgb, 0).astype(np.float32), good); g = np.random.default_rng(3).normal(size=(S, S)).astype(np.float32); skin = cv2.GaussianBlur(skin, (0, 0), 6) * (1 + bl(g, 2.2)[..., None] * .10); w = np.clip(bl(bad, 5) * 1.6 - .1, 0, 1)[..., None]; a = rgb * (1 - w) + skin * w
    cover = np.clip((ev - 9.5 * rk ** 1.3 + 3.2) / 1.6 + .5, 0, 1) * m * (P[..., 2] > 1.53); return a * (1 - cover[..., None] * .9) + col * .82 * cover[..., None] * .9
if __name__ == '__main__': main()
