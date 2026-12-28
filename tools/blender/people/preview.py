"""Quick look at the unposed man in Cycles: python preview.py out.png face|q|side|body"""
import sys, bpy, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from mh import *; from man import shape
from mathutils import Vector
out, view = sys.argv[1], (sys.argv[2:] or ['face'])[0]
bpy.ops.wm.read_factory_settings(use_empty=True)
V, T, F, FT, G = shape()
def mk(name, V, F, uv, FT, tex, alpha=False, rough=.55):
    me = bpy.data.meshes.new(name); me.from_pydata([(x*.1, -z*.1, y*.1) for x, y, z in V], [], [list(dict.fromkeys(f)) for f in F]); me.update()
    l = me.uv_layers.new(); k = 0
    for f, ft in zip(F, FT):
        seen = []
        for a, b in zip(f, ft):
            if a in seen: continue
            seen.append(a); l.data[k].uv = uv[b]; k += 1
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tex); m.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    if alpha: m.node_tree.links.new(t.outputs[1], b.inputs['Alpha'])
    if name == 'body': b.inputs['Subsurface Weight'].default_value = .15; b.inputs['Subsurface Radius'].default_value = (.01, .003, .001)
    me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o
prox = {k: Proxy(*v) for k, v in dict(clothes=('clothes/male_casualsuit01', 'male_casualsuit01'), hair=('hair/short04', 'short04'), brows=('eyebrows/eyebrow001', 'eyebrow001'), lashes=('eyelashes/eyelashes01', 'eyelashes01'), eyes=('eyes/high-poly', 'high-poly')).items()}
dele = prox['clothes'].delete
keep = [i for i, g in enumerate(G) if g == 'body' and not (set(F[i]) <= dele)]
o = mk('body', V, [F[i] for i in keep], T, [FT[i] for i in keep], MD + 'skins/textures/middleage_lightskinned_male_diffuse.png')
o.modifiers.new('s', 'SUBSURF').render_levels = 1
tx = dict(clothes='clothes/male_casualsuit01/male_casualsuit01_diffuse.png', hair='hair/short04/short04_diffuse.png', brows='eyebrows/eyebrow001/eyebrow001.png', lashes='eyelashes/eyelashes01/eyelashes01.png', eyes='eyes/materials/grey_eye.png')
for k, p in prox.items():
    mk(k, p.fit(V), p.f.tolist(), p.uv, p.fuv.tolist(), MD + tx[k], alpha=k != 'clothes', rough=.15 if k == 'eyes' else .7)
eye = prox['eyes'].fit(V).mean(0) * .1
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(co)
tgt = Vector((0, -eye[2], eye[1] - .02)) if view != 'body' else Vector((0, 0, eye[1] - .45))
ang = {'face': 0, 'q': .6, 'side': 1.45, 'body': .2}[view]; d = 1.3 if view != 'body' else 3
co.location = tgt + Vector((np.sin(ang) * d, -np.cos(ang) * d, .03)); co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler(); c.lens = 130 if view != 'body' else 60
for loc, e, sz in (((-1.2, -1.5, .8), 35, .6), ((1.5, -.8, .3), 10, .8), ((.8, 1.2, .8), 25, .5)):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = sz; lo = bpy.data.objects.new('l', L); bpy.context.collection.objects.link(lo); lo.location = tgt + Vector(loc); lo.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .05, .06, 1)
r = bpy.context.scene; r.camera = co; r.render.engine = 'CYCLES'; r.cycles.samples = 20; r.cycles.use_denoising = True; r.render.resolution_x = r.render.resolution_y = 560; r.render.filepath = out
bpy.ops.render.render(write_still=True)
print('height', (V[:13380, 1].max() - V[:13380, 1].min()) * .1, 'eye', eye)
