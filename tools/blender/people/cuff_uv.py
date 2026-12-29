"""Last step of the build: the forearm's hidden run-on inside the rolled cuff used one line of the skin picture, which showed as long streaks
whenever the arm reached out. Here it gets the picture of the forearm in front of it, mirrored at the join, so skin goes on as skin.
Works in place on man_high.glb and man_low.glb; running it again changes nothing."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE
import json, os, struct, numpy as np
OUT = MODELS
TY = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
for q in ('high', 'low'):
    path = f'{OUT}/{FILE}_{q}.glb'; raw = bytearray(open(path, 'rb').read()); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); base = 28 + n
    def place(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; return a, base + v.get('byteOffset', 0) + a.get('byteOffset', 0), NC[a['type']]
    def get(i): a, o, c = place(i); return np.frombuffer(raw, TY[a['componentType']], c * a['count'], o).reshape(-1, c).copy()
    A = next(m for m in g['meshes'] if m['name'] == 'hands')['primitives'][0]['attributes']; P, U = get(A['POSITION']).astype(float), get(A['TEXCOORD_0']); k_ = 1. if U.dtype.kind == 'f' else 65535.; U = U.astype(np.float32) / k_
    s = g['skins'][0]; names = [g['nodes'][j]['name'] for j in s['joints']]; J = {k: np.linalg.inv(m.reshape(4, 4).T)[:3, 3] for k, m in zip(names, get(s['inverseBindMatrices']).astype(float))}
    done = 0
    for sd in 'lr':
        e, w = J['lowerarm_' + sd], J['hand_' + sd]; L = np.linalg.norm(w - e); ax = (w - e) / L; own = P[:, 0] * w[0] > 0; t = (P - e) @ ax; rad = P - e - t[:, None] * ax; rad /= np.linalg.norm(rad, axis=1, keepdims=True) + 1e-9
        groups = {}
        for i in np.nonzero(own & (t < .5 * L))[0]: groups.setdefault(tuple(U[i].round(6)), []).append(i)
        run = [sorted(x, key=lambda i: -t[i]) for x in groups.values() if len(x) >= 5]; ext = {i for x in run for i in x[1:]}; skin = np.array([i for i in np.nonzero(own & (t < .8 * L))[0] if i not in ext])
        for x in run:
            b = x[0]
            for i in x[1:]:
                near = skin[np.argsort(((t[skin] - (2 * t[b] - t[i])) / .02) ** 2 + (np.linalg.norm(rad[skin] - rad[b], axis=1) / .35) ** 2 + (np.linalg.norm(U[skin] - U[b], axis=1) / .12) ** 2)[:4]]
                d = np.abs(t[near] - (2 * t[b] - t[i])) + .03 * np.linalg.norm(rad[near] - rad[b], axis=1) + 1e-4; k = 1 / d ** 2; keep = np.linalg.norm(U[near] - U[near[0]], axis=1) < .06; U[i] = (U[near] * (k * keep)[:, None]).sum(0) / (k * keep).sum(); done += 1
    a, o, c = place(A['TEXCOORD_0']); R_ = U.astype('<f4') if k_ == 1 else np.round(np.clip(U, 0, 1) * k_).astype('<u2'); raw[o:o + R_.nbytes] = R_.tobytes(); lo, hi = U.min(0), U.max(0); open(path, 'wb').write(raw); print(q, 'points given new picture places:', done, lo, hi)
