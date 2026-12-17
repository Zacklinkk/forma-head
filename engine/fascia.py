"""Rest attachment field from epidermis to fitted muscle triangles and to pad layers.

Tangential slip decreases near the commissure and inferior mandibular ligament zone.
The correspondence and pressure fields are estimated for this mesh. They are not
medical observations or measured material data.
"""
from geom import *
from strata import Surface
from jawline import ribbon
import trimesh
def connections(p,F):
 # Infer a tissue triangle beneath each dermal node. Interpolate displacements with
 # barycentric weights; do not attract the face toward the rest shape of the atlas.
 A=np.load('build/atlas.npz')
 v,f,k=A['p'],A['f'],A['id']
 x,y,z=p.T;a=abs(x)
 region=(y< -8.)&(y> -144.)&(z> -74.)&(a<72.)
 verts=np.flatnonzero(region)
 muscles=np.isin(k,np.r_[np.arange(82,104),np.arange(106,110),195,196])
 q=f[muscles[f[:,0]]]
 d,j,foot=Surface(v,q).closest(p[verts])
 ix=q[j];w=trimesh.triangles.points_to_barycentric(v[ix],foot)
 w=np.nan_to_num(w,nan=1./3.).clip(0.,1.)
 w/=np.maximum(1e-8,w.sum(1))[:,None]
 N=norm(p,F)[verts];tau=ribbon(p)[0]
 inward=np.sum(N*unit(p[verts]-foot),1)
 base=smooth(18.,5.,d)*smooth(-.15,.6,inward)
 occ=(smooth(14.,26.,a)*smooth(71.,54.,a)*smooth(-12.,-31.,y)*smooth(-116.,-91.,y)*smooth(-75.,-37.,z))
 corner=gauss(a-30.,10.,y+67.,13.,z-12.,13.)
 lip=gauss(x,23.,y+70.,9.,z-22.,10.)
 grip=clamp(.33*occ+.41*corner+.44*tau)
 selected=base*grip[verts]*(1.-.85*lip[verts])
 keep=selected>.0075
 out=dict(vertices=verts[keep],tri=ix[keep],bary=w[keep],n=N[keep],grip=selected[keep],bands=tau,dist=d[keep],mid=k[ix[keep,0]])
 np.savez('build/attachments.npz',**out)
 stat=dict(attached=len(out['vertices']),muscleIDs=np.unique(out['mid']).tolist(),muscleTriangles=len(np.unique(j[keep])),borderSamples=int((tau>.1).sum()),padSamples=sum(len(v) for v in np.load('build/padmap.npz').values()),medianDistance=float(np.median(out['dist'])),weightError=float(abs(out['bary'].sum(1)-1).max()))
 writejson('build/attachments.json',stat);print('Attachment field',stat,flush=True)
 return out
def additional(p,M):
 x,y,z=p.T;a=abs(x);s=np.sign(x)
 from facial_planes import contour,cervical
 edge,angle,band=contour(p)
 g=gauss
 jowl=g(a-44.,19.,y+86.,15.,z+16.,21.)*smooth(16.,36.,a)
 under=g(x,32.,y+119.,13.,z+20.,18.)*smooth(4.,-9.,z)
 corner=gauss(a-49.,14.,y+80.,16.,z+36.,18.)
 # Profile prominence, tissue fullness and the break between jaw and neck
 # deliberately use distinct modes. The bony line moves underneath them.
 M['jawEdge']=edge
 M['ramus']=angle
 M['neckTension']=cervical(p)
 M['jowl']=np.column_stack((s*2.48*jowl,-2.28*jowl,1.31*jowl))
 M['submental']=np.column_stack((.03*x*under,-4.84*under,4.11*under))
 M['gonialShape']=np.column_stack((s*2.44*corner,-2.1*corner,-5.72*corner))
 M['jawEdge'][:,1]+=.45*under
 M['openSoft']-=.081*edge
 return M
