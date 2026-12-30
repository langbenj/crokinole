from g import *;from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
P='/home/claude/crokinole/packages/client/public/models/people/milo_'
def comps(g,n):
    m=g.mesh(n);p=g.get(m['attributes']['POSITION']);F=g.view(m['indices'])[:,0].reshape(-1,3).astype(int);_,w=np.unique(np.round(p,5),axis=0,return_inverse=True);w=w.ravel();W=w[F];k=w.max()+1;c=connected_components(coo_matrix((np.ones(len(F)*2),(np.r_[W[:,0],W[:,1]],np.r_[W[:,1],W[:,2]])),(k,k)),directed=False)[1];return p,F,c[W[:,0]]
if __name__=='__main__':
  for q in('low','high'):
      g=G(P+q+'.glb')
      for n in('hair','haircard'):
          p,F,c=comps(g,n);u,ct=np.unique(c,return_counts=True);front=[]
          for i in u:
              v=p[F[c==i]].reshape(-1,3);front.append(v[:,2].max()>.045 and v[:,1].min()<1.30)
          front=np.array(front);print(q,n,'pieces',len(u),'tris',len(F),'sizes',np.percentile(ct,[0,10,50,90,100]),'front pieces',front.sum(),'tris',ct[front].sum())
  