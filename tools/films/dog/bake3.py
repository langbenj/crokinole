import numpy as np,cv2,json,sys
sys.path.insert(0,'/tmp')
from bake1 import *
q=np.load('/tmp/dg/st.npz');s2,z,W2,zb2,dogm=q['s2'],q['z'],q['W2'],q['zb2'],q['dogm'];T=1536
# --- the photo the film was made from, in the colours of the film
fr=cv2.imread('/tmp/f0.png').astype(np.float32);film0=cv2.resize(fr,(S,H),interpolation=cv2.INTER_CUBIC);photo=cv2.imread('/home/claude/films/dogplate.png').astype(np.float32)
g=lambda i,k:cv2.GaussianBlur(i,(0,0),k);dm=dogm.astype(np.float32)[...,None];n1=lambda i,k:g(i*dm,k)/(g(dm,k)[...,None] if g(dm,k).ndim==2 else g(dm,k)+1e-3)
photo=film0
def low(i):return g(i*dm,4)/(cv2.GaussianBlur(dm[...,0],(0,0),4)[...,None]+1e-3)
src=film0.clip(0,255);print('detail film/photo',(film0-low(film0))[dogm].std(),(photo-low(photo))[dogm].std())
# --- normals of the shaped model
e=np.cross(W2[F[:,1]]-W2[F[:,0]],W2[F[:,2]]-W2[F[:,0]]);
_,inv=np.unique(np.round(W2,5),axis=0,return_inverse=True);inv=inv.ravel();N=np.zeros((inv.max()+1,3));[np.add.at(N,inv[F[:,i]],e) for i in range(3)];N=N[inv];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
eye=film[:3,3]+film[:3,2]*FAR;V=eye-W2;V/=np.linalg.norm(V,axis=1,keepdims=True)
_,af,fi=raster(s2,z,np.c_[(N*V).sum(1)],S,H)
if af[fi>=0].mean()<0:N=-N
fac=(N*V).sum(1)
# --- each spot of the texture: where in the photo is it?
def rs(att):  # raster in texture space
    out=np.zeros((T,T,att.shape[1]),np.float32);hit=np.zeros((T,T),bool);P=uv*T-.5
    for t in F:
        a,b,c=P[t];x0,x1=int(max(0,np.floor(min(a[0],b[0],c[0]))-1)),int(min(T-1,np.ceil(max(a[0],b[0],c[0]))+1));y0,y1=int(max(0,np.floor(min(a[1],b[1],c[1]))-1)),int(min(T-1,np.ceil(max(a[1],b[1],c[1]))+1))
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9 or x1<x0 or y1<y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d;v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d
        m=(u>=-.02)&(v>=-.02)&(u+v<=1.02)
        if m.any():w=np.stack([1-u-v,u,v],-1)[m];out[y0:y1+1,x0:x1+1][m]=w@att[t];hit[y0:y1+1,x0:x1+1]|=m
    return out,hit
