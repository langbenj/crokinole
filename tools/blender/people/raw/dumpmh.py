exec(open('/tmp/crok-people/dump.py').read().split('# scan')[0])
src=open('/home/claude/crokinole/tools/blender/people/preview.py').read()
sys.argv=['x','/dev/null','face']
src=src.split("c = bpy.data.cameras.new('c')")[0]
__file__='/home/claude/crokinole/tools/blender/people/preview.py'
src=src.replace("hair=('hair/short04', 'short04'), ","")
src=src.replace("b.inputs['Subsurface Weight'].default_value = .15",'pass').replace("o.modifiers.new('s', 'SUBSURF').render_levels = 1",'')
exec(src)
np.savez('/tmp/crok-people/mhface.npz',V=np.stack([V[:,0]*.1,-V[:,2]*.1,V[:,1]*.1],1))
s2=open('/tmp/crok-people/dump.py').read();s2=s2[s2.index('def ortho'):s2.index('for o in list')]
exec(s2)
ortho('mhfront',eye[0],eye[1]-.03,.32,800);print('C',eye[1]-.03)
