import numpy as np,cv2,json,sys
sys.path.insert(0,'/tmp')
from bake1 import *
from scipy.interpolate import RBFInterpolator
ids=[7016,13024,8913,10162,10197,8168,1426,16371,1101,16421,6520,874,11390,2531,18818,8502,19989,9475]
src=open('/tmp/fit.py').read();L=eval(src[src.index('L=[')+2:src.index('\nfid=')]);f=np.array([[a[0][0]/.85+400,a[0][1]/.85] for a in L]);w=np.array([a[2] for a in L])
# --- 1. field: model picture -> film picture. Landmarks first, then dense flow.
rb=RBFInterpolator(s[ids],f-s[ids],kernel='thin_plate_spline',smoothing=(40/w),degree=1)
def rbf(p):return np.clip(rb(p),-45,45)
zb,a,fid=raster(s,z,uv,S,H);im=cv2.remap(tex,(a[...,0]*tex.shape[1]).astype(np.float32),(a[...,1]*tex.shape[0]).astype(np.float32),cv2.INTER_LINEAR);mask3=(fid>=0)
s1=s+rbf(s);zb1,a1,fid1=raster(s1,z,uv,S,H);im1=cv2.remap(tex,(a1[...,0]*tex.shape[1]).astype(np.float32),(a1[...,1]*tex.shape[0]).astype(np.float32),cv2.INTER_LINEAR);m1=fid1>=0
fr=cv2.imread('/tmp/f0.png');mt=cv2.imread('/tmp/f0m.png',0);film0=cv2.resize(fr,(S,H),interpolation=cv2.INTER_CUBIC);mm=cv2.resize(mt,(S,H),interpolation=cv2.INTER_CUBIC);
n,lab,st,_=cv2.connectedComponentsWithStats((mm>128).astype(np.uint8));k=1+np.argmax(st[1:,4]);dogm=(lab==k)
def feat(i,m): # what both pictures share: outline, tan against black
    t=i.astype(np.float32);l=t.mean(2);r=np.clip((t[...,2]-t[...,0]*1.15)/60,0,1);o=np.where(m,90+130*r+np.clip(l,0,60)*.4,0);return cv2.GaussianBlur(o,(0,0),2).clip(0,255).astype(np.uint8)
A,B=feat(im1,m1),feat(film0,dogm);d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM);d.setFinestScale(1);d.setVariationalRefinementIterations(8);fl=d.calc(A,B,None)
mag=np.hypot(*np.moveaxis(fl,2,0));ok=m1&(mag<34);wt=ok.astype(np.float32);sg=13
fs=np.stack([cv2.GaussianBlur(fl[...,i]*wt,(0,0),sg)/(cv2.GaussianBlur(wt,(0,0),sg)+1e-4) for i in (0,1)],-1)
near=cv2.GaussianBlur(wt,(0,0),sg);fs*=np.clip(near*3,0,1)[...,None]
def samp(img,p):return cv2.remap(img.astype(np.float32),p[:,0].astype(np.float32)[None],p[:,1].astype(np.float32)[None],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
s2=s1+samp(fs,s1)
# --- 2. move the surface, in the plane of the picture
dpx=s2-s;pm=h/H/FAR;dl=np.c_[dpx[:,0]*z*pm,-dpx[:,1]*z*pm,np.zeros(len(z))];dW=dl@film[:3,:3].T;print('moved cm: median %.2f max %.2f'%(np.median(np.linalg.norm(dW,axis=1))*100,np.linalg.norm(dW,axis=1).max()*100))
M=np.array(o['M']).reshape(-1,4,4).transpose(0,2,1)[:,:3,:3];dB=np.linalg.solve(M,dW[...,None])[...,0];pos=np.array(o['pos']).reshape(-1,3)
np.savez('/tmp/dg/shape.npz',pos=pos,dB=dB)
zb2,a2,fid2=raster(s2,z,uv,S,H);im2=cv2.remap(tex,(a2[...,0]*tex.shape[1]).astype(np.float32),(a2[...,1]*tex.shape[0]).astype(np.float32),cv2.INTER_LINEAR);im2[fid2<0]=(60,160,60)
np.savez('/tmp/dg/st.npz',s2=s2,z=z,W2=W+dW,uv=uv,F=F,zb2=zb2,dogm=dogm)
ov=im2.copy();cn,_=cv2.findContours(dogm.astype(np.uint8),0,1);cv2.drawContours(ov,cn,-1,(0,0,255),2);bl=film0.copy();bl[~dogm]=(60,160,60);mix=(im2*.5+bl*.5).astype(np.uint8)
cv2.imwrite('/tmp/dg/w.jpg',cv2.resize(np.hstack([ov[:,400:1500],mix[:,400:1500]]),None,fx=.85,fy=.85))
