"""Registration of the Z-Anatomy atlas to the surface. See CREDITS.md in source/anatomy."""
from geom import *
import time
DIR=Path('source/anatomy')
def warp_atlas(J):
 A=J['anchors'];w=Warp()
 def pin(k,x,y,z,r=6):
  p=np.array(A[k]);p[0]=abs(p[0]) if abs(p[0])>.65 else 0
  w.add(p,[x,y,z],r)
 pin('craniumTop',1.95,97,-77)
 pin('craniumBack',6,31,-166)
 pin('foreheadAnterior',0,31.6,15.3)
 pin('nasalBoneAnteriorL',1.8,-11.6,16.5)
 pin('alaAnteriorL',3.5,-40.2,32.1)
 pin('septumAnterior',0,-36.1,34.4)
 pin('alaLateralL',16.2,-40.3,18.4)
 pin('maxillaAnteriorL',8.7,-18.2,12.3)
 pin('upperIncisorEdgeL',6.65,-73.6,15.42)
 pin('upperIncisorAnteriorL',1.85,-69.1,17.3)
 pin('lowerIncisorAnteriorL',2.4,-73.6,13.62)
 pin('lowerIncisorEdgeL',4.76,-72.3,12.4)
 pin('chinLowest',5.7,-106.4,3.8)
 pin('chinAnterior',3,-84.0,9.15)
 pin('zygomaticLateralL',59.8,-20,-32.4)
 pin('zygomaticAnteriorL',35.3,-25.5,6.8)
 pin('cheekAnteriorL',24.7,-24.5,6.9)
 pin('mandibleAngleL',39.6,-82.4,-32.9)
 pin('condyleL',46,-18.2,-64.7)
 pin('mandibleLateralL',53.3,-22,-63.3)
 pin('lipCornerL',28.8,-68.35,10.3)
 pin('orbicularisOrisAnteriorL',0,-58.9,20.2)
 pin('eyeL',32.35,-.08,2.85)
 pin('hyoid',0,-108,-44)
 pin('thyroidAnterior',0,-132,-51)
 pin('headNeckPivot',0,-55,-88)
 pin('tongueAnterior',.4,-71.6,4.0)
 # Additional paired landmarks stabilise zygoma, eyelid, temporal region and posterior neck.
 for a,b in [
 ((32,0,16),(32.6,0,15)),((47,-1,4),(48,-1,5)),((15,0,16),(16,0,12.3)),
 ((0,5,22),(0,6,13.4)),((42,20,13),(42.8,20,10.7)),((31,20,19),(32.9,20,13.3)),
 ((36,-33,3),(37,-36,2)),((50,-40,-13),(53,-42,-13)),((22,-55,18),(24,-63,10)),
 ((8,-65,-5),(8,-74,-10)),((21,-69,15),(22,-78.3,7.8)),((25,-60,-15),(26,-68,-21)),
 ((72,34,-68),(61.9,36,-70)),((69,3,-60),(60.5,4,-65)),((68,55,-100),(57,53,-101)),
 ((60,49,-129),(49.5,49,-131)),((38,82,-24),(34,73,-23.2)),((28,60,12),(27.5,56,3.1)),
 ((62,-20,-82),(59,-21,-85)),((56,-20,-128),(48,-24,-129)),((0,-12,-157),(0,-16,-153)),
 ((0,-82,-119),(0,-92,-128)),((36,-99,-82),(34.7,-112,-93.2)),((0,-127,-130),(0,-147,-139)),
 ((0,-161,-42),(0,-176,-62)),((0,-201,0),(0,-209,-46)),((46,-130,-45),(38,-144,-73)),
 ((68,-160,-71),(64,-175,-80)),((37,-158,-133),(37,-167,-140)),((50,-120,-120),(40,-130,-129)),
 ((98,-170,-66),(98,-186,-71)),((125,-177,-90),(126,-192,-94)),((25,-35,-48),(26,-39,-52))]:
  w.add(a,b,22)
 return w.fit()
