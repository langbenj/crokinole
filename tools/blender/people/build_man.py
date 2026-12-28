"""Builds the seated opponent: python build_man.py high|low  ->  models/people/man_<q>.glb
Geometry, skeleton (A-pose bind), facial shapes. Materials are named and dressed at runtime by people/materials.ts."""
import sys, os, bpy, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mh import *; from man import shape, EXPR
Q = (sys.argv[1:] or ['high'])[0]; HIGH = Q == 'high'
OUT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../../packages/client/public/models/people/')
bpy.ops.wm.read_factory_settings(use_empty=True)

V, T, F, FT, G = shape()
body = 13380
floor, top = V[:body, 1].min(), V[:body, 1].max()
S = 1.78 / (top - floor)                      # MH dm -> metres at 1.78 m barefoot
conv = lambda P: np.stack([P[..., 0] * S, -P[..., 2] * S, (P[..., 1] - floor) * S], -1)   # blender z-up, facing -y -> glTF facing +z
bones, bn, W = rig(V)
bi = {b: i for i, b in enumerate(bn)}

# --- extra bones: forearm/upper-arm twist halves and the eyes
def split(parent, child, new):
    global W
    a, b = bones[parent]['head'], bones[child]['head']; ax = b - a; L = ax @ ax
    t = np.clip(((V - a) @ ax) / L, 0, 1); s = np.clip((t - .15) / .8, 0, 1); s = s * s * (3 - 2 * s)
    w = W[:, bi[parent]].copy(); W = np.hstack([W, (w * s)[:, None]]); W[:, bi[parent]] = w * (1 - s)
    bones[new] = dict(head=a + ax * .5, tail=b, parent=parent, roll=0); bi[new] = len(bn); bn.append(new)
for s in 'lr':
    split('lowerarm_' + s, 'hand_' + s, 'lowerarm_twist_' + s); split('upperarm_' + s, 'lowerarm_' + s, 'upperarm_twist_' + s)
P = {k: Proxy(*v) for k, v in dict(clothes=('clothes/male_casualsuit01', 'male_casualsuit01'), brows=('eyebrows/eyebrow010', 'eyebrow010'), lashes=('eyelashes/eyelashes01', 'eyelashes01'), eyes=('eyes/high-poly', 'high-poly') if HIGH else ('eyes/low-poly', 'low-poly'), teeth=('teeth/teeth_base', 'teeth_base'), tongue=('tongue/tongue01', 'tongue01'), shoes=('clothes/shoes03', 'shoes03')).items()}
ev = P['eyes'].fit(V)
for s, sg in (('l', 1), ('r', -1)):
    c = ev[np.sign(ev[:, 0]) == sg]; c = (c.max(0) + c.min(0)) / 2
    bones['eye_' + s] = dict(head=c, tail=c + [0, 0, .15], parent='head', roll=0); bi['eye_' + s] = len(bn); bn.append('eye_' + s); W = np.hstack([W, np.zeros((len(W), 1))])

arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('man', arm); bpy.context.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for b in bn:
    e = arm.edit_bones.new(b); e.head = conv(bones[b]['head']); e.tail = conv(bones[b]['tail'])
    if (e.tail - e.head).length < .005: e.tail = e.head + type(e.head)((0, 0, .02))
for b in bn:
    if bones[b]['parent']: arm.edit_bones[b].parent = arm.edit_bones[bones[b]['parent']]
bpy.ops.object.mode_set(mode='OBJECT')

X = {k: apply(V, m) for k, m in EXPR.items()}

