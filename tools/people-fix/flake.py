# hair-thin leftovers over the forehead: too little hair round them to be a lock
import sys;LIM=float(sys.argv[1])
from hair2 import *
for g,q in((hi,'high'),(lo,'low')):
    m=g.mesh('hair');p=g.get(m['attributes']['POSITION']);F=g.view(m['indices'])[:,0].reshape(-1,3).astype(int);T=p[F];c=T.mean(1);ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2;f=(c[:,2]>.045)&(c[:,1]<1.31)
    t=cKDTree(c);near=np.array([ar[t.query_ball_point(x,.006)].sum() for x in c[f]])*1e6 # mm2 within 6 mm
    print(q,'front',f.sum(),'mm2',np.percentile(near,[1,5,10,20,50]).round(0));bad=np.zeros(len(F),bool)
    idx=np.nonzero(f)[0];bad[idx[near<LIM]]=True;print(' off',bad.sum(), c[bad].round(3)[:6].tolist());setmesh(g,'hair',F[~bad]);g.save(P+q+'.glb')
