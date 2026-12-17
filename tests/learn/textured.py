"""Extract only head geometry from a local authorized HSRD-100 package.
Process textures as UV samples at render time. Do not distribute the source.
Digital Reality Lab, CC BY 4.0. Internal development material only.
"""
from paired import folder,poses,root
import os,json,sys,zipfile,subprocess,numpy as np,cv2,tempfile
from scipy.spatial.transform import Rotation
sys.path.insert(0,'tests')
from iso_render import raster,unit,interp,normals
from pathlib import Path
def load(key):
 filename=folder/(key+'-Scan.zip')
 cache=folder/(key+'-head.npz')
 if cache.exists():
    with np.load(cache,allow_pickle=False) as z:return {k:z[k] for k in z.files}
 if not (folder/'read').exists():
    subprocess.check_call(['gcc','-O3','tests/learn/vertices.c','-o',str(folder/'read')])
 cv2.setNumThreads(1)
 with zipfile.ZipFile(filename)as z,tempfile.TemporaryDirectory(dir=folder)as d:
    m=Path(d)/'v';u=Path(d)/'uv';f=Path(d)/'f'
    q=subprocess.Popen(['unzip','-p',str(filename),'*.obj'],stdout=subprocess.PIPE)
    subprocess.check_call([str(folder/'read'),str(m),str(u),str(f)],stdin=q.stdout)
    assert q.wait()==0
    v=np.fromfile(m,'f').reshape(-1,3).astype(float)
    uv=np.memmap(u,dtype='f',mode='r').reshape(-1,2)
    tri=np.memmap(f,dtype=np.int32,mode='r').reshape(-1,3,2)
    # Upright reconstruction, millimetre rig coordinates. No whole-body images.
    p=v[:,[0,2,1]]*[1000,1000,-1000]
    assert 800<np.ptp(p[:,1])<2800
    high=np.percentile(p[:,1],99.96)
    focus=p[p[:,1]>high-171];center=np.median(focus,axis=0);center[1]=high-132
    p-=center
    keep=(p[:,1]>-148)&(abs(p[:,0])<191)&(abs(p[:,2])<207)
    choose=keep[tri[:,:,0]].all(1)
    a=tri[choose]
    indices,new=np.unique(a[:,:,0],return_inverse=True)
    vertices=p[indices];T=new.reshape(-1,3).astype(np.int32)
    print('head',key,center.round(),len(vertices),len(T),flush=True)
    ft=uv[a[:,:,1]]
    # UV precision matters on a 16k asset. Derive a compact head-only vertex
    # albedo via bilinear samples on the non-wrapped side of every seam.
    img_name=next(k for k in z.namelist()if k.endswith('.png'))
    img=cv2.imdecode(np.frombuffer(z.read(img_name),'B'),cv2.IMREAD_COLOR)
    assert img is not None
    loc=np.array([0,img.shape[0]],dtype='f')+ft*np.array([img.shape[1],-img.shape[0]],dtype='f')-.5
    c=np.zeros((len(T),3,3),'f')
    for j in range(0,len(T),21000):c[j:j+21000]=cv2.remap(img,loc[j:j+21000],None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    co=np.zeros((len(vertices),3),'f')
    co[T.ravel()]=c.reshape(-1,3)
    del img
    pack=dict(v=vertices,T=T,C=co,N=normals(vertices,T),center=center)
    np.savez(cache,**pack)
    return pack
def render(data,rot,offset=None,light=None,m=1.91,s=500,D=1510):
 p,F,C,N=[data[k]for k in ('v','T','C','N')]
 Q=(p if offset is None else p-offset)@rot.T
 k=m*(D-59)/(D-Q[:,2])
 A=np.c_[s*.5+Q[:,0]*k,s*.5-Q[:,1]*k,Q[:,2]]
 z,cell,bary=raster(A,F,s,s)
 y,x=np.where(cell>=0);q=bary[y,x];fi=cell[y,x]
 b=np.stack((1-q.sum(1),q[:,0],q[:,1]),axis=1)
 n=unit(interp(N,F,fi,b))@rot.T
 rgb=interp(C,F,fi,b)
 if light is not None:rgb=rgb*(.73+.32*np.clip(n@unit(np.asarray(light)),0,1))[:,None]
 I=np.full((s,s,3),[163,155,148],'B');I[y,x]=np.clip(rgb,0,255)
 return I,z,cell,bary
def pilot(key):
 h=load(key);jobs=[]
 for a in range(-180,180,45):
    rot=Rotation.from_euler('y',a,degrees=True).as_matrix()
    I,z,c,b=render(h,rot,m=1.63)
    name=f'post-{key}-{a}';dest=folder/(name+'.png')
    assert cv2.imwrite(str(dest),I)
    jobs.append(dict(id=name,path=str(dest),mask=False))
 (folder/f'{key}-tasks.json').write_text(json.dumps(jobs))
if __name__=='__main__':
 for k in sys.argv[1:]:pilot(k)