def registration(raw,J):
 from scipy.ndimage import gaussian_filter, map_coordinates
 from scipy.interpolate import LinearNDInterpolator
 v=raw['v'];vp=raw['vpart']
 end=J['parts'][251]['ve']
 w=warp_atlas(J);p=w(v[:end])
 # Soft limit projections along directions from the inside of the head. Robust against
 # different cranial vault and brow shapes. Use only the outermost surface on each ray.
 D=np.load('build/p0.npz')
 skin=D['p'];S=np.load('build/ao.npy');m=(S>.145)&(skin[:,1]>-122)
 C=np.array([0.,-9.,-69.])
 def proj(t):
  a=t-C;r=np.linalg.norm(a,axis=-1)
  return np.c_[np.arctan2(a[:,0],a[:,2])*104+328,np.arcsin((a[:,1]/np.maximum(.1,r)).clip(-1,1))*104+164],r
 u,r=proj(skin[m])
 from scipy.ndimage import maximum_filter,distance_transform_edt
 grid=np.zeros((658,330))
 np.maximum.at(grid,tuple(u.round().astype(int).T),r)
 grid=maximum_filter(grid,7,mode='wrap')
 nearest=distance_transform_edt(grid==0,return_distances=False,return_indices=True)
 envelope=gaussian_filter(grid[tuple(nearest)],2.35,mode=('wrap','reflect'))
 # Check proximity to the outer shell at upper scalp and jaw; keep atlas layers separated.
 U,R=proj(p)
 shell=map_coordinates(envelope,U.T,order=1)
 delta=R-shell
 x,y,z=p.T
 zones=smooth(-135,-88,y)*smooth(1,-30,z)+smooth(-40,-105,z)*smooth(-75,5,y)
 m=clamp(zones)
 # Correction field evaluated on a coarse grid to avoid collapse of thin muscle parts.
 err=(delta+np.where(vp[:end]<22,4.,1.8))*m
 crange=np.where((err>0)&(m>.1))[0]
 print('peripheral atlas nodes for adjustment',len(crange),'max',np.max(err))
 if len(crange)>0:
  P=np.clip((p+[176,224,210])/5,0,[71,78,51])
  F=np.zeros((72,79,52));np.maximum.at(F,tuple(P[crange].round().astype(int).T),err[crange])
  F=gaussian_filter(maximum_filter(F,3),1.38)
  p-=unit(p-C)*map_coordinates(F,P.T,order=1)[:,None]*1.18
 # A modest throat setback leaves room under the chin.
 x,y,z=p.T
 p[:,2]-=2.0*smooth(-80,-120,y)*smooth(-110,-32,z)*smooth(-205,-172,y)
 # Correct specific mismatches from fitting the high frontal ridges, platysma and SCM.
 h=gauss(abs(x)-43,22,y-52,24,z,28)
 p[:,2]-=4.3*h
 p[:,0]-=np.sign(x)*2.45*h
 neck=gauss(abs(x)-42,26,y+110,26,z+61,37)
 p[:,2]-=4.5*neck
 p[:,0]-=np.sign(x)*4.3*neck
 p[:,1]-=10.5*smooth(-139,-178,y)
 p[:,2]-=9*smooth(-135,-174,y)*smooth(-100,-38,z)
 return p
def make():
 D=np.load(DIR/'atlas.npz');J=json.loads((DIR/'atlas.json').read_text()); G=np.load(DIR/'guides.npz')
 from proportions import relax_taper
 p=relax_taper(registration(D,J))
 # Match triangle material subsets via a vertex-averaged value at labial boundaries.
 M=D['mat'];f=D['f'];ids=D['vpart'][:len(p)]
 grp=np.array([b['group'] for b in J['parts']])[ids]
 use=np.isin(grp,['cranium','mandible','tmj','nasal_cartilage','upper_teeth','lower_teeth','upper_gingiva','lower_gingiva','tongue','facial','mastication','ocular','hyoid','spine','discs','suprahyoid','infrahyoid','neck','larynx','scalp'])
 # Exclude deep duplicated eyeball and hidden posterior layers. Custom cornea and iris are standalone.
 use&=~np.isin(ids,[118,119,120,121,154,155,156,157])
 # Keep scalp fascia as an optional sheet in muscle view.
 use|=np.isin(ids,[120,121])
 take=np.where(use)[0]; mask=(D['part']<=251); mask[mask]=use[f[mask,0]]
 parts=np.unique(ids[take]); nxt=np.cumsum(use)-1
 faces=nxt[f[mask]];mats=M[mask]
 tendon=np.bincount(faces.ravel(),np.repeat(mats==25,3),minlength=len(take))/np.maximum(1,np.bincount(faces.ravel(),minlength=len(take)))
 root=np.bincount(faces.ravel(),np.repeat(mats==21,3),minlength=len(take))/np.maximum(1,np.bincount(faces.ravel(),minlength=len(take)))
 meta=[];fs=0;vs=0
 for j in parts:
  b=J['parts'][j];ne=b['fe']-b['fs'];nv=b['ve']-b['vs']
  meta.append({'id':int(j),'name':b['name'],'group':b['group'],'vs':vs,'ve':vs+nv,'fs':fs,'fe':fs+ne})
  fs+=ne;vs+=nv
 assert vs==len(take) and fs==len(faces)
 p=p[take];ids=ids[take]
 from reconstruct import register_parts
 p=register_parts(p,ids)
 from adaptation import register_deep
 p=register_deep(p,ids)
 print('using',len(p),len(faces),len(parts),bb(p))
 print('incisor',bb(p[ids==31]),'alar',bb(p[ids==23]))
 writejson('build/parts.json',meta)
 np.savez('build/atlas.npz',p=p,f=faces,id=ids,jaw=G['jaw'][take],lip=G['lip'][take],lid=G['lid'][take],uv=G['uv'][take],tendon=tendon,root=root)
if __name__=='__main__':make()

