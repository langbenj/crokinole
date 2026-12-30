import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/..'); from who import D as _D, SRC, TEX, MODELS, FILE
import bpy,numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC['head'])
Vs=[];Fs=[];U=[];b=0
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith('Icos'):continue
    me=o.data;mw=np.array(o.matrix_world);n=len(me.vertices);v=np.zeros(n*3);me.vertices.foreach_get('co',v);v=v.reshape(-1,3)@mw[:3,:3].T+mw[:3,3]
    me.calc_loop_triangles();m=len(me.loop_triangles);t=np.zeros(m*3,int);me.loop_triangles.foreach_get('vertices',t);l=np.zeros(m*3,int);me.loop_triangles.foreach_get('loops',l)
    uv=np.zeros(len(me.loops)*2);me.uv_layers[0].data.foreach_get('uv',uv);Vs.append(v);Fs.append(t.reshape(-1,3)+b);U.append(uv.reshape(-1,2)[l].reshape(-1,3,2));b+=n;print(o.name,n,m,v.min(0),v.max(0),[x.name for x in me.materials])
np.savez(_D+'hhead.npz',v=np.concatenate(Vs),f=np.concatenate(Fs),uv=np.concatenate(U))
for i in bpy.data.images: print(i.name,i.size[:]); i.filepath_raw=f"{_D}hhead_{'Image_0' if i.name.startswith('texture') else i.name}.png"; i.file_format='PNG'; i.save()
