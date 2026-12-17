"""Inferred superficial soft tissue pads.

Derive each closed pad from the individual's cheek topology bounded by available space
outside the registered atlas. These are broad approximation regions for rigging, not
segmentations of a particular person's facial fat compartments.
"""
from geom import *
from strata import Surface
import igl
def regions(p):
 x,y,z=p.T;a=abs(x);g=gauss
 front=smooth(-58.,-15.,z);s=1.-smooth(59.,71.,a)
 malar=g(a-40.,16,y+28.,11.5,z-11.,19.)*s*smooth(11,27,a)*smooth(-54.,-41.,y)
 cheek=g(a-52.,16,y+59.,16.4,z+7.,27.)*smooth(20.,36.,a)*smooth(-34,-49,y)
 chin=g(x,25.,y+100.,9.5,z-15.,16.)*smooth(-72,-88,y)
 forehead=g(x,44.,y-45.,17.,z-4.,19.)*smooth(21.,34.,y)
 from jawline import ribbon
 band,_=ribbon(p)
 jowl=(.94*band+.48*g(a-47.,13.,y+87.,11.,z+18.,20.))*smooth(18.,36.,a)*smooth(-63.,-78.,y)
 submental=g(x,23.,y+118.,10.4,z+20.,15.5)*smooth(12.,-4.,z)
 return [malar,cheek,chin,forehead,jowl,submental]
LABEL=['Malar pad','Cheek pad','Mental pad','Forehead pad','Mandibular pad','Submental pad']
def add():
 import portrait
 from pack import skin_weights
 from jawline import setup
 setup()
 skin=np.load('build/p0.npz');p=skin['p'];f=skin['f'];n=norm(p,f)
 ao=np.load('build/ao.npy')
 info=json.load(open('build/parts.json'))
 atlas=dict(np.load('build/atlas.npz'));bones=atlas['p'];ids=atlas['id']
 # Ignore any pads from a previous run when evaluating the free space.
 use=ids<250
 info=[v for v in info if v['id']<250]
 for key in list(atlas):
  if key!='f':atlas[key]=atlas[key][use]
 atlas['f']=atlas['f'][use[atlas['f'][:,0]]]
 geo=Surface(atlas['p'],atlas['f']);dist=geo.closest(p)[0]
 from pack import skin_weights
 subject,vs,_,_,__,____,T,vis=portrait.prepare()
 assert np.max(abs(subject-p))<.000002
 jaw=skin_weights(p,T,vis,vs)['jaw']
 fields=regions(p);x,y,z=p.T
 # Regions have disjoint territories, even where their radial envelopes overlap.
 owner=np.argmax(fields,axis=0)
 ids=[];pad_sources={};response=np.zeros((len(p),6),dtype='f4')
 for j,side in [(0,1),(0,-1),(1,1),(1,-1),(2,0),(3,0),(4,1),(4,-1),(5,0)]:
  field=fields[j];mid=len(ids)+250
  mask=(owner==j)&(ao>.4)&(field>.18)&(dist>1.77)&((n[:,2]>-.22) if j<4 else (n[:,1]<.03))
  if side:mask&=side*x>0.
  sel=f[mask[f].all(axis=1)]
  # Drop small islands adjacent to seams.
  parts,labels=igl.facet_components(np.asarray(sel,dtype='i8')) if hasattr(igl,'facet_components') else (0,[])
  if parts and len(labels):sel=sel[np.bincount(labels).argmax()==labels]
  index,tri0=compact(sel)
  ring=igl.boundary_facets(np.asarray(tri0,dtype='i8'))[0]
  a,b=ring.T
  faceCount=len(tri0);count=len(index)
  depth=np.array([5.4,8.6,5.82,2.88,5.1,6.4])[j]
  weight=smooth(.17,.94,field)
  response[:,j]=weight
  falloff=np.minimum(clamp(dist-1.51,0.,22.)*.73,weight*depth)
  w=falloff[index]
  w[np.unique(ring)]*=.32
  outer=1.07+.38*weight[index]
  inner=outer+w+.14
  P=p[index];N=n[index]
  # Bound each inward offset by the distance to any deeper surface, leaving a clearance.
  inner=np.minimum(inner,.90*dist[index])
  outer=np.minimum(outer,inner-.074)
  o=np.r_[P-N*outer[:,None],P-N*inner[:,None]]
  sides=np.stack([b,a,count+a,count+a,count+b,b],1).reshape(-1,3)
  tr=np.r_[tri0,tri0[:,::-1]+count,sides]
  assert not len(igl.boundary_facets(np.asarray(tr,dtype='i8'))[0])
  values=dict(p=o,f=tr+len(atlas['p']),id=np.full(len(o),mid),jaw=np.tile(jaw[index],2),uv=o[:,[0,1]],lip=np.zeros(len(o)),lid=np.zeros(len(o)),tendon=np.zeros(len(o)),root=np.zeros(len(o)))
  name=LABEL[j]+({0:'',1:'.l',-1:'.r'}[side])
  info.append(dict(id=mid,name=name,group='soft_pad',vs=len(atlas['p']),ve=len(atlas['p'])+len(o),fs=len(atlas['f']),fe=len(atlas['f'])+len(tr)))
  for key,v in values.items():atlas[key]=np.concatenate([atlas[key],v.astype(atlas[key].dtype,copy=False)])
  ids.append([mid,count])
  pad_sources[str(mid)]=index
  print(name,len(o),len(tr),'median/p95',np.percentile(inner-outer,[50,95]))
 np.savez('build/padmap.npz',**pad_sources)
 writejson('build/parts.json',info)
 np.savez('build/atlas.npz',**atlas)
if __name__=='__main__':add()

