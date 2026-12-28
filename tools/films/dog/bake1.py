import json,numpy as np,cv2
r=json.load(open('/tmp/dogx.json'));o=r['out'][0];W=np.array(o['W']).reshape(-1,3);uv=np.array(o['uv']).reshape(-1,2);F=np.array(o['index']).reshape(-1,3)
film=np.array(r['film']).reshape(4,4).T;cw=np.array(r['cam']['world']).reshape(4,4).T
print('film vs cam',np.abs(film[:3,:3]-cw[:3,:3]).max(),film[:3,3]-cw[:3,3])
LENS,FAR,SH=38.65,1.15,16/9
inv=np.linalg.inv(film);p=(inv@np.c_[W,np.ones(len(W))].T).T[:,:3]   # film plane frame: plane at z=0, eye at z=+FAR
h=2*FAR*np.tan(np.radians(LENS/2));z=FAR-p[:,2];S=2048;H=1152
x=p[:,0]*FAR/z/(h*SH)+.5;y=.5-p[:,1]*FAR/z/h;s=np.c_[x*S,y*H]
np.savez('/tmp/dogp.npz',s=s,z=z,uv=uv,F=F,W=W)
tex=cv2.imread('/tmp/dogmap.png')
def raster(s,z,attr,W_,H_):
    zb=np.full((H_,W_),1e9,np.float32);out=np.zeros((H_,W_,attr.shape[1]),np.float32);fid=np.full((H_,W_),-1,np.int32)
    for i,t in enumerate(F):
        a,b,c=s[t];x0,x1=int(max(0,np.floor(min(a[0],b[0],c[0])))),int(min(W_-1,np.ceil(max(a[0],b[0],c[0]))));y0,y1=int(max(0,np.floor(min(a[1],b[1],c[1])))),int(min(H_-1,np.ceil(max(a[1],b[1],c[1]))))
        if x1<x0 or y1<y0:continue
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d;v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d
        m=(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001);Z=z[t[0]]*(1-u-v)+z[t[1]]*u+z[t[2]]*v;q=zb[y0:y1+1,x0:x1+1];m&=Z<q
        if not m.any():continue
        q[m]=Z[m];w=np.stack([1-u-v,u,v],-1)[m];out[y0:y1+1,x0:x1+1][m]=w@attr[t];fid[y0:y1+1,x0:x1+1][m]=i
    return zb,out,fid
if __name__=='__main__':
    zb,a,fid=raster(s,z,uv,S,H);im=cv2.remap(tex,(a[...,0]*tex.shape[1]).astype(np.float32),(a[...,1]*tex.shape[0]).astype(np.float32),cv2.INTER_LINEAR);im[fid<0]=(60,160,60);np.savez_compressed('/tmp/ras.npz',zb=zb,uvmap=a,fid=fid)
    cv2.imwrite('/tmp/dog3d.png',im);cap=cv2.VideoCapture('/home/claude/crokinole/packages/client/public/films/dog/pet1.mp4');ok,fr=cap.read();c=fr[:720];m=fr[720:,:,1];cv2.imwrite('/tmp/f0.png',c);cv2.imwrite('/tmp/f0m.png',m);print(fr.shape,tex.shape)
    fl=cv2.resize(c,(S,H),interpolation=cv2.INTER_CUBIC);mm=cv2.resize(m,(S,H));fl=(fl*(mm[...,None]/255.)+np.array([60,160,60])*(1-mm[...,None]/255.)).astype(np.uint8);cv2.imwrite('/tmp/film0.png',fl)
    ov=im.copy();cn,_=cv2.findContours((mm>128).astype(np.uint8),0,1);cv2.drawContours(ov,cn,-1,(0,0,255),2)
    v=np.hstack([fl[:, 400:1500],ov[:,400:1500]]);cv2.imwrite('/tmp/bk1.jpg',cv2.resize(v,None,fx=.85,fy=.85))
