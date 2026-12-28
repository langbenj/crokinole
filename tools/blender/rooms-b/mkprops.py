"""python mkprops.py <room>: exports the moving pieces of a room to props.glb and props-low.glb."""
import sys, os, subprocess, importlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
name = sys.argv[1]; C = importlib.import_module(name); os.nice(3); objs = []
for k, v in C.props().items():
    keep = [o for o in v if o.type == 'MESH']
    for o in keep: o.location = o.location
    j = join(keep, k); objs.append(j); print(k, tris(j))
for o in objs:
    for a in ('lmw', 'near'): o.data.attributes.remove(o.data.attributes[a])
export(objs, f'{TMP}/{name}_props.glb'); out = f'{PUB}/models/rooms/{name}'; pk = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pack.mjs')
subprocess.run(['node', pk, f'{TMP}/{name}_props.glb', f'{out}/props.glb', '--tex', '512'], check=True); subprocess.run(['node', pk, f'{TMP}/{name}_props.glb', f'{out}/props-low.glb', '--tex', '256', '--q', '75', '--simplify', '.6'], check=True)
