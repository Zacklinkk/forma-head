"""Surface-attached facial actuator samples, projected from the registered muscle meshes.
The attachment labels guide an artist rig. No forces or fibre directions were measured in vivo.
"""
from geom import *
# mode, id on model left, muscle, approximate proximal and distal positions, relative share
SPECS=[
 ('smile',82,'颧大肌',(54,-20,-7),(30,-64,9),1.0),
 ('smile',84,'颧小肌',(46,-20,2),(18,-49,13),.46),
 ('wide',94,'笑肌',(53,-62,-13),(32,-65,7),1.0),
 ('raise',68,'额肌',(27,64,1),(31,20,14),1.0),
 ('knit',70,'皱眉肌',(10,14,14),(26,23,12),1.0),
 ('knit',72,'降眉间肌',(5,-7,15),(7,20,13),.36),
 ('sneer',88,'上唇提肌',(24,-19,10),(18,-48,15),1.),
 ('sneer',90,'提口角肌',(22,-35,8),(29,-56,8),.41),
 ('flare',86,'提上唇鼻翼肌',(12,-5,13),(15,-37,13),.8),
 ('flare',78,'鼻肌',(15,-31,14),(5,-17,16),.3),
 ('masseter',106,'咬肌浅部',(56,-26,-28),(46,-76,-29),1.),
 ('masseter',108,'咬肌深部',(57,-22,-32),(48,-67,-34),.54)]
LOADS={'smile':7.,'wide':5.7,'raise':6.85,'knit':3.85,'sneer':3.33,'flare':2.16,'masseter':5.31,'malarPad':5.34,'buccalPad':6.71,'mentalPad':4.04,'browPad':2.7}
def snap(p,ids,k,target):
 j=np.where(ids==k)[0];d=np.linalg.norm(p[j]-target,axis=1);return int(j[d.argmin()])
def endpoints(p,ids):
 anchors=[]
 for key,k,name,u,v,w in SPECS:
  i=snap(p,ids,k,u);j=snap(p,ids,k,v)
  anchors.append(dict(key=key,part=k,name=name,head=i,tail=j,share=w,start=p[i].round(4).tolist(),end=p[j].round(4).tolist(),length=round(np.linalg.norm(p[i]-p[j]),3)))
 return anchors
def attraction(pts,p,ids):
 # Active forces in the tissue matrix are applied around muscle geometry, along the
 # direction from its insertion to its origin. A transverse bulge is added when shortening.
 x,y,z=pts.T;result={k:np.zeros_like(pts) for k in LOADS}
 anchors=endpoints(p,ids)
 writejson('build/anchors.json',anchors)
 for sector in anchors:
  k=sector['part'];key=sector['key'];a=p[sector['head']];b=p[sector['tail']]
  length=max(np.linalg.norm(a-b),1.)
  u=(b-a)/length
  c=p[ids==k]
  d,j=cKDTree(c).query(pts)
  t=clamp(((c[j]-a)@u)/length)
  # A per-group rest direction from the mesh and a bounded field near the tendon end.
  v=pts-a;u1=clamp(v@u/length)
  proj=a+(v@u)[:,None]*u
  perp=unit(pts-proj)
  tangent=-unit(.85*b+.15*c[j]-a)
  target=(.26+t**1.35)[:,None]*tangent
  target+=.12*np.sin(np.pi*u1)[:,None]*perp
  force=gauss(d,3.22)*(.03+.97*smooth(.08,.66,t))
  if key=='masseter':
   target[:]=[1.,-.12,.025];force=gauss(d,3.4)*gauss(t-.62,.26)
  if key=='flare':
   target=target*.43+np.array([.57,.12,.15])
  if key=='raise':
   force*=gauss(x-31.,22.)
  result[key]+=sector['share']*target*force[:,None]
 # Tissue fullness is generated inside the inferred pads, along their local outward normals.
 from adipose import regions
 from envelope import closed
 D=np.load('build/p0.npz');v=D['p'];n=norm(v,D['f'])
 for index,(key,k) in enumerate([('malarPad',250),('buccalPad',252),('mentalPad',254),('browPad',255)]):
  q=p[ids==k];H=len(q)//2
  mids=.5*(q[:H]+q[H:]);dv=q[:H]-q[H:]
  depth=np.linalg.norm(dv,axis=1)
  d,j=cKDTree(mids).query(pts)
  coeff=gauss(d,3.25)*(.11+.89*smooth(.4,np.percentile(depth,95),depth[j]))
  result[key]+=unit(dv[j])*coeff[:,None]
 # No flow through the sagittal symmetry plane.
 for k,u in result.items():
  u[:,0]*=smooth(0,7.,x);u[np.abs(u)<.002]=0.
 return result
def normalise(a,keys,pts,skin_distance):
 # Young's modulus and contraction magnitudes are relative artist parameters.
 # Bound the individual fields so their peak displacement remains controllable.
 visible=np.abs(skin_distance)<2.7
 f=[]
 for j,key in enumerate(keys):
  u=a[:,:,j]
  mx=np.max(np.linalg.norm(u,axis=1))
  sm=np.max(np.linalg.norm(u[visible],axis=1))
  s=min(LOADS[key]/max(sm,.00001),LOADS[key]*1.34/max(mx,.00001))
  u*=s
  print('activation',key,'peak',round(mx*s,2),'surface',round(sm*s,2),flush=True)
 return a

