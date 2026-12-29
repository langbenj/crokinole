import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/..'); from who import D as _D, SRC, TEX, MODELS, FILE, own
import bpy,sys,numpy as np
sys.path.insert(0,_R+'..')
from mathutils import Vector
# scan. Everybody is built at Ray's size, so that his eyes, and with them every place named in the scripts, lie at the same height; assemble.py gives each his own size back
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC['body'])
def ortho(name,cx,cz,s,res):
    sc=bpy.context.scene
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
    L=bpy.data.lights.new('s','SUN');L.energy=2;L.angle=1;o=bpy.data.objects.new('s',L);o.rotation_euler=(1.2,0,.2);sc.collection.objects.link(o)
    c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=s;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);sc.camera=co;co.location=(cx,-3,cz);co.rotation_euler=(np.pi/2,0,0)
    sc.view_settings.view_transform='Standard'
    sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=True;sc.render.resolution_x=sc.render.resolution_y=res;sc.render.filepath=f'{_D}{name}.png';bpy.ops.render.render(write_still=True)
for o in list(bpy.data.objects):
    if o.name.startswith('Icos'): bpy.data.objects.remove(o)
o=bpy.data.objects['Mesh_0'];me=o.data;mw=np.array(o.matrix_world)
n=len(me.vertices);v=np.zeros(n*3);me.vertices.foreach_get('co',v);v=v.reshape(-1,3)@mw[:3,:3].T+mw[:3,3]; at_=lambda p: np.asarray(p)+own('MOVE',(0,0,0)); v=at_(v)
K=own('SCALE',1.);v=v*K
me.calc_loop_triangles();m=len(me.loop_triangles);t=np.zeros(m*3,int);me.loop_triangles.foreach_get('vertices',t);l=np.zeros(m*3,int);me.loop_triangles.foreach_get('loops',l)
uv=np.zeros(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2)[l].reshape(-1,3,2)
W=np.zeros((n,len(o.vertex_groups)));
for i,x in enumerate(me.vertices):
    for g in x.groups:W[i,g.group]=g.weight
arm=bpy.data.objects['Armature']
np.savez(_D+'scan.npz',v=v,f=t.reshape(-1,3),uv=uv,W=W,wn=np.array([g.name for g in o.vertex_groups]),bn=np.array([b.name for b in arm.data.bones]),bh=at_(np.array([list(np.array(arm.matrix_world@b.head_local)*K) for b in arm.data.bones])))
for q in list(bpy.data.objects):
    if q.parent is None: q.scale=[x*K for x in q.scale]
if not own('MOVE'): ortho('scanface',0,1.635,.32,1280)
for i in bpy.data.images:
    if i.size[0] and not i.name.startswith('Render'): i.filepath_raw=f'{_D}scan_{i.name}.png'; i.file_format='PNG'; i.save()