def mesh(name, pos, faces, uv, fuv, W, sub=0, morphs=None, smooth=True):
    """pos: Nx3 MH space. morphs: name -> positions. Unused vertices are dropped; subdivision runs per shape."""
    used = np.unique(np.concatenate([np.array(f) for f in faces])); m = -np.ones(len(pos), int); m[used] = np.arange(len(used))
    fc = [[int(m[i]) for i in dict.fromkeys(f)] for f in faces]
    fu = [[ft[list(f).index(i)] for i in dict.fromkeys(f)] for f, ft in zip(faces, fuv)]
    def make(P0, weights):
        me = bpy.data.meshes.new(name); me.from_pydata(conv(P0[used]).tolist(), [], fc)
        l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv[np.concatenate([np.array(x) for x in fu])].astype(float).ravel())
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        if weights:
            w = W[used]
            for b in range(len(bn)):
                ix = np.nonzero(w[:, b] > .004)[0]
                if len(ix):
                    g = o.vertex_groups.new(name=bn[b])
                    for i in ix: g.add([int(i)], float(w[i, b]), 'REPLACE')
        if sub:
            md = o.modifiers.new('s', 'SUBSURF'); md.levels = sub; md.render_levels = sub; md.boundary_smooth = 'PRESERVE_CORNERS'
            bpy.context.view_layer.objects.active = o
            for q in bpy.context.selected_objects: q.select_set(False)
            o.select_set(True); bpy.ops.object.modifier_apply(modifier='s')
        return o
    o = make(pos, True)
    if morphs:
        base = np.zeros(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', base)
        o.shape_key_add(name='Basis')
        for k, Pm in morphs.items():
            if np.abs(Pm[used] - pos[used]).max() < 1e-3: continue
            t = make(Pm, False); c = np.zeros_like(base); t.data.vertices.foreach_get('co', c); bpy.data.objects.remove(t)
            kb = o.shape_key_add(name=k); kb.data.foreach_set('co', c)
    for p in o.data.polygons: p.use_smooth = smooth
    mt = bpy.data.materials.get(name.split('.')[0]) or bpy.data.materials.new(name.split('.')[0]); o.data.materials.append(mt)
    o.parent = ao; md = o.modifiers.new('rig', 'ARMATURE'); md.object = ao
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); print(f'{name}: {n} tris'); return o, n

tot = 0
bf = [i for i, g in enumerate(G) if g == 'body']
dom = W.argmax(1); cl = P['clothes'].delete
hx, hr = bones['hand_l']['head'], bones['hand_r']['head']
def fsel(pred): return [i for i in bf if pred(np.array(F[i]))]
cen = np.array([V[f].mean(0) for f in F])
neck = bones['neck_01']['head'][1]
headf = fsel(lambda f: V[f, 1].min() > neck - .75 and abs(V[f, 0]).max() < 1.6)
armb = [bi[b] for b in bn if any(b.startswith(p) for p in ('hand', 'lowerarm', 'index', 'middle', 'ring', 'pinky', 'thumb'))]
isarm = W[:, armb].sum(1)
armf = fsel(lambda f: isarm[f].min() > .6)
m = lambda name, fs, sub, mo=None: mesh(name, V, [F[i] for i in fs], T, [FT[i] for i in fs], W, sub, mo)
tot += m('head', headf, 1 if HIGH else 0, X)[1]
tot += m('arms', armf, 1 if HIGH else 0)[1]
def prox(name, p, faces=None, sub=0, morph=True, W2=None, pos=None):
    fs = range(len(p.f)) if faces is None else faces
    return mesh(name, p.fit(V) if pos is None else pos, [p.f[i].tolist() for i in fs], p.uv, [p.fuv[i].tolist() for i in fs], p.weights(W) if W2 is None else W2, sub, {k: p.fit(x) for k, x in X.items()} if morph else None)
p = P['clothes']; cv = p.fit(V)
exec(open(os.path.dirname(os.path.abspath(__file__)) + '/clothes.py').read())
w = np.zeros((len(P['eyes'].idx), len(bn))); w[ev[:, 0] > 0, bi['eye_l']] = 1; w[ev[:, 0] < 0, bi['eye_r']] = 1
tot += prox('eyes', P['eyes'], morph=False, W2=w)[1]
hw = lambda p: np.eye(len(bn))[[bi['head']] * len(p.idx)]
tot += prox('brows', P['brows'], W2=hw(P['brows']))[1]
tot += prox('lashes', P['lashes'], W2=hw(P['lashes']))[1]
tot += prox('teeth', P['teeth'], W2=hw(P['teeth']))[1]
tot += prox('tongue', P['tongue'], W2=hw(P['tongue']))[1]
if HIGH: tot += prox('shoes', P['shoes'], morph=False)[1]
print('TOTAL', tot)
sh = conv(np.array([bones['upperarm_l']['head'], bones['upperarm_r']['head']])); print('shoulder joints', np.ptp(sh[:, 0]))
tip = conv(bones['middle_03_r']['tail']); wr = conv(bones['hand_r']['head']); print('wrist-middle tip', np.linalg.norm(tip - wr))
print('eye h', conv(ev.mean(0)), 'biacromial/deltoid', (V[:body][(dom[:body] == bi['upperarm_l'])][:, 0].max() * 2) * S)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/man_{Q}.glb', export_format='GLB', export_yup=True, export_morph=True, export_morph_normal=True, export_skins=True, export_all_influences=False, export_image_format='NONE', export_animations=False, export_tangents=False, export_vertex_color='NONE')
print(os.path.getsize(f'{OUT}/man_{Q}.glb') / 1e6, 'MB')
