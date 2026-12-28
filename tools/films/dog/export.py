import json,base64,io
from PIL import Image
from playwright.sync_api import sync_playwright
JS="""async()=>{const S=__crok.scene,d=S.debug;const nap=t=>new Promise(r=>setTimeout(r,t));d.pause(true);const run=s=>{for(let t=0;t<s;t+=1/60)d.step(1/60)};S.setView('match');S.setBoard([]);S.setTurn(false,7);run(2);const all=()=>[...document.querySelectorAll('video')].filter(v=>/dog/.test(v.src));for(let i=0;i<60;i++){if(all().length&&all().every(x=>x.readyState>=3))break;await nap(500)}
S.pet();for(let i=0;i<26;i++){run(.1);await nap(40)}window.__dogplace();run(.5);d.scene.updateMatrixWorld(true);const D=d.scene.getObjectByName('rottweiler'),out=[];const cam=d.view.cam;const f=a=>Array.from(a);
let map=null;D.traverse(o=>{if(!o.isSkinnedMesh)return;const g=o.geometry,P=g.attributes.position,n=P.count,W=[],M=[];const V=cam.position.clone(),B=o.matrixWorld.clone(),A=B.clone();o.skeleton.update();const si=g.attributes.skinIndex,sw=g.attributes.skinWeight,bm=o.skeleton.boneMatrices;
for(let i=0;i<n;i++){const e=new Float64Array(16);for(let k=0;k<4;k++){const w=sw.getComponent(i,k),b=si.getComponent(i,k)*16;for(let q=0;q<16;q++)e[q]+=w*bm[b+q]}A.fromArray(e).premultiply(o.bindMatrixInverse).multiply(o.bindMatrix).premultiply(o.matrixWorld);M.push(...A.elements.map(x=>+x.toFixed(7)));V.fromBufferAttribute(P,i).applyMatrix4(A);W.push(V.x,V.y,V.z)}
const pos=[],uv=[];for(let i=0;i<n;i++){pos.push(P.getX(i),P.getY(i),P.getZ(i));uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i))}
out.push({name:o.name,pos,W,M,uv,index:f(g.index.array)});const im=o.material.map.image,c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);map=[c.toDataURL('image/png'),o.material.map.flipY,o.material.map.repeat.toArray()]});
const F=d.scene.getObjectByName('film-dog').parent;return {out,map,cam:{world:f(cam.matrixWorld.elements),fov:cam.fov,aspect:cam.aspect},film:f(F.matrix.elements),mirror:0}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    g=b.new_page(viewport={'width':1280,'height':720});g.on('pageerror',lambda e:print('PE',e,flush=True));g.goto('http://localhost:5220/?picture=high',timeout=200000);g.wait_for_function("window.__crok&&__crok.booted",timeout=200000)
    r=g.evaluate(JS);json.dump(r,open('/tmp/dogx.json','w'));u,flip,rep=r['map'];Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).save('/tmp/dogmap.png');print(flip,rep,[(o['name'],len(o['pos'])//3,len(o['index'])//3) for o in r['out']],r['cam']['fov']);b.close()
