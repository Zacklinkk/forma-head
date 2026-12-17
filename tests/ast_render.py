"""No RGB material or original photographs. Standardized AST-Face public geometry,
rendered with one light model for all views and people. No Forma input, hair or
artificial feature marks. All raster coordinates belong to the renderer.
"""
from iso_render import raster,unit,interp,normals
from pathlib import Path
import numpy as np,sys,cv2,json,os,igl
root=Path('build/v75')
path=root/'ast'
output=root/'ast-images'
output.mkdir(exist_ok=True)
s=512
m=s/213.
D=1525.4870284575488
angles=(0,-34,34)
def rig(num):
    p,f=igl.read_triangle_mesh(str(path/f'ast{num:03d}_au0.obj'))
    assert len(p)>24000 and len(f)>48000
    p=p*100.
    c=np.array([0.,0.,79.])
    return p-c,f.astype(np.int32)
def render(P,F,N,angle):
    a=np.radians(angle)
    u,v=np.cos(a),np.sin(a)
    R=np.array([[u,0,v],[0.,1.,0.],[-v,0,u]])
    Q=(P-np.array([0.,0.,-30.]))@R.T
    k=m*(D-63.7)/(D-Q[:,2])
    A=np.c_[s*.5+Q[:,0]*k,s*.5-Q[:,1]*k,Q[:,2]]
    z,cell,bary=raster(A,F,s,s)
    y,x=np.where(cell>=0);q=bary[y,x];fi=cell[y,x]
    b=np.stack((1-q.sum(1),q[:,0],q[:,1]),axis=1)
    n=unit(interp(N,F,fi,b))@R.T
    shade=.41+.43*np.clip(n@unit(np.array([-.39,.62,.65])),0,1)+.25*np.clip(n[:,2],0,1)
    pz=z.copy();pz[cell<0]=-55
    for radius,amount in [(1.65,.48),(4.7,.40),(11,.48),(19,.35)]:
        recess=(cv2.GaussianBlur(pz,(0,0),radius)-z)[y,x]
        shade*=1-amount*np.clip(recess/(1.6+.18*radius),0,1)
    I=np.full((s,s,3),[228,228,228],'B')
    I[y,x]=np.clip(shade[:,None]*[162,192,219],0,255)
    return I
def count():
    return sorted(int(f.name[3:6])for f in path.glob('ast???_au0.obj')if f.stat().st_size>1500000)
def prepare(nums):
    cv2.setNumThreads(1)
    jobs=[]
    for i in nums:
        P,F=rig(i)
        N=normals(P,F)
        for a in angles:
            key=f'scan-{i:03d}-{a}'
            dest=output/(key+'.png')
            if not dest.exists()or os.getenv('REPLACE'):
                I=render(P,F,N,a);assert cv2.imwrite(str(dest),I)
            jobs.append(dict(id=key,path=str(dest),mask=False))
        if i%8==1:print(i,len(P),P[:,1].min().round(2),P[:,1].max().round(2),flush=True)
    (root/'ast-jobs.json').write_text(json.dumps(jobs))
if __name__=='__main__':
    rows=count()
    if len(sys.argv)>1:rows=rows[:int(sys.argv[1])]
    prepare(rows)
    print('prepared',len(rows))

