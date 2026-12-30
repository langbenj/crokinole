from tee import *;from scipy.interpolate import BSpline;from scipy.spatial import cKDTree
import sys
gh,mh,ph,nh,uh,Fh=load('high');th=tex('cloth_color_high');blur=lambda t,s:cv2.GaussianBlur(t,(0,0),s)
def cream(p,F,uv,t):
    c=samp(blur(t,2),uv[F].mean(1));cv=[samp(blur(t,1.5),uv[F[:,k]]) for k in range(3)];f=lambda c:(c[:,2]>c[:,0]*.6)&(c[:,0]>120);ce=p[F].mean(1);return f(c)&(ce[:,2]>.02)&(np.abs(ce[:,0])<.075),f(cv[0])&f(cv[1])&f(cv[2])
C,_=cream(ph,Fh,uh,th);ce=ph[Fh].mean(1);nz=np.cross(ph[Fh[:,1]]-ph[Fh[:,0]],ph[Fh[:,2]]-ph[Fh[:,0]]);ar=np.linalg.norm(nz,axis=1);C&=(nz[:,2]/np.maximum(ar,1e-12)>.35)
# points spread over the T-shirt by area
rng=np.random.default_rng(1);I=np.nonzero(C)[0];pick=rng.choice(I,9000,p=ar[I]/ar[I].sum());b=rng.dirichlet((1,1,1),9000);Q=(ph[Fh[pick]]*b[...,None]).sum(1);print('tee tris',C.sum(),Q.min(0).round(3),Q.max(0).round(3))
y0,y1=.93,1.385;kn=np.r_[[y0]*3,np.linspace(y0,y1,6),[y1]*3];nb=len(kn)-4
def basis(x,y):
    B=BSpline.design_matrix(np.clip(y,y0,y1-1e-9),kn,3).toarray();X=np.c_[np.ones_like(x),x*10,(x*10)**2];return (B[:,:,None]*X[:,None,:]).reshape(len(x),-1)
A=basis(Q[:,0],Q[:,1]);w=np.ones(len(Q));D=np.kron(np.diff(np.eye(nb),2,axis=0),np.eye(3))*6
for _ in range(25):
    W=np.sqrt(w)[:,None];s=np.linalg.lstsq(np.r_[A*W,D],np.r_[Q[:,2]*W[:,0],np.zeros(len(D))],rcond=None)[0];r=Q[:,2]-A@s;w=1/np.maximum(1,np.abs(r)/.0015)
