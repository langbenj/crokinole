"""Vera's long hair: how it hangs from head, neck and chest. (work space: Blender axes, metres, eyes 1.644 m up, z of the shoulders about 1.40)

Plan for the bust scan:
 1. align_head.py's way: landmarks of the bust onto the head's, so that shell, face and shirt share one place.
 2. shell: grey faces of the bust over the collar, thinned like the short hair (split.py: high about 16000 triangles, low 7000), kept with the scan's own uv, colour and normals. Hair that lies
    behind the back is thinned hardest: nobody sees it. What the head scan has of hair is not used.
 3. clear(): every point of the shell at least 4 mm outside shirt and neck, eased over 3 cm, so that it lies on the shoulder instead of in it.
 4. cards (hair.py): along the hairline and temples as for the others; along the open lower edge and the two front borders long thin ones, so that no edge of the shell is ever seen as an edge.
 5. weights(): below, for shell and cards alike. After skinning in the game's leaned, nodded and turned poses: measure() for stretch and for depth under the shirt.
"""
import numpy as np
ease = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def weights(P, J):
    """Columns head, neck_01, spine_03. By height alone at any one place round the head, so a lock shears a little and never tears. Behind the neck it lets go of the head sooner: there a nod would lift it off the back."""
    H, N = np.asarray(J['head'], float), np.asarray(J['neck_01'], float); z = P[:, 2]; behind = ease(P[:, 1], H[1] - .01, H[1] + .07)[:, None]
    top, low = H[2] + .015, N[2] - .075 # as far up as the ear lobe it is the skull's; at the collar bone it lies on the chest
    k = np.clip((top - z) / (top - low), 0, 1); k = k * k * (3 - 2 * k); k = k[:, None]
    chest = np.clip(k * (1 + .25 * behind) , 0, 1) ** 1.35; head = (1 - k) ** 1.6 * (1 - .15 * behind * k); neck = 1 - chest - head
    neck = np.maximum(neck, 0); W = np.hstack([head, neck, chest]); return W / W.sum(1, keepdims=True)
def pose(P, W, J, head, neck):
    """What the skinning does: head and neck turned (rotation matrices, both in the room's axes), the chest still."""
    H, N = np.asarray(J['head'], float), np.asarray(J['neck_01'], float); H1 = N + neck @ (H - N)
    return W[:, :1] * ((P - H) @ head.T + H1) + W[:, 1:2] * ((P - N) @ neck.T + N) + W[:, 2:] * P
def measure(P, Q, E): a = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); b = np.linalg.norm(Q[E[:, 0]] - Q[E[:, 1]], axis=1); r = b / a; return np.percentile(r, [0, 1, 50, 99, 100])
def clear(P, trimesh_body, gap=.004, reach=.03):
    """Lifts points that lie in or too near the clothes to `gap` over them."""
    import trimesh; p, d, t = trimesh.proximity.closest_point(trimesh_body, P); n = trimesh_body.face_normals[t]; s = ((P - p) * n).sum(1); need = np.where(d < reach, np.maximum(0, gap - s), 0); return P + n * need[:, None]
if __name__ == '__main__': # a curtain of the right size, through every way she can hold her head
    from scipy.spatial.transform import Rotation as R
    J = dict(head=[0, 0, 1.598], neck_01=[0, .046, 1.476]); nz, na = 40, 60; z = np.linspace(1.68, 1.28, nz); a = np.radians(np.linspace(35, 325, na)); P = np.array([[np.sin(t) * (.085 + .02 * ease(1.6 - q, 0, .25)), -np.cos(t) * (.095 + .02 * ease(1.6 - q, 0, .25)) + .02, q] for q in z for t in a])
    E = np.array([(i * na + j, i * na + na + j) for i in range(nz - 1) for j in range(na)] + [(i * na + j, i * na + j + 1) for i in range(nz) for j in range(na - 1)]); W = weights(P, J)
    for n, x in dict(turned=[0, 0, .75], nod=[.35, 0, 0], up=[-.2, 0, 0], tilt=[0, .3, 0], all=[.25, .2, .55]).items():
        h, k = R.from_rotvec(x).as_matrix(), R.from_rotvec(np.multiply(x, .55)).as_matrix(); Q = pose(P, W, J, h, k); rad = np.hypot(Q[:, 0], Q[:, 1] - .02) / np.hypot(P[:, 0], P[:, 1] - .02); print(f'{n:7s} stretch min/1%/50%/99%/max', measure(P, Q, E).round(2), 'narrowest', rad.min().round(2))
