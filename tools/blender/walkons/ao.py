"""Contact shading per vertex. <blender python> ao.py in.npz out.npy   (P, N, I -> openness 0..1)"""
import sys, bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
d = np.load(sys.argv[1]); P, N, I = d['P'], d['N'], d['I']; rays, reach = 72, .35
T = BVHTree.FromPolygons(P.tolist(), I.tolist()); r = np.random.default_rng(1); D = r.normal(size=(rays, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
O = P + N * .004; out = np.ones(len(P)); cast = T.ray_cast; V = Vector
for i in range(len(P)):
    q = D + N[i]; q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; o = V(O[i]); s = 0.
    for k in q.tolist():
        h = cast(o, V(k), reach)[3]
        if h is not None: s += (1 - h / reach) ** .7
    out[i] = 1 - s / rays
np.save(sys.argv[2], out)
