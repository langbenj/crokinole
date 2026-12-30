import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,p):
        b=open(p,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.b=bytearray(b[28+n:])
    def view(s,i):
        a=s.j['accessors'][i];v=s.j['bufferViews'][a['bufferView']];d=CT[a['componentType']];k=NC[a['type']];st=v.get('byteStride') or k*np.dtype(d).itemsize;o=v.get('byteOffset',0)+a.get('byteOffset',0)
        return np.ndarray((a['count'],k),d,s.b,o,(st,np.dtype(d).itemsize))
    def get(s,i):
        a=s.j['accessors'][i];x=s.view(i).astype(np.float64)
        if a.get('normalized'):x=np.maximum(x/{5120:127,5121:255,5122:32767,5123:65535}[a['componentType']],-1)
        return x
    def mesh(s,n):return next(m for m in s.j['meshes'] if m['name']==n)['primitives'][0]
    def node(s,n):
        i=next(k for k,m in enumerate(s.j['meshes']) if m['name']==n);return next(x for x in s.j['nodes'] if x.get('mesh')==i)
    def save(s,p):
        J=json.dumps(s.j,separators=(',',':')).encode();J+=b' '*(-len(J)%4);B=bytes(s.b)+b'\0'*(-len(s.b)%4);open(p,'wb').write(struct.pack('<III',0x46546C67,2,28+len(J)+len(B))+struct.pack('<II',len(J),0x4E4F534A)+J+struct.pack('<II',len(B),0x4E4942)+B)