print('off the old surface, mm',np.percentile(np.abs(r)*1000,[50,90,99]).round(1))
fz=lambda x,y:basis(x,y)@s
# upper end: just under the band
top=ph[np.unique(Fh[C])];xs=np.linspace(-.07,.07,15);tp=np.array([top[np.abs(top[:,0]-x)<.012][:,1].max() if (np.abs(top[:,0]-x)<.012).any() else np.nan for x in xs]);ok=~np.isnan(tp);tc=np.polyfit(xs[ok]**2,tp[ok],1);print('top',tp.round(3),tc)
def grid(nx,ny,q):
    g,m,p,n,uv,F=load(q);t=tex('cloth_color_'+q);c,all3=cream(p,F,uv,t);x=np.linspace(-.098,.098,nx);v=np.linspace(0,1,ny);Y=np.empty((ny,nx));X=np.tile(x,(ny,1));tl=np.polyval(tc,x**2)+.004
    for i in range(nx):Y[:,i]=.935+(tl[i]-.935)*v
    Z=fz(X.ravel(),Y.ravel()).reshape(ny,nx);Z+=.0045*np.clip((Y-1.29)/.03,0,1)*np.clip((.05-np.abs(X))/.02,0,1)  # clear of the skin below the neck
    # never through the blouse: the blouse in front of each point
    cq=p[F].mean(1);red=~c&(cq[:,2]>.02)&~((np.abs(cq[:,0]+.004)<.034)&(cq[:,1]<1.375));Pr=p[F][red]
    def front(px,py):
        a,b_,c_=Pr[:,0,:2],Pr[:,1,:2],Pr[:,2,:2];d=(b_[:,1]-c_[:,1])*(a[:,0]-c_[:,0])+(c_[:,0]-b_[:,0])*(a[:,1]-c_[:,1]);d=np.where(np.abs(d)<1e-12,1e-12,d);u=((b_[:,1]-c_[:,1])*(px-c_[:,0])+(c_[:,0]-b_[:,0])*(py-c_[:,1]))/d;w_=((c_[:,1]-a[:,1])*(px-c_[:,0])+(a[:,0]-c_[:,0])*(py-c_[:,1]))/d;k=(u>=0)&(w_>=0)&(u+w_<=1)
        return (u*Pr[:,0,2]+w_*Pr[:,1,2]+(1-u-w_)*Pr[:,2,2])[k].min() if k.any() else 9
    L=np.array([front(a,b) for a,b in zip(X.ravel(),Y.ravel())]).reshape(ny,nx)-.0035;cut=np.maximum(0,Z-L);print(q,'pushed under the blouse, mm',(cut.max()*1000).round(1),(cut>0).sum());cut=cv2.GaussianBlur(cut.astype(np.float32),(0,0),1.0);Z=np.minimum(Z-cut,L)
    P=np.c_[X.ravel(),Y.ravel(),Z.ravel()]
    gy,gx=np.gradient(Z,axis=0),np.gradient(Z,axis=1);dy=np.gradient(Y,axis=0);dx=np.gradient(X,axis=1);N=np.c_[(-gx/dx).ravel(),(-gy/dy).ravel(),np.ones(nx*ny)];N/=np.linalg.norm(N,axis=1)[:,None]
    k=np.arange(nx*ny).reshape(ny,nx);a,b,c2,d=k[:-1,:-1].ravel(),k[:-1,1:].ravel(),k[1:,1:].ravel(),k[1:,:-1].ravel();T=np.r_[np.c_[a,b,c2],np.c_[a,c2,d]]
    # bones: from the old T-shirt round about, evened out
    ja,wa=g.view(m['attributes']['JOINTS_0']),g.get(m['attributes']['WEIGHTS_0']);src=np.unique(F[c]);nj=len(g.j['skins'][0]['joints']);W=np.zeros((len(src),nj));np.add.at(W,(np.repeat(np.arange(len(src)),4),ja[src].astype(int).ravel()),wa[src].ravel())
    dd,ii=cKDTree(p[src]).query(P,min(14,len(src)));q_=1/(dd+.012)**2;Wp=(W[ii]*q_[...,None]).sum(1)/q_.sum(1)[:,None];Wp=Wp.reshape(ny,nx,nj)
    Wp=np.dstack([cv2.GaussianBlur(Wp[...,j].astype(np.float32),(0,0),ny/14) for j in range(nj)]).reshape(-1,nj);o=np.argsort(-Wp,1)[:,:4];ww=np.take_along_axis(Wp,o,1);ww/=ww.sum(1)[:,None]
    # one clean spot of the cloth picture for all of it; the knit itself is drawn by the shader
    N_=tex('cloth_normal_'+q);h=t.shape[0];lab=blur(t,3).astype(float);var=blur((t.astype(np.float32)-blur(t.astype(np.float32),6))**2,6).sum(2);best=None
    for f in np.nonzero(c&all3)[0]:
        e=uv[F[f]].mean(0);yy,xx=int(e[1]%1*h),int(e[0]%1*h);n_=cv2.resize(N_,(h,h))[yy,xx].astype(float);col=lab[yy,xx];sc=var[yy,xx]+.3*np.abs(n_-[255,128,128]).sum()+.6*np.abs(col[::-1]-[203,184,155]).sum()
        if best is None or sc<best[0]:best=(sc,e,col[::-1])
    print(q,'spot',best);U=np.tile(best[1],(len(P),1))
    return g,m,p,F,c,all3,P,N,T,o,ww,U
from setm import setmesh

def enc(g,i,x):
    a=g.j['accessors'][i];ct=a['componentType'];d=CT[ct]
    return np.round(x*{5120:127,5121:255,5122:32767,5123:65535}[ct]).astype(d) if a.get('normalized') else x.astype(d)
for q,nx,ny in(('high',29,61),('low',15,31)):
    g,m,p,F,c,all3,P,N,T,o,ww,U=grid(nx,ny,q);A=m['attributes'];ce=p[F].mean(1)
    zf=fz(ce[:,0],ce[:,1]);two=sum(((lambda q_:(q_[:,2]>q_[:,0]*.6)&(q_[:,0]>120))(samp(blur(tex('cloth_color_'+q),1.5),g.get(A['TEXCOORD_0'])[F[:,k]]))).astype(int) for k in range(3));off=((c&all3)|((two>=2)&(np.abs(ce[:,0])<.06)&(p[F][:,:,2].min(1)>zf-.012)))&(ce[:,1]<np.polyval(tc,ce[:,0]**2)+.003)&(ce[:,2]>zf-.03)&(ce[:,2]>0)  # the old T-shirt goes, flap and all
    ex={}
    for k,i in A.items():
        v={'POSITION':P,'NORMAL':N,'TEXCOORD_0':U,'JOINTS_0':o,'WEIGHTS_0':ww}.get(k)
        if v is None:print('extra',k,np.array(g.get(i))[np.unique(F[c])].mean(0));v=np.tile(np.median(g.get(i)[np.unique(F[c])],0),(len(P),1))
        ex[k]=enc(g,i,v)
    print(q,'removed',off.sum(),'added',len(T));setmesh(g,'cloth',np.r_[F[~off],T+len(p)],ex);g.save('/home/claude/crokinole/packages/client/public/models/people/vera_'+q+'.glb')
