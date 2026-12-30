"""Soft hair: fine transparent strand cards over the strand mesh, thick along hairline, temples, parting and crown, so the edge is never a cap's edge."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.spatial import cKDTree
from wrap import D
from ras import *
OUT = TEX
def strands(): # 4 x 2 tiles, root at the bottom of each tile
    from PIL import Image
    rg = np.random.default_rng(2); W, H = 256, 512; al = np.zeros((H * 2, W * 4), np.float32); sh = np.zeros_like(al)
    for k in range(8):
        a = np.zeros((H, W), np.float32); s = np.zeros((H, W), np.float32); n = [9, 14, 20, 26, 12, 17, 24, 30][k]
        for _ in range(n):
            x = rg.uniform(.1, .9) * W; spread = (x / W - .5) * rg.uniform(-.1, .5); bend = rg.normal() * 34; ln = rg.uniform(.6, 1); st = rg.uniform(0, .07); v = rg.uniform(.45, 1); t = np.linspace(st, ln, 40); px = x + spread * W * t * .6 + bend * t ** 2 + np.sin(t * rg.uniform(3, 7) + rg.uniform(0, 6)) * 2.5; py = H - 1 - t * (H - 2)
            for i in range(39):
                fade = min(1, (t[i] - st) / .05 + .2) * min(1, (ln - t[i]) / .3) ** .7; th = 1.9 if fade > .5 else 1; q = np.zeros_like(a); cv2.line(q, (int(px[i] * 16), int(py[i] * 16)), (int(px[i + 1] * 16), int(py[i + 1] * 16)), float(fade), max(1, int(round(th))), cv2.LINE_AA, 4); m = q > a; a = np.maximum(a, q); s[m] = v
        y, x = divmod(k, 4); al[y * H:(y + 1) * H, x * W:(x + 1) * W] = a; sh[y * H:(y + 1) * H, x * W:(x + 1) * W] = cv2.dilate(s, np.ones((5, 5)))
    im = np.stack([sh * 255] * 3 + [al * 255], 2).clip(0, 255).astype(np.uint8)
    for tag, sz in (('high', 1024), ('low', 512)): Image.fromarray(im).resize((sz, sz), Image.LANCZOS).save(f'{OUT}strands_{tag}.webp', quality=90)
def main():
    s = np.load(D + 'split.npz'); hs = np.load(D + 'head_src.npz'); hv, hf = s['hair_V'], s['hair_F']; full = s['hairfull_F']; sv = hs['v']; rg = np.random.default_rng(8)
    N = normals(sv, hs['f']); used = np.unique(full); P, PN = sv[used], N[used]; tree = cKDTree(P)
    # a smooth outer surface to lay cards on: local average of the strand mesh, pushed to its outer envelope
    _, j = tree.query(P, 60); mean = P[j].mean(1); mn = PN[j].mean(1); mn /= np.linalg.norm(mn, axis=1, keepdims=True); c0 = np.array([0, .02, 1.66]); rad = P - c0; rad /= np.linalg.norm(rad, axis=1, keepdims=True); mn = mn + rad * .6; mn /= np.linalg.norm(mn, axis=1, keepdims=True); out = ((P[j] - mean[:, None]) * mn[:, None]).sum(2); env = mean + mn * np.percentile(out, 80, axis=1)[:, None]
    PART = .043 # he parts it on his own left (+x here)
    CR = own('CROWN'); whorl = lambda p, d: d
    if CR: # behind, the hair runs out from the crown on all sides, turning a little, as on the photograph from the back
        def whorl(p, d): r = p - np.array(CR); r = r + np.cross([0, 0, 1.], r) * .45; r = r / (np.linalg.norm(r) + 1e-6) + [0, 0, -.5]; k = np.clip((p[1] - CR[1] + .055) / .05, 0, 1); return d * (1 - k) + r * k
    def flow(p, n):
        x, y, z = p; top = np.clip((z - 1.715) / .03, 0, 1); sd = np.array([np.sign(x) * .05, .50, -.85]); 
        t = np.array([-.92, .10, .15]) if x < PART else np.array([.9, .25, -.35]); fr = np.clip((-.045 - y) / .03, 0, 1); t = t * (1 - fr) + np.array([-.62 if x < PART else .5, .42, .62]) * fr; d = sd * (1 - top) + t * top; d = whorl(p, d); d = d - n * (d @ n); return d / (np.linalg.norm(d) + 1e-9)
    if WHO == 'vera': # the strands themselves say how the hair lies: along them the surface turns least. Which way is forward follows from a rough idea of the cut
        flow0 = flow; _, jn = tree.query(P, 40); dn = PN[jn] - PN[jn].mean(1, keepdims=True); C_ = np.einsum('nki,nkj->nij', dn, dn) + 3. * np.einsum('ni,nj->nij', mn, mn); T_ = np.linalg.eigh(C_)[1][:, :, 0]; rough = (lambda p, n: flow0(p, n) if p[2] > 1.70 else np.array([0, .10, -1.])) if WHO == 'vera' else flow
        R_ = np.array([rough(e, n) for e, n in zip(env, mn)]); T_ *= np.sign((T_ * R_).sum(1, keepdims=True) + 1e-9)
        for _ in range(3): T_ = T_[jn].mean(1) + .15 * R_; T_ -= mn * (T_ * mn).sum(1, keepdims=True); T_ /= np.linalg.norm(T_, axis=1, keepdims=True) + 1e-9
        def flow(p, n): t = T_[tree.query(p)[1]] + (np.array([0, 0, -.9]) * np.clip((1.60 - p[2]) / .06, 0, 1) if WHO == 'vera' else 0); t = t - n * (t @ n); return t / (np.linalg.norm(t) + 1e-9)
    def walk(p, ln, seg, lift):
        pts, nn = [], []; q = p.copy()
        for i in range(seg + 1):
            dd, k = tree.query(q, 5); w = 1 / (dd + 1e-4); w /= w.sum(); e = (env[k] * w[:, None]).sum(0); n = (mn[k] * w[:, None]).sum(0); n /= np.linalg.norm(n); far = dd[0] > .012; base = q if far else q + n * max(0, ((e - q) @ n)); t = i / seg; pts.append(base + n * (lift[0] + lift[1] * t ** 1.6)); nn.append(n); q = base + flow(base, n) * ln / seg
        return np.array(pts), np.array(nn)
    V, F, U, NN, C = [], [], [], [], []; o = 0
    def card(p, ln, wd, lift, shade, tile, seg=3):
        nonlocal o
        pts, nn = walk(p, ln, seg, lift); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; sd = np.cross(d, nn); sd /= np.linalg.norm(sd, axis=1, keepdims=True) + 1e-9; tw = rg.normal() * .35; sd = sd * np.cos(tw) + nn * np.sin(tw); t = np.linspace(0, 1, seg + 1); ty, tx = divmod(tile, 4)
        V.append(np.concatenate([pts - sd * wd / 2, pts + sd * wd / 2])); NN.append(np.concatenate([nn, nn])); u0, u1 = (tx + .03) / 4, (tx + .97) / 4; v0 = 1 - (ty + 1) / 2 + .004; U.append(np.stack([np.r_[np.full(seg + 1, u0), np.full(seg + 1, u1)], np.r_[v0 + t * .49, v0 + t * .49]], 1)); C.append(np.full(2 * seg + 2, shade)); n = seg + 1
        for i in range(seg): F.extend([[o + i, o + n + i, o + n + i + 1], [o + i, o + n + i + 1, o + i + 1]])
        o += 2 * n
    if WHO == 'vera': # long hair: fine cards along the hairline, and over crown and lengths; the tips are made by assemble.py, where the hair lies as it will
        cu = np.load(D + 'haircut.npz'); cv, cf = cu['v'], cu['f']; e = np.sort(np.r_[cf[:, [0, 1]], cf[:, [1, 2]], cf[:, [2, 0]]], 1); ue, cn = np.unique(e, axis=0, return_counts=True); m = cv[ue[cn == 1]].mean(1); keep = []
        for i in rg.permutation(len(m)):
            if not keep or np.min(np.linalg.norm(np.array(keep) - m[i], axis=1)) > .0026: keep.append(m[i])
        line = np.array(keep); top = line[(line[:, 2] > 1.655) & (line[:, 1] < .02)]; low = line[line[:, 2] < 1.62]; print('edge', len(line), 'hairline', len(top), 'lower', len(low)); skinv = np.setdiff1d(np.unique(hs['f']), used); st = cKDTree(sv[skinv])
        for p in top:
            sk = sv[skinv[st.query(p, 12)[1]]].mean(0); away = sk - p; away /= np.linalg.norm(away) + 1e-9
            for _ in range(3): card(p + away * rg.uniform(-.004, .007) + rg.normal(size=3) * .001, rg.uniform(.022, .040), rg.uniform(.005, .009), (.0002, rg.uniform(.0005, .0025)), rg.uniform(.9, 1.3), rg.integers(0, 5))
        pick = rg.permutation(len(P))
        for sel, n, ln, wd, lift in ((lambda p: p[2] > 1.725, 200, (.035, .06), (.006, .011), (.001, .004)), (lambda p: (p[2] < 1.72) & (p[2] > 1.40) & (p[1] < .09), 420, (.05, .10), (.007, .013), (.0008, .004)), (lambda p: (p[2] < 1.60) & (p[2] > 1.42) & (p[1] < .045), 700, (.09, .15), (.012, .021), (.001, .007))):
            for i in [i for i in pick if sel(env[i])][:n]: card(env[i], rg.uniform(*ln), rg.uniform(*wd), (.0004, rg.uniform(*lift)), rg.uniform(.85, 1.25), rg.integers(1, 8), 5)
        np.savez(D + 'cards.npz', V=np.concatenate(V), F=np.array(F), U=np.concatenate(U), N=np.concatenate(NN), C=np.concatenate(C), K=np.concatenate([np.full(len(x), i) for i, x in enumerate(V)])); print('cards', len(V), 'tris', len(F)); return
    # hairline: open border of the strand mesh that looks at the face, sampled evenly and stepped a little onto the skin
    e = np.sort(np.r_[full[:, [0, 1]], full[:, [1, 2]], full[:, [2, 0]]], 1); ue, cn = np.unique(e, axis=0, return_counts=True); b = ue[cn == 1]; m = sv[b].mean(1); skinv = np.setdiff1d(np.unique(hs['f']), used); st = cKDTree(sv[skinv]); near = st.query(m)[0] < .015; m = m[near & (m[:, 2] > 1.60)]; keep = []
    t2 = None
    for i in rg.permutation(len(m)):
        if not keep or np.min(np.linalg.norm(np.array(keep) - m[i], axis=1)) > .0022: keep.append(m[i])
    line = np.array(keep)
    if own('SIDEBURN'): line = line[~((np.abs(line[:, 0]) > .050) & (line[:, 2] < 1.662) & (line[:, 1] < np.interp(line[:, 2], *own('SIDEBURN')) + .002))]
    front = line[(line[:, 1] < .0)]; print('hairline points', len(line), len(front))
    for p in line:
        dd, k = st.query(p, 12); sk = sv[skinv[k]].mean(0); away = sk - p; away /= np.linalg.norm(away) + 1e-9; up = p[2] > 1.70
        for _ in range(4): r = p + away * rg.uniform(-.003, .0125) + rg.normal(size=3) * .001; card(r, rg.uniform(.018, .032) if up else rg.uniform(.010, .018), rg.uniform(.005, .009), (.0002, rg.uniform(.001, .004)), rg.uniform(.85, 1.25), rg.integers(0, 5))
    pick = rg.permutation(len(P)); calm = np.ones(len(P), bool)
    if own('COMBED'): r_ = np.linalg.norm(env - c0, axis=1); calm = r_ < np.median(r_[tree.query(P, 700)[1]], axis=1) + .0035 # not on single strands that stand off
    def scatter(sel, n, ln, wd, lift, tiles):
        q = [i for i in pick if sel(env[i], mn[i]) and calm[i]][:n]
        for i in q: card(env[i], rg.uniform(*ln), rg.uniform(*wd), (.0002, rg.uniform(*lift)), rg.uniform(.8, 1.3), rg.integers(*tiles))
    scatter(lambda p, n: p[2] > 1.725 and n[2] > .1, 230, (.028, .05), (.006, .011), (.001, .006), (1, 8)); scatter(lambda p, n: p[2] <= 1.725 and p[2] > 1.56, 220, (.016, .03), (.005, .009), (.0008, .0028), (1, 8)); scatter(lambda p, n: abs(p[0] - PART) < .012 and p[2] > 1.73, 50, (.02, .035), (.005, .008), (.002, .006), (0, 5))
    if own('COMBED'): # long locks lying close all over: they show which way it is combed, where the scan's own picture is only grain
        a_, b_ = own('COMBED'); scatter(lambda p, n: p[2] > 1.705, a_, (.045, .075), (.009, .015), (.0006, .0022), (3, 8)); scatter(lambda p, n: p[2] <= 1.705 and p[2] > 1.575, b_, (.018, .032), (.007, .011), (.0002, .0008), (3, 8))
    np.savez(D + 'cards.npz', V=np.concatenate(V), F=np.array(F), U=np.concatenate(U), N=np.concatenate(NN), C=np.concatenate(C)); print('cards', len(V), 'tris', len(F))
if __name__ == '__main__':
    if not WHO: strands() # the tiles of strands are the same for all
    main()
