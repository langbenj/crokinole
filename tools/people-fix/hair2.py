from hair import comps,P;from g import *;import subprocess
from scipy.spatial import cKDTree
def orig(q):open(f'/home/claude/face/o_{q}.glb','wb').write(subprocess.run(['git','-C','/home/claude/crokinole','show',f'HEAD:packages/client/public/models/people/milo_{q}.glb'],capture_output=True).stdout);return G(f'/home/claude/face/o_{q}.glb')
def setmesh(g,name,F,extra=None):
    """new faces (and, with extra, other vertices); every other piece of the file stays as it is"""
    m=g.mesh(name);jo=g.j;A=m['attributes'];keep,inv=np.unique(F,return_inverse=True);new={}
    for k,i in A.items():
        x=np.array(g.view(i));new[i]=(x if extra is None else np.r_[x,extra[k].astype(x.dtype)])[keep]
    it=CT[jo['accessors'][m['indices']]['componentType']];new[m['indices']]=inv.reshape(-1,1).astype(it)
    own={jo['accessors'][i]['bufferView']:i for i in new};users=[a.get('bufferView') for a in jo['accessors']];assert all(users.count(v)==1 for v in own)
    B=bytearray()
    for vi,v in enumerate(jo['bufferViews']):
        while len(B)%4:B.append(0)
        if vi in own:
            i=own[vi];x=np.ascontiguousarray(new[i]);a=jo['accessors'][i];st=x.shape[1]*x.dtype.itemsize;pad=-st%4 if i!=m['indices'] else 0
            if pad:x=np.pad(x.view(np.uint8).reshape(len(x),-1),((0,0),(0,pad)))
            d=x.tobytes();v.pop('byteStride',None)
            if pad:v['byteStride']=st+pad
            a.pop('byteOffset',None);a['count']=len(new[i])
            if 'min' in a:a['min']=[float(q) for q in new[i].min(0)];a['max']=[float(q) for q in new[i].max(0)]
        else:d=bytes(g.b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
        v['byteOffset']=len(B);v['byteLength']=len(d);B+=d
    jo['buffers'][0]['byteLength']=len(B);g.b=B
hi,lo=orig('high'),orig('low')
if any('images' in x.j for x in(hi,lo)):print('has pictures')
H=hi.mesh('hair');L=lo.mesh('hair');ph=hi.get(H['attributes']['POSITION']);pl=lo.get(L['attributes']['POSITION']);Fh=hi.view(H['indices'])[:,0].reshape(-1,3).astype(int);Fl=lo.view(L['indices'])[:,0].reshape(-1,3).astype(int)
sk=hi.get(hi.mesh('skin')['attributes']['POSITION'])
ch,cl=ph[Fh].mean(1),pl[Fl].mean(1)
box=lambda c,m:(c[:,2]>.012+m)&(c[:,1]<1.318-m)
a,b=box(ch,0),box(cl,.006);print('fringe high tris',a.sum(),'low tris replaced',b.sum())
assert {k:hi.j['accessors'][i]['componentType'] for k,i in H['attributes'].items()}=={k:lo.j['accessors'][i]['componentType'] for k,i in L['attributes'].items()}
# joints must mean the same in both files
jn=lambda g:[g.j['nodes'][i]['name'] for i in g.j['skins'][0]['joints']];assert jn(hi)==jn(lo)
setmesh(lo,'hair',np.r_[Fl[~b],Fh[a]+len(pl)],{k:np.array(hi.view(i)) for k,i in H['attributes'].items()})
# loose painted strands: none over the face, only where there is hair behind them
T=cKDTree(ph[Fh].mean(1))
for g,q in((hi,'high'),(lo,'low')):
    p,F,c=comps(g,'haircard');bad=set()
    for i in np.unique(c):
        v=p[F[c==i]].reshape(-1,3)
        if v[:,2].max()>.02 and v[:,1].min()<1.318 : bad.add(i)
    k=~np.isin(c,list(bad));print(q,'cards',len(np.unique(c)),'removed',len(bad));setmesh(g,'haircard',F[k]);g.save(P+q+'.glb')
