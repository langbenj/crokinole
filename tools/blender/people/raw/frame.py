"""Cuts the expression sheet and moves face photograph and tiles so that the pupils lie where they lie in Ray's: every place named in the scripts and shaders then holds for all.
Writes face.png, photo_lm.npy, ex<i>.png, exlm<i>.npy."""
import sys, os, numpy as np, cv2, mediapipe as mp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/..'); from who import D, C, WHO, SRC
fm = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, refine_landmarks=True, min_detection_confidence=.2)
def marks(im):
    r = fm.process(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)); return np.array([(p.x * im.shape[1], p.y * im.shape[0], p.z * im.shape[1]) for p in r.multi_face_landmarks[0].landmark])
def onto(L, a, b): # turn, scale and shift that take the pupils (468 his right, 473 his left) to a and b
    p, q = L[468, :2], L[473, :2]; z = complex(*(np.subtract(b, a))) / complex(*(q - p)); R = np.array([[z.real, -z.imag], [z.imag, z.real]]); return np.c_[R, np.array(a) - R @ p], abs(z)
def move(im, M, n): return cv2.warpAffine(im, M, (n, n), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
if __name__ == '__main__':
    f = cv2.imread(C + f'cast/{WHO}_face.png'); M, z = onto(marks(f), (795, 922), (1241, 922)); f = move(f, M, 2048); cv2.imwrite(D + 'face.png', f); L = marks(f); np.save(D + 'photo_lm.npy', L); print('face scaled', z, 'mouth', L[[13, 14], 1].mean(), 'chin', L[152, 1])
    s = cv2.imread(SRC['sheet']); n = 1168; T = [s[i // 4 * n:i // 4 * n + n, i % 4 * n:i % 4 * n + n] for i in range(12)]; M, z = onto(marks(T[0]), (465.6, 494), (698.5, 494)); print('tiles scaled', z)
    for i, t in enumerate(T): t = move(t, M, n); cv2.imwrite(D + f'ex{i}.png', t); L = marks(t); np.save(D + f'exlm{i}.npy', L); print(i, L[[468, 473, 13, 14, 61, 291, 152, 10, 1], :2].round().tolist())
