"""Moves the face photograph and the twelve expression photographs so that the eyes lie where they lie in the man's: every script and the skin's shader know the pictures by those places."""
import sys as _s, os; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/..'); from who import D, SRC, C, WHO, own
import cv2, numpy as np, mediapipe as mp
fm = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, min_detection_confidence=.2)
def lm(im): r = fm.process(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)); return np.array([(p.x * im.shape[1], p.y * im.shape[0], p.z * im.shape[1]) for p in r.multi_face_landmarks[0].landmark])
def frame(ims, eyes, size): # (iris left in picture, right): one similarity for the whole set, taken from the first
    L = lm(ims[0]); a, b = L[468, :2], L[473, :2]; p, q = np.array(eyes, float); u, v = b - a, q - p; k = np.linalg.norm(v) / np.linalg.norm(u); t = np.arctan2(v[1], v[0]) - np.arctan2(u[1], u[0]); R = k * np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]); M = np.c_[R, p - R @ a]; print('scale', k, 'turn', np.degrees(t), 'move', M[:, 2])
    return [cv2.warpAffine(i, M, (size, size), flags=cv2.INTER_CUBIC if own('CUBIC') else cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE) for i in ims]
if own('LOOKS'): # twelve photographs of one camera: the same move for all, taken from the neutral one, so that nothing but the look changes between them
    from expr_names import NAMES
    ims = [cv2.imread(own('LOOKS') + ('front' if n == 'neutral' else n) + '.png') for n in NAMES]; man = lm(cv2.imread(C + 'man_face.png')); face, = frame(ims[:1], (man[468, :2], man[473, :2]), 2048); cv2.imwrite(D + 'face.png', face); np.save(D + 'photo_lm.npy', lm(face))
    blur = lambda i: cv2.GaussianBlur(i, (0, 0), 1.) # 2.5 pixels become one
    for i, im in enumerate(frame([blur(x) for x in ims], ((465.6, 494), (698.5, 494)), 1168)): cv2.imwrite(D + f'ex{i}.png', im); l = lm(im); np.save(D + f'exlm{i}.npy', l); print(i, NAMES[i], l[[468, 473, 13, 152, 6, 1], :2].round().tolist())
    raise SystemExit
at_face, at_tile = own('PUPILS') or ((lambda man: (man[468, :2], man[473, :2]))(lm(cv2.imread(C + 'man_face.png'))), ((465.6, 496.2), (698.5, 495.7))); look = lambda n: cv2.imread(C + f'look/{WHO}-{n}.png'); face, = frame([look('front') if own('LOOK') else cv2.imread(C + f'cast/{WHO}_face.png')], at_face, 2048); cv2.imwrite(D + 'face.png', face); np.save(D + 'photo_lm.npy', lm(face))
if own('LOOK'): cells = [cv2.resize(look(n), (1440, 1440), interpolation=cv2.INTER_AREA) for n in ('front', 'concentrate', 'breath', 'smile', 'grin', 'laugh', 'pout', 'rueful', 'shut', 'down', 'smirk', 'brow')]
else: s = cv2.imread(SRC['sheet']); n = s.shape[1] // 4; cells = [s[r * n:(r + 1) * n, c * n:(c + 1) * n] for r in range(3) for c in range(4)]
for i, im in enumerate(frame(cells, at_tile, 1168)): cv2.imwrite(D + f'ex{i}.png', im); l = lm(im); np.save(D + f'exlm{i}.npy', l); print(i, l[[468, 473, 13, 152, 6, 1], :2].round().tolist())
