from geom import *
from envelope import closed
import igl
root=Path('build/attachment-qa')
ids=np.fromfile(root/'atlas.id','u2')
f=np.fromfile(root/'skin.tri','u4').reshape(-1,3)
out={}
for name,*_ in json.load(open(root/'inputs.json')):
 P=np.fromfile(root/(name+'.skin'),'f4').reshape(-1,3).astype('d')
 p=np.fromfile(root/(name+'.atlas'),'f4').reshape(-1,3).astype('d')
 test=np.where(np.isin(ids,[74,75,76,77,148,149]))[0];q,g=closed(P,f)
 d,face,_,_=igl.signed_distance(np.ascontiguousarray(p[test]),q,g,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)
 d=d[face<len(f)]
 out[name]=dict(samples=len(d),max=float(d.max()),over=int((d>.01).sum()))
 print(name,out[name],flush=True)
writejson('qa/lids.json',out)

