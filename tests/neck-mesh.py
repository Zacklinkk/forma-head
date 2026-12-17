"""Check surface orientation, separate genuine breakthrough from inward folds."""
from strata import *
from envelope import closed
import sys
root=Path('build/throat')
ids=np.fromfile(root/'atlas.id','u2')
F=np.fromfile(root/'skin.f','u4').reshape(-1,3).astype('i4')
orig=np.fromfile(root/'neutral.skin','f4').reshape(-1,3).astype('f8')
fs=(orig[F]).mean(1)
reg=(fs[:,1]<-105.)&(fs[:,1]>-180.)&(fs[:,2]<-19.)&(fs[:,2]>-155.)&(np.abs(fs[:,0])<69.)
faces=F[reg]
def metrics(p):
 a,b,c=p[faces].transpose(1,0,2)
 t=(a+b+c)/3.
 r=np.cross(b-a,c-a);u=np.linalg.norm(r,axis=1)
 return r/np.maximum(1e-6,u[:,None]),u,t
R,H,_=metrics(orig)
results={}
for name,ctrl,yaw,tilt,roll,A in json.load(open(root/'cases.json')):
 s=np.fromfile(root/(name+'.skin'),'f4').reshape(-1,3).astype('f8')
 a=np.fromfile(root/(name+'.atlas'),'f4').reshape(-1,3).astype('f8')
 N,L,T=metrics(s)
 # Count adjacent triangles whose normals turn >90 degrees.
 edges=np.sort(np.vstack([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]),axis=1)
 ids1=np.tile(np.arange(len(faces)),3)
 order=np.lexsort(edges.T)
 ok=np.all(np.diff(edges[order],axis=0)==0,axis=1)
 I,J=ids1[order[:-1][ok]],ids1[order[1:][ok]]
 dot=(N[I]*N[J]).sum(1)
 j=np.argmin(dot)
 out={"folds":int((dot<0).sum()),"maxTurn":round(float(np.arccos(np.clip(dot[j],-1,1))*180./np.pi),1),
      "compressed":int((L/H<.2).sum()),"p01":round(float(np.percentile(L/H,1)),3),
      "at":T[I[j]].round(1).tolist(),"from":fs[reg][I[j]].round(1).tolist()}
 if name in sys.argv or ("all" in sys.argv):
   pts=a[(ids>=231)&(ids<=249)&(a[:,1]>-218)]
   vertices,g=closed(s,F)
   d,face,_,_=igl.signed_distance(np.ascontiguousarray(pts),vertices,g,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
   sd=d[face<len(F)]
   out.update(sample=int(len(sd)),gap=round(float(-sd.max()),3),outside=int((sd>.01).sum()))
 print(name,out,flush=True);results[name]=out
writejson('qa/neck-mesh.json',results)
