"""Material anchors for reproducible perspective-aligned measurements.

Pair the detector locations on the photographed portrait with an independent render's
detected landmarks. Project the latter back to the actual fitted surface. The viewer
then recomputes only the change in projected distance of those marks.
"""
from strata import *
from scipy.spatial import cKDTree
from PIL import Image
import sys
def build(model=None):
 records=json.load(open('build/study.json'))
 key=list(records)[0];source=records[key]
 if model is None:model=list(records)[-1]
 fit=records[model]
 ratio=fit['eyeDistance']/64.
 w,h=Image.open(model).size
 assert w/h>.74
 focal=h*.5/np.tan(np.deg2rad(6.7));distance=405.*focal/h
 cam=np.array([0.,-9.,distance-48.])
 p,f,*_=mesh_load();norms=norm(p,f)
 surf=Surface(p,f)
 def project(p):
  q=p-cam
  return ((q[:,:2]*[1,-1]*focal/-q[:,2,None]+[w/2,h/2])-fit['center'])/ratio
 pixels=project(p)
 visible=(norms[:,2]>-.035)&(p[:,2]>-49.)&(p[:,1]>-121.)
 tree=cKDTree(pixels[visible]);wh=np.where(visible)[0]
 picks={}
 def point(mark,xy):
  uv=np.asarray(fit['center'])+np.asarray(xy)*ratio
  d=np.r_[uv[0]-w/2,h/2-uv[1],-focal]
  q,j=surf.ray(cam[None,:],d[None,:])
  if q[0,2]<-49. or j[0]<0:
   ii=int(wh[tree.query(xy)[1]])
   picks[mark]=[[ii],[1.]]
  else:
   ids=f[j[0]].astype('i4')
   b=trimesh.triangles.points_to_barycentric(p[ids][None],q)[0]
   picks[mark]=[ids.tolist(),b.round(7).tolist()]
 contour=[127,234,93,132,58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,361,323,454,356]
 curve=[[33,160,159,158,133,153,145,144,33],[263,387,386,385,362,380,374,373,263],[70,63,105,66,107],[336,296,334,293,300],[98,97,2,326,327],[61,40,37,0,267,270,291,321,314,17,84,91,61],contour]
 for j in set(sum(curve,[])+[13,14,6,168,1,164,5,133,33,145,159,386,374,2,10,4]):
  point(str(j),fit['normalized'][j])
 # At the lower contour, use the actual silhouette found at that height in the render.
 for v in [72,88]:
  y=fit['metrics']['mentonDown']*v/100
  for side,letter in [(-1,'l'),(1,'r')]:
   x=side*.5*fit['metrics']['contour'+str(v)]
   point(letter+str(v),[x,y])
 src={str(k):source['normalized'][int(k)] for k in picks if str(k).isdigit()}
 landmarks={'marks':picks,'ref':src,'lines':curve,'camera':[cam.tolist(),focal/ratio],'reference':source['metrics'],'loaded':fit['metrics']}
 Path('src/lib/landmarks.js').write_text('// Fitted mesh landmarks, reference and rendered ratios. No photo is loaded in the viewer.\nexport const measures2D='+json.dumps(landmarks,ensure_ascii=False,separators=(',',':'))+'\n')
 print('trace anchors',len(picks),list(records))
if __name__=='__main__':build(sys.argv[1] if len(sys.argv)>1 else None)

