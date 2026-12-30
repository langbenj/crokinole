"""Splits the body scan into the parts we keep (shirt, t-shirt, jeans, shoes; hair from the head source) and thins them out in Blender, keeping UVs."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE, WHO, own
import sys, os, bpy, numpy as np
D = _D
from PIL import Image
def tex(p, uv): im = np.asarray(Image.open(p).convert('RGB'), float) / 255; h, w = im.shape[:2]; return im[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
def weld(v, f, uv):
    k, i = np.unique(np.round(v, 5), axis=0, return_inverse=True); f = i.ravel()[f]; g = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); return k, f[g], uv[g]
def comps(f, n):
    p = np.arange(n)
    def find(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    for t in f:
        a, b, c = find(t[0]), find(t[1]), find(t[2]); p[b] = a; p[find(c)] = find(a)
    return np.array([find(t[0]) for t in f])
def thin(name, v, f, uv, ratio, vg=None):
    u = np.unique(f); m = -np.ones(len(v), int); m[u] = np.arange(len(u)); me = bpy.data.meshes.new(name); me.from_pydata(v[u].tolist(), [], m[f].tolist()); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv.reshape(-1))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.delimit = {'UV'}
    if vg is not None: g = o.vertex_groups.new(name='k'); [g.add([i], float(x), 'REPLACE') for i, x in enumerate(vg[u])]; d.vertex_group = 'k'; d.vertex_group_factor = 1
    t = o.modifiers.new('t', 'TRIANGULATE'); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); F = np.zeros(len(e.polygons) * 3, int); e.polygons.foreach_get('vertices', F); U = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', U)
    print(name, len(f), '->', len(F) // 3); return dict(V=V.reshape(-1, 3), F=F.reshape(-1, 3), U=U.reshape(-1, 3, 2))
bpy.ops.wm.read_factory_settings(use_empty=True)
b = np.load(D + 'scan.npz'); v, f, uv = weld(b['v'], b['f'], b['uv']); c = tex(D + 'scan_Image_0.png', uv.mean(1)); cen = v[f].mean(1)
warm = c[:, 0] - c[:, 2]; arm = (np.abs(cen[:, 0]) > .33); headz = (cen[:, 2] > 1.42) & (np.hypot(cen[:, 0], cen[:, 1] - .02) < .125)
skin = (arm & (warm > .06)) | (np.abs(cen[:, 0]) > .47) | (headz & (warm > .03)) | ((cen[:, 2] > 1.535) & (warm > -.03))
if own('BARE'): c = np.mean([tex(D + 'scan_Image_0.png', (uv * np.array(k)[:, None]).sum(1)) for k in ((.34, .33, .33), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.5, .5, 0), (0, .5, .5), (.5, 0, .5))], 0); arm, headz, skin = own('BARE')(c, cen) # where skin and cloth meet, and what is skin
if WHO == 'vera': # plum is warm too: skin is what is much redder than blue; over the collar only the plum stays (her own hair hangs there)
    rg = np.log((c[:, 0] + .02) / (c[:, 1] + .02)); red = rg > .58; tan = (rg > .24) & (rg < .58); skin = (arm & tan) | (np.abs(cen[:, 0]) > .50) | (headz & tan) | ((cen[:, 2] > 1.49) & ~red)
# close the ragged colour border: majority vote over neighbours, then drop crumbs
for _ in range(6):
    n = np.zeros(len(v)); k = np.zeros(len(v)); [np.add.at(n, f[:, i], skin) for i in range(3)]; [np.add.at(k, f[:, i], 1) for i in range(3)]; r = (n / np.maximum(k, 1))[f].mean(1); zone = arm | headz; skin = np.where(zone, r > .5, skin)
if WHO == 'vera': skin = skin | (tan & (arm | headz) & ~red)
keep = ~skin; cid = comps(f[keep], len(v)); u, n = np.unique(cid, return_counts=True); big = np.isin(cid, u[n > 250]); f, uv = f[keep][big], uv[keep][big]; cen = v[f].mean(1); print('cloth faces', len(f), 'parts', n[n > 250])
low = cen[:, 2] < own('WAIST', .80); out = {}
for nm, s, r in (('cloth', ~low, .85 if WHO == 'vera' else .54), ('legs', low, .15)): out[nm] = thin(nm, v, f[s], uv[s], r)
if own('CURLS'): out['clothfull'] = dict(V=v, F=f, U=uv) # curls.py looks after the thinned picture places
out['clothlo'], out['legslo'] = thin('clothlo', v, f[~low], uv[~low], .22), thin('legslo', v, f[low], uv[low], .06)
def short():
    h = np.load(D + 'head_src.npz'); v, f, uv = h['v'], h['f'], h['uv']; c = tex(D + 'hhead_Image_0.png', uv.mean(1)); cen = v[f].mean(1); lum = c @ [.3, .59, .11]
    brow = (cen[:, 1] < -.075) & (cen[:, 2] < own('FRINGE', 1.70)) & ((np.abs(cen[:, 0]) < .056) | (not own('BY_FORM'))); hair = (lum < own('HAIR_LUM', .47)) & (cen[:, 2] > 1.52) & ~brow & ((cen[:, 1] > -.055) | (cen[:, 2] > own('FRINGE', 1.70)) | ((np.abs(cen[:, 0]) > .056) & bool(own('BY_FORM')))); 
    if own('BY_FORM'): # shaded skin is orange, hair never is; and in the ears hardly anything is hair
        warm_ = c[:, 0] / (c[:, 2] + .02); ear_ = np.zeros(len(f), bool)
        for g_ in np.load(D + 'wrap.npz')['ears']: q_ = g_.mean(0); ear_ |= (np.hypot((cen[:, 1] - q_[1]) / .026, (cen[:, 2] - q_[2] + .001) / .037) < 1) & (cen[:, 0] * np.sign(q_[0]) > np.abs(g_[:, 0]).min() - .004)
        hair &= ~((warm_ > 1.85) & (lum > .10)) & ~(ear_ & (warm_ > 1.45))
        for _ in range(3): n = np.zeros(len(v)); k = np.zeros(len(v)); [np.add.at(n, f[:, i], hair) for i in range(3)]; [np.add.at(k, f[:, i], 1) for i in range(3)]; hair = (n / np.maximum(k, 1))[f].mean(1) > .5
    if own('BY_FORM'): hair &= (cen[:, 1] > .004) | (cen[:, 2] > 1.612); front_ = hair & (cen[:, 1] < -.05) & (cen[:, 0] > .004) & (cen[:, 0] < .0235) & (cen[:, 2] < 1.70); lo_ = cen[front_, 2].min() if front_.any() else 0; hair &= ~(front_ & (cen[:, 2] < lo_ + own('HOOK', 0))); print('one long lock ends at', lo_) # a shaded jaw is no hair
    for _ in range(3): n = np.zeros(len(v)); k = np.zeros(len(v)); [np.add.at(n, f[:, i], hair) for i in range(3)]; [np.add.at(k, f[:, i], 1) for i in range(3)]; hair = ((n / np.maximum(k, 1))[f].mean(1) > .5) & ~brow
    if own('CURLS'): hair &= np.mean([tex(D + 'hhead_Image_0.png', (uv * np.array(k)[:, None]).sum(1)) for k in ((.34, .33, .33), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8))], 0) @ [.3, .59, .11] < .44 # no scraps of forehead between the locks
    # the strands start a little behind the painted hairline; cards and the photo's own hair carry the edge
    from mathutils import kdtree
    sk = np.unique(f[(~hair) & (cen[:, 2] > 1.58) & (cen[:, 1] < .03)]); kd = kdtree.KDTree(len(sk)); [kd.insert(v[k], i) for i, k in enumerate(sk)]; kd.balance(); front = hair & (cen[:, 1] < .0) & (cen[:, 2] > 1.60); d = np.zeros(len(f)); idx = np.nonzero(front)[0]; d[idx] = [kd.find(cen[i])[2] for i in idx]; hair[idx] = d[idx] > own('HAIRLINE', .0095)
    cid = comps(f[hair], len(v)); u, n = np.unique(cid, return_counts=True); big = np.isin(cid, u[n > (3000 if own('BY_FORM') else 200)]); hf, hu = f[hair][big], uv[hair][big]; print('hair faces', len(hf), 'mean colour', c[hair].mean(0))
    if own('CURLS'): out['hair'] = out['hairlo'] = dict(V=v, F=hf, U=hu) # curls.py thins them
    else: out['hair'] = thin('hair', v, hf, hu, min(1, 14500 / len(hf))); out['hairlo'] = thin('hairlo', v, hf, hu, 7000 / len(hf)); 
    out['hairfull'] = dict(F=hf)
def long(): # longhair.py cut it out already; thinned without regard to the scan's thousand islands of uv, then unwrapped afresh (longhair.py bakes onto that)
    import subprocess; h = np.load(D + 'head_src.npz'); me = bpy.data.meshes.new('b'); me.from_pydata(h['v'].tolist(), [], h['f'].tolist()); o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o); r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0022; q = o.modifiers.new('s', 'SMOOTH'); q.factor = .5; q.iterations = 14; o.modifiers.new('t', 'TRIANGULATE')
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); F = np.zeros(len(e.polygons) * 3, int); e.polygons.foreach_get('vertices', F); print('one skin', len(F) // 3); np.savez(D + 'hairmesh.npz', v=V.reshape(-1, 3), f=F.reshape(-1, 3)); bpy.data.objects.remove(o); subprocess.run([os.environ.get('P', '/tmp/crok-people/mpv/bin/python'), _R + 'longhair.py', 'cut'], check=True)
    h = np.load(D + 'haircut.npz'); v, hf = h['v'], h['f']; u = np.unique(hf); m = -np.ones(len(v), int); m[u] = np.arange(len(u))
    for nm, n in (('hair', 20000), ('hairlo', 7000)):
        me = bpy.data.meshes.new(nm); me.from_pydata(v[u].tolist(), [], m[hf].tolist()); o = bpy.data.objects.new(nm, me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / len(hf); bpy.ops.object.modifier_apply(modifier='d')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.0015, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); me = o.data; me.calc_loop_triangles(); k = len(me.loop_triangles)
        V = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', V); F = np.zeros(k * 3, int); me.loop_triangles.foreach_get('vertices', F); L = np.zeros(k * 3, int); me.loop_triangles.foreach_get('loops', L); U = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)[L].reshape(-1, 3, 2); out[nm] = dict(V=V.reshape(-1, 3), F=F.reshape(-1, 3), U=U); print(nm, len(hf), '->', k, 'corners', len(np.unique(np.c_[F, np.round(U.reshape(-1, 2), 5)], axis=0))); o.select_set(False)
    out['hairfull'] = dict(F=h['full'])
def ropes(): # twists.py makes the hair: only where the scan has some is asked here
    import subprocess; subprocess.run([os.environ.get('P', '/tmp/crok-people/mpv/bin/python'), _R + 'longhair.py', 'mask'], check=True); out['hairfull'] = dict(F=np.load(D + 'hairmask.npz')['F']); print('hair of the scan', len(out['hairfull']['F']))
ropes() if own('TWISTS') else short()
np.savez(D + 'split.npz', **{f'{k}_{a}': x for k, d in out.items() for a, x in d.items()})
