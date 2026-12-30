from g import *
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
