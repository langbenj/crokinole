"""Reads MakeHuman hm08 data (base mesh, shape targets, fitted assets, rig and weights) with plain numpy.
MH units are decimetres, y up, facing +z. Everything here stays in MH space until build.py converts it."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE
import gzip, json, os
import numpy as np

SRC = _D[:-1]
MP, MD = SRC + '/mpdata/', SRC + '/mhdata/'

def load_obj(path, keep=lambda g: True):
    V, T, F, FT, G, g = [], [], [], [], [], ''
    op = gzip.open if path.endswith('.gz') else open
    for l in op(path, 'rt'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] in ('g', 'o'): g = ' '.join(p[1:])
        elif p[0] == 'f' and keep(g):
            q = [x.split('/') for x in p[1:]]
            F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q]); G.append(g)
    return np.array(V), np.array(T), F, FT, G

def load_base():
    return load_obj(MP + '3dobjs/base.obj')

def target(name, n=19158):
    d = np.zeros((n, 3))
    for l in gzip.open(MP + 'targets/' + name + '.target.gz', 'rt'):
        if l[0] in '#\n"': continue
        p = l.split()
        if len(p) == 4: d[int(p[0])] += [float(p[1]), float(p[2]), float(p[3])]
    return d

def apply(V, mix):
    V = V.copy()
    for k, w in mix.items():
        if w: V += w * target(k)
    return V

class Proxy:
    """An mhclo asset: each vertex rides on three base vertices plus a scaled offset."""
    def __init__(self, folder, name):
        self.idx, self.w, self.off, self.scale = [], [], [], [None] * 3
        self.delete = set(); mode = ''
        for l in open(f'{MD}{folder}/{name}.mhclo'):
            p = l.split()
            if not p or p[0][0] == '#': continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): self.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3])); continue
            if p[0] == 'verts': mode = 'v'; continue
            if p[0] == 'delete_verts': mode = 'd'; continue
            if mode == 'v' and p[0].lstrip('-').isdigit():
                if len(p) == 1: self.idx.append([int(p[0])] * 3); self.w.append([1, 0, 0]); self.off.append([0, 0, 0])
                else: self.idx.append([int(x) for x in p[:3]]); self.w.append([float(x) for x in p[3:6]]); self.off.append([float(x) for x in p[6:9]] if len(p) > 8 else [0, 0, 0])
            elif mode == 'd' and p[0][0].isdigit():
                for x in l.replace(' - ', '-').split():
                    a = x.split('-'); self.delete.update(range(int(a[0]), int(a[-1]) + 1))
        self.idx, self.w, self.off = np.array(self.idx), np.array(self.w, float), np.array(self.off, float)
        z = np.load(f'{MD}{folder}/{name}.npz')
        self.uv, self.f, self.fuv, self.nf = z['texco'], z['fvert'].astype(int), z['fuvs'].astype(int), len(z['coord'])
        assert self.nf == len(self.idx), (self.nf, len(self.idx))
    def fit(self, V):
        s = np.array([abs(V[c[0]][i] - V[c[1]][i]) / c[2] if c else 1.0 for i, c in enumerate(self.scale)])
        return (V[self.idx] * self.w[..., None]).sum(1) + self.off * s
    def weights(self, W):
        return (W[self.idx] * self.w[..., None]).sum(1)

def rig(V, name='game_engine'):
    """Bones with head/tail in MH space from the joint cubes, and a dense weight matrix."""
    R = json.load(open(f'{MP}rigs/standard/rig.{name}.json')); R = R.get('bones', R)
    base_cubes = {}
    g = None
    for l in open(MP + '3dobjs/base.obj'):
        if l.startswith('g '): g = l[2:].strip()
        elif l.startswith('f ') and g.startswith('joint'): base_cubes.setdefault(g, set()).update(int(x.split('/')[0]) - 1 for x in l.split()[1:])
    def pos(e):
        s = e['strategy']
        if s == 'CUBE': return V[list(base_cubes[e['cube_name']])].mean(0)
        if s == 'VERTEX': return V[e['vertex_index']]
        if s == 'MEAN': return V[e['vertex_indices']].mean(0)
        raise ValueError(s)
    bones = {b: dict(head=pos(d['head']), tail=pos(d['tail']), parent=d['parent'], roll=d['roll']) for b, d in R.items()}
    J = json.load(open(f'{MP}rigs/standard/weights.{name}.json'))['weights']
    names = list(bones); W = np.zeros((len(V), len(names)))
    for b, lst in J.items():
        if b in names:
            for i, w in lst: W[i, names.index(b)] = w
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return bones, names, W
