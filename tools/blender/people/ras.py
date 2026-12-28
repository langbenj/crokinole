"""Tiny z-buffer rasteriser (numba): image-space previews and UV-space baking without waiting for a renderer."""
import numpy as np, numba as nb

@nb.njit(cache=True)
def raster(p, z, H, W):
    """p: Tx3x2 pixel coords, z: Tx3 depth (smaller = nearer). Returns triangle id and barycentrics per pixel."""
    ids = -np.ones((H, W), np.int32); zb = np.full((H, W), 1e18); bc = np.zeros((H, W, 2), np.float32)
    for t in range(len(p)):
        a, b, c = p[t, 0], p[t, 1], p[t, 2]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12: continue
        x0 = max(0, int(np.floor(min(a[0], b[0], c[0]) - .5))); x1 = min(W - 1, int(np.ceil(max(a[0], b[0], c[0]) + .5)))
        y0 = max(0, int(np.floor(min(a[1], b[1], c[1]) - .5))); y1 = min(H - 1, int(np.ceil(max(a[1], b[1], c[1]) + .5)))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5
                v = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / d
                w = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / d
                if v < -1e-4 or w < -1e-4 or v + w > 1.0001: continue
                zz = z[t, 0] * (1 - v - w) + z[t, 1] * v + z[t, 2] * w
                if zz < zb[y, x]: zb[y, x] = zz; ids[y, x] = t; bc[y, x, 0] = v; bc[y, x, 1] = w
    return ids, zb, bc

@nb.njit(cache=True)
def _interp(ids, bc, A, out):
    for y in range(ids.shape[0]):
        for x in range(ids.shape[1]):
            t = ids[y, x]
            if t >= 0:
                v, w = bc[y, x, 0], bc[y, x, 1]
                for c in range(A.shape[2]): out[y, x, c] = A[t, 0, c] * (1 - v - w) + A[t, 1, c] * v + A[t, 2, c] * w

def interp(ids, bc, tri_attr):
    """tri_attr: Tx3xC -> HxWxC (zeros where empty)."""
    out = np.zeros(ids.shape + (tri_attr.shape[2],), np.float32); _interp(ids, bc, np.ascontiguousarray(tri_attr, dtype=np.float32), out); return out

def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def tex(img, uv):
    """Bilinear lookup, uv origin bottom left, img HxWxC float."""
    H, W = img.shape[:2]; x = np.clip(uv[..., 0] * W - .5, 0, W - 1.001); y = np.clip((1 - uv[..., 1]) * H - .5, 0, H - 1.001)
    i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[..., None], (y - j)[..., None]
    return (img[j, i] * (1 - fx) + img[j, i + 1] * fx) * (1 - fy) + (img[j + 1, i] * (1 - fx) + img[j + 1, i + 1] * fx) * fy

def view(meshes, tgt, az=0, el=0, dist=1.3, fov=14, size=700, light=(-.5, -.8, .7), cull=True):
    """meshes: list of (V, F, uvtri or None, img or colour). Blender axes: person faces -y."""
    a, e = np.radians(az), np.radians(el); tgt = np.array(tgt, float)
    back = np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)]); right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(back, right)
    cam = tgt + back * dist; f = size / 2 / np.tan(np.radians(fov / 2)); P, Z, A, M = [], [], [], []
    L = np.array(light, float); L = right * L[0] + up * L[2] + back * -L[1]; L /= np.linalg.norm(L)
    for k, (V, F, uv, col) in enumerate(meshes):
        d = V - cam; zz = -(d @ back); p = np.stack([size / 2 + f * (d @ right) / zz, size / 2 - f * (d @ up) / zz], 1); N = normals(V, F)
        if cull: s = ((p[F[:, 1]] - p[F[:, 0]])[:, 0] * (p[F[:, 2]] - p[F[:, 0]])[:, 1] - (p[F[:, 1]] - p[F[:, 0]])[:, 1] * (p[F[:, 2]] - p[F[:, 0]])[:, 0]) < 0; F = F[s]; uv = uv[s] if uv is not None else None
        P.append(p[F]); Z.append(zz[F]); A.append(np.concatenate([N[F], uv if uv is not None else np.zeros((len(F), 3, 2))], 2)); M.append(np.full(len(F), k))
    ids, zb, bc = raster(np.concatenate(P), np.concatenate(Z), size, size); at = interp(ids, bc, np.concatenate(A)); M = np.concatenate(M)
    im = np.full((size, size, 3), .45); m = ids >= 0; mi = M[ids[m]]; n = at[m][:, :3]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); c = np.zeros((len(mi), 3))
    for k, (V, F, uv, col) in enumerate(meshes):
        s = mi == k; c[s] = tex(col, at[m][s][:, 3:5])[:, :3] if isinstance(col, np.ndarray) and col.ndim == 3 else np.array(col)
    im[m] = c * (.45 + .75 * np.clip(n @ L, 0, 1) + .12 * np.clip(n @ up, 0, 1))[:, None]
    return (np.clip(im, 0, 1) * 255).astype(np.uint8)
