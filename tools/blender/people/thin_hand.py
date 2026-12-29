"""Blender: thins the detailed hand to web size, keeping its UVs."""
import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from who import D as _D, SRC, TEX, MODELS, FILE
import bpy, numpy as np, os
D = _D; h = np.load(D + 'handfit.npz'); out = {}
for tag, r in (('high', .42), ('low', .13)):
    me = bpy.data.meshes.new('h'); me.from_pydata(h['v'].tolist(), [], h['f'].tolist()); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', h['uv'].reshape(-1)); o = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = r; d.delimit = {'UV'}; o.modifiers.new('t', 'TRIANGULATE')
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); F = np.zeros(len(e.polygons) * 3, int); e.polygons.foreach_get('vertices', F); U = np.zeros(len(e.loops) * 2); e.uv_layers[0].data.foreach_get('uv', U); out[tag + 'V'], out[tag + 'F'], out[tag + 'U'] = V.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 3, 2); print(tag, len(F) // 3); bpy.data.objects.remove(o)
np.savez(D + 'handthin.npz', **out)
