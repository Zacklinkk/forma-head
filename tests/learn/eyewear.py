from pathlib import Path
import os,sys,json,numpy as np,igl
from envelope import closed
root=Path(sys.argv[1]if len(sys.argv)>1 else'build/v76/eyewear')
load=lambda path:np.fromfile(path,'f').reshape(-1,3).astype('d')
faces=np.fromfile(root/'faces','u4').reshape(-1,3)
result={}
for f in sorted(root.glob('*.skin')):
 v=load(f)
 P,F=closed(v,faces)
 g=load(f.with_suffix('.Temple')).reshape(2,-1,10,3)
 c=g[:,:,:9].mean(axis=2)
 h=load(f.with_suffix('.Hinge'))
 h=h[np.abs(h[:,0])>38]
 groups=[y.reshape(-1,3)for y in (g,c,h,load(f.with_suffix('.Bridge_pads')),load(f.with_suffix('.Titanium_rim')))]
 D=igl.signed_distance(np.ascontiguousarray(np.concatenate(groups)),P,F,igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0]
 t,thickness,hinge,pad,rim=np.split(D,np.cumsum([len(y)for y in groups])[:-1])
 bottom=t.reshape(g.shape[:-1]).min(axis=2)
 thickness=thickness.reshape(c.shape[:2])
 pad=pad.reshape(2,-1)
 record=dict(sleeve=bottom.round(3).tolist(),temple=thickness.round(3).tolist(),
    center=c.round(3).tolist(),hinge=float(hinge.min()),pads=pad.min(axis=1).round(3).tolist(),rim=float(rim.min()))
 result[f.stem]=record
 print(f.stem,'temple closest',np.round(bottom.min(axis=1),2),'end',np.round(bottom[:,-1],2),'hinge',round(hinge.min(),2),'pad',record['pads'],'rim',round(rim.min(),2),flush=True)
 if f.stem in ['base','R3_joint']:
    print(np.c_[c[0],thickness[0],bottom[0]][::3].round(2).tolist(),flush=True)
(root/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n')
