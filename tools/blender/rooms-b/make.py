"""python make.py <cottage|hall|cafe> [res] [spp] [passes]: builds, bakes, captures reflections and light probes, exports.

Writes into packages/client/public/models/rooms/<room>: room.glb, room-low.glb, light.webp, light-low.webp, env.hdr, and the numbers to
packages/client/src/rooms/<room>.light.json. Every step is kept short because the machine is shared."""
import sys, os, json, subprocess, importlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
name = sys.argv[1]; res = int(sys.argv[2]) if len(sys.argv) > 2 else 1024; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 16; passes = int(sys.argv[4]) if len(sys.argv) > 4 else 2
C = importlib.import_module(name); os.nice(5)
C.build(); objs = [o for o in bpy.data.objects if o.type == 'MESH']
key = C.lights()
proxy = [cyl('proxyboard', 0, .7402, 0, .40, .055, mat('proxy', (.45, .24, .10), .4), 64)]  # the board darkens the table under it
for p in getattr(C, 'PEOPLE', []): proxy.append(lathe('proxyman', p[0], p[1], p[2], [(.05, 0), (.17, .08), (.2, .3), (.19, .5), (.07, .58), (.1, .7), (.09, .84), (0, .88)], mat('proxyc', (.2, .2, .22), .9), 14))
room = join(objs, 'room'); unwrap(room, res, 2.2)
far, near = split_near(room)
out = f'{PUB}/models/rooms/{name}'; meta = {}
f = bake(far, res, spp, key, passes, direct_key=True); n = bake(near, res, spp, key, passes)
# denoise apart so sunlit walls never bleed into the table, then take each texel from whoever filled it
m = n.max(2, keepdims=True) > 0; a = np.where(m, denoise(np.nan_to_num(n)), denoise(np.nan_to_num(f))); np.save(f'{TMP}/{name}_lm.npy', a)
meta['max'] = save_lightmap(a, f'{out}/light.webp', low=f'{out}/light-low.webp')
for o in proxy: o.hide_render = True
pano(0, .80, 0, 512, f'{out}/env.hdr', spp=24)
meta['probes'] = {k: ambient_cube(*p) for k, p in C.PROBES.items()}
json.dump(meta, open(f'{REPO}/packages/client/src/rooms/{name}.light.json', 'w'), indent=1)
export([far, near], f'{TMP}/{name}.glb')
bpy.ops.wm.save_as_mainfile(filepath=f'{TMP}/{name}.blend')
pk = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pack.mjs')
subprocess.run(['node', pk, f'{TMP}/{name}.glb', f'{out}/room.glb', '--tex', '1024'], check=True)
low = ['--simplify', str(C.LOW)] if getattr(C, 'LOW', None) else []
subprocess.run(['node', pk, f'{TMP}/{name}.glb', f'{out}/room-low.glb', '--tex', '384', '--q', '78', *low], check=True)