A,hit=rs(np.c_[s2,z,N,fac]);px,py,zz,nn,fc=A[...,0],A[...,1],A[...,2],A[...,3:6],A[...,6];nn/=np.linalg.norm(nn,axis=2,keepdims=True)+1e-6
R=lambda i,m=cv2.INTER_CUBIC:cv2.remap(i,px.astype(np.float32),py.astype(np.float32),m,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
zmin=cv2.erode(np.where(zb2>1e8,9,zb2).astype(np.float32),np.ones((3,3)));seen=(zz<R(zmin,cv2.INTER_NEAREST)+.012)
# keep clear of edges: outline and places where something nearer covers something farther
zf=np.where(zb2>1e8,9,zb2).astype(np.float32);jump=(cv2.dilate(zf,np.ones((3,3)))-cv2.erode(zf,np.ones((3,3))))>.05;dist=cv2.distanceTransform((~jump&dogm).astype(np.uint8),cv2.DIST_L2,5);inner=cv2.distanceTransform(dogm.astype(np.uint8),cv2.DIST_L2,5)
smooth=lambda x,a,b:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
c=hit*seen*smooth(fc,.12,.42)*smooth(R(dist.astype(np.float32),cv2.INTER_LINEAR),1.5,7)*smooth(R(inner.astype(np.float32),cv2.INTER_LINEAR),2,7);c=c.astype(np.float32);print('painted from the photo: %.0f%% of the coat'%(100*c[hit].mean()))
paint=R(src.astype(np.float32),cv2.INTER_LANCZOS4)
# --- the rest: colour by kind of fur and by which way it faces, learnt from what is seen
old=cv2.resize(tex,(T,T),interpolation=cv2.INTER_AREA).astype(np.float32);ob=g(old,1.5);tan=smooth(ob[...,2]-ob[...,0]*1.1,12,55);lum=ob.mean(2)
B=np.stack([np.ones_like(tan),nn[...,0],nn[...,1],nn[...,2],nn[...,0]*nn[...,1],nn[...,1]*nn[...,2],nn[...,0]*nn[...,2],nn[...,1]**2,nn[...,0]**2-nn[...,2]**2],-1)
fill=np.zeros((T,T,3),np.float32);pl=g(paint*c[...,None],3)/(g(c,3)[...,None]+1e-3)
for kind,wk in (('black',(1-tan)*(lum<40)),('tan',tan)):
    m=(c>.8)&(wk>.8);X=B[m];Y=np.log(np.clip(pl[m],2,255));
    if kind=='tan':X=np.c_[X,np.log(np.clip(lum[m],8,255))]
    G=np.linalg.solve(X.T@X+np.eye(X.shape[1])*len(X)*.01,X.T@Y);XX=B.reshape(-1,9)
    if kind=='tan':XX=np.c_[XX,np.log(np.clip(lum.reshape(-1),8,255))]
    lo,hi=np.percentile(Y,4,axis=0),np.percentile(Y,96,axis=0);E=np.exp(np.clip(XX@G,lo,hi)).reshape(T,T,3);print(kind,m.sum(),np.exp(Y.mean(0)));
    if kind=='black':blk=E
    else:tn=E
fill=blk*(1-tan[...,None])+tn*tan[...,None]
other=smooth(lum,40,75)*(1-tan) # collar, tag, claws, nose: the old picture, darker as in the photo
m=(c>.8)&(other>.8);k=(np.median(pl[m],0)/np.median(ob[m],0)) if m.sum()>200 else np.array([.6]*3);print('others',m.sum(),k);fill=fill*(1-other[...,None])+np.clip(ob*k,0,255)*other[...,None]
# fur: the fine drawing of the seen coat, laid over the unseen
hp=(src-g(src,2.2));pat=hp[int(.23*H/1):,:][:1];ys,xs=np.where(cv2.erode((dogm&(src.mean(2)<60)&(dist>40)).astype(np.uint8),np.ones((9,9)))>0)
print('fur patch from',len(ys));rng=np.random.default_rng(3);acc=np.zeros((T,T,3),np.float32);wa=np.zeros((T,T),np.float32);sz=72;win=np.outer(np.hanning(sz),np.hanning(sz)).astype(np.float32)
for y in range(-sz//2,T,sz//3):
    for x in range(-sz//2,T,sz//3):
        i=rng.integers(len(ys));cy,cx=np.clip(ys[i],sz//2,H-sz//2),np.clip(xs[i],sz//2,S-sz//2);p=hp[cy-sz//2:cy+sz//2,cx-sz//2:cx+sz//2]
        y0,x0=max(0,y),max(0,x);y1,x1=min(T,y+sz),min(T,x+sz);
        if y1<=y0 or x1<=x0:continue
        w_=win[y0-y:y1-y,x0-x:x1-x];acc[y0:y1,x0:x1]+=p[y0-y:y1-y,x0-x:x1-x]*w_[...,None];wa[y0:y1,x0:x1]+=w_**2
fur=acc/np.sqrt(wa+1e-3)[...,None];od=(old-g(old,4))
fill=fill+fur*(1-tan[...,None])*(1-other[...,None])*.8+od*(tan+other)[...,None]*.55
# --- together; colours of the fill follow the photo at its edge
near=g(c,18);dif=g((paint-fill)*c[...,None],18)/(near[...,None]+1e-3);fill=fill+dif*np.clip(near*2.2,0,1)[...,None]
cs=c[...,None];out=paint*cs+fill*(1-cs);out=np.clip(out,0,255)
# bleed over the seams of the unwrapping
hm=hit.astype(np.uint8);bad=(1-hm).astype(np.uint8);d_,lb=cv2.distanceTransformWithLabels(bad,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);yy,xx=np.where(hm>0);lut=np.zeros((lb.max()+1,2),int);lut[lb[yy,xx]]=np.c_[yy,xx];pt=lut[lb];out=out[pt[...,0],pt[...,1]]
cv2.imwrite('/tmp/dg/coat.png',out.astype(np.uint8));cv2.imwrite('/tmp/dg/conf.png',(c*255).astype(np.uint8))
# look: same view, and four others
def view(eye2,at,fov,Wd,Hd):
    f_=at-eye2;f_/=np.linalg.norm(f_);r_=np.cross(f_,[0,1,0]);r_/=np.linalg.norm(r_);u_=np.cross(r_,f_);p=W2-eye2;zz_=p@f_;k_=Hd/2/np.tan(np.radians(fov/2));sp=np.c_[Wd/2+p@r_/zz_*k_,Hd/2-p@u_/zz_*k_];_,a_,fi=raster(sp,zz_,uv,Wd,Hd);i=cv2.remap(out.astype(np.uint8),(a_[...,0]*T-.5).astype(np.float32),(a_[...,1]*T-.5).astype(np.float32),cv2.INTER_LINEAR);i[fi<0]=(70,90,120);return i
_,a_,fi=raster(s2,z,uv,S,H);same=cv2.remap(out.astype(np.uint8),(a_[...,0]*T-.5).astype(np.float32),(a_[...,1]*T-.5).astype(np.float32),cv2.INTER_LINEAR);same[fi<0]=(60,160,60);fl=film0.copy();fl[~dogm]=(60,160,60)
top=cv2.resize(np.hstack([fl[:,400:1500].clip(0,255).astype(np.uint8),same[:,400:1500]]),(1870,979));at=np.median(W2,0);at[1]+=.12
bot=np.hstack([view(np.array(e_),at,24,467,520) for e_ in ([0,.46,.72],[-.9,.2,.5],[1.9,.2,1.7],[1.9,.6,-.6])]);cv2.imwrite('/tmp/dg/look.jpg',np.vstack([top,cv2.resize(bot,(1870,520))]),[1,88])