def muscle_morphs(A):
 from pack import morphs
 from edge_guides import couple
 p=A['p'];ids=A['id']
 v=np.flatnonzero(np.isin(ids,np.r_[np.arange(82,104),106,107,108,109,195,196]))
 lip=A['lip'][v];lid=A['lid'][v]
 w=dict(lip=abs(lip),lower=clamp(-lip*1.5+.03),lid=abs(lid),hi=clamp(lid),lo=clamp(-lid))
 r=couple(p[v],morphs(p[v],w,face=False),ids[v])
 lut=np.full(len(p),-1,'i4');lut[v]=np.arange(len(v))
 return r,lut
def transfer(p,F,M,w):
 A=np.load('build/atlas.npz')
 links=connections(p,F)
 n=links['n'];v=links['vertices'];b=links['bary']
 muscles,lookup=muscle_morphs(A)
 tri=lookup[links['tri']]
 assert tri.min()>=0
 def along(d):
  return (d[tri]*b[:,:,None]).sum(1)
 a=links['grip'][:,None]
 for key in ('joyPull','lipRaise','cheekRaise','smile','wide','sneer','flare','round','masseter','press','bite','lowerCover','speechRise','openSoft','mouthWidth'):
  d=along(muscles[key])*(1.04 if key=='masseter'else .86)
  delta=d-M[key][v]
  normal=np.sum(delta*n,1)[:,None]*n
  # Extra sliding at the masseter belly. Keep more of the normal pressure there.
  sliding=gauss(abs(p[v,0])-51.,14.,p[v,1]+67.,18.,p[v,2]+34.,19.)[:,None]
  tangential=(.49+.27*links['bands'][v,None])*(1.-.55*sliding)
  if key=='mouthWidth':
   M[key][v,0]+=a[:,0]*.62*delta[:,0]
  else:M[key][v]+=a*(tangential*(delta-normal)+.79*normal)
 # Mandibular attachment is derived from the same muscle triangles. Preserve
 # the separate margins of the mouth, where the upper and lower labels matter.
 from hinge import internal
 joint=internal(A['p'],A['id'],A['jaw'])
 j=(joint[links['tri']]*b).sum(1)
 w['jaw'][v]=mix(w['jaw'][v],j,links['grip']*.23)
 return M
def capture_pads(M,jaw):
 # Explicit attachment of each outer pad vertex to its source skin triangle vertex.
 indices=np.concatenate([w for w in np.load('build/padmap.npz').values()])
 data={k:m[indices].astype('f4')for k,m in M.items() if np.max(abs(m[indices]))>.018}
 data['_jaw']=jaw[indices].astype('f4')
 np.savez('build/padbind.npz',**data)
def attach_pads(P,ids,morphs,jaw):
 maps=np.load('build/padmap.npz')
 data=np.load('build/padbind.npz')
 pids=np.flatnonzero(ids>=250)
 outer=[];inner=[]
 for k in maps:
  q=np.flatnonzero(ids==int(k));n=len(maps[k])
  assert len(q)==2*n
  outer.extend(q[:n]);inner.extend(q[n:])
 outer=np.array(outer);inner=np.array(inner)
 thickness=np.linalg.norm(P[outer]-P[inner],axis=1)
 jaw[outer]=data['_jaw'];jaw[inner]=mix(jaw[inner],jaw[outer],.74)
 for k,d in morphs.items():
  if k not in data:
   d[pids]=0.;continue
  q=data[k]
  # Tangential motion is transmitted through the layer. Limit the relative
  # excursion to retain a nonzero pad thickness when a volume slider is reversed.
  diff=d[inner]-q
  r=np.linalg.norm(diff,axis=1)
  mobile=k in ('cheekFill','buccalPad','malarPad','mentalPad','browPad','jowl','submental','cheekLower')
  alpha=np.minimum(.81 if mobile else .46,(.42 if mobile else .19)*thickness/np.maximum(1e-4,r))
  d[outer]=q;d[inner]=q+diff*alpha[:,None]

