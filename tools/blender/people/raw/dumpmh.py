import sys as _s, os; _R=os.path.dirname(os.path.abspath(__file__))+'/'; _s.path.insert(0, os.path.dirname(os.path.abspath(__file__))+'/..'); from who import D as _D, SRC, TEX, MODELS, FILE
exec(open(_R+'dump.py').read().split('# scan')[0])
src=open(_R+'../preview.py').read()
sys.argv=['x','/dev/null','face']
src=src.split("c = bpy.data.cameras.new('c')")[0]
__file__=_R+'../preview.py'
src=src.replace("hair=('hair/short04', 'short04'), ","")
src=src.replace("b.inputs['Subsurface Weight'].default_value = .15",'pass').replace("o.modifiers.new('s', 'SUBSURF').render_levels = 1",'')
exec(src)
from who import WHO
up=0.7793824980049442-(eye[1]-.03) if WHO == 'vera' else 0. # shorter people: their eyes at Ray's height, which wrap.py and headmesh.py count from
np.savez(_D+'mhface.npz',V=np.stack([V[:,0]*.1,-V[:,2]*.1,V[:,1]*.1+up],1))
s2=open(_R+'dump.py').read();s2=s2[s2.index('def ortho'):s2.index('for o in list')]
exec(s2)
ortho('mhfront',eye[0],eye[1]-.03,.32,1280);print('C',eye[1]-.03);np.save(_D+'mhc.npy',eye[1]-.03+up)
