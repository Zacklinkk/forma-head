"""Numerically fit individual guides to the skin. Store their material coordinates
to follow the deformed scalp for the entire lifetime of the web scene."""
from geom import *
from strata import Surface
from scipy.ndimage import gaussian_filter1d
from pack import store
import trimesh,igl
def fit():
 D=np.load('build/p0.npz');p=D['p'];f=D['f']
 x,y,z=p.T
 valid=(y>-124.)&(z<24.)&~((abs(x)>69.)&(y<11.)&(z<-48.)&(z>-105.))
 # Prefer the cranial surface under the auricle when pulling a temple guide inward.
 surf=Surface(p,f[valid[f].all(1)])
 whole=Surface(p,f)
 v=np.fromfile('build/guide-xyz.f32','f4').reshape(-1,3).astype(float)
 style=np.fromfile('build/guide-style.f32','f4').reshape(-1,7)
 m=np.fromfile('build/guide-meta.f32','f4').reshape(-1,4)
 shell=np.fromfile('build/cap-xyz.f32','f4').reshape(-1,3).astype(float)
 sizes=m[:,0].astype(int);roots=np.cumsum(sizes)-sizes
 ids=np.repeat(np.arange(len(roots)),sizes)
 t=(np.arange(len(v))-roots[ids])/(sizes[ids]-1)
 b=m[ids,1];free=m[ids,2];seed=m[ids,3]
 n=norm(p,f)
 def pin(V):
  d,j,h=surf.closest(V)
  I=surf.f[j]
  bary=trimesh.triangles.points_to_barycentric(p[I],h)
  bary=clamp(bary);bary/=np.maximum(.0001,bary.sum(1))[:,None]
  N=unit((n[I]*bary[:,:,None]).sum(1))
  # Retain the real scalp normals, taper toward ellipsoidal radial normals where
  # the nearest point is on an excluded sideburn boundary.
  radial=unit((h-[0,12,-74])/[67,111,128])
  r=unit(mix(radial,N,smooth(.39,.92,(N*radial).sum(1))[:,None]*.74))
  return h,r,I,bary
 H,N,I,W=pin(v)
 x,y,z=H.T;a=abs(x)
 radial=((v-H)*N).sum(1)
 # Maps from a hand-drawn guide envelope to the measured scalp. A cubic first
 # segment imposes the root; the last third of the fringe follows the brow curvature.
 front=smooth(-33.,4.,z)*smooth(8.,43.,y)
 side=smooth(39.,67.,a)*smooth(113.,48.,y)
 back=smooth(-110.,-158.,z)
 crown=smooth(46.,106.,y)
 edge=smooth(-50.,18.,y)
 variation=.73+.37*seed
 limit=5.1+20.4*crown+4.1*front+6.9*(1.-side)*smooth(0.,54.,y)+2.7*back
 limit*=1.-.24*side
 r0=radial
 # Soften the high scalloped sidewall and narrow the forward projection.
 s0=.89-.13*side-.224*front-.035*back
 r1=s0*r0
 r1=limit*np.tanh(r1/np.maximum(1.,limit)*1.16)
 r1=mix(r1,np.minimum(r1,2.65+3.5*variation),front*smooth(.46,1.,t)*.80)
 r1+=.88*np.sin(2.7*np.pi*t+seed*8.)*smooth(3.,19.,r1)
 r1+=variation*(1.8*crown+.98*back)*smooth(.04,.48,t)
 # Ensure guides start on the skin, turn through a short root section and follow
 # it even on the high curvature around the back of the head.
 floor=(.05+.91*smooth(.05,.43,t))*smooth(.0,.09,t)
 r1=np.maximum(floor,r1)
 r1*=smooth(-.01,.214,t)
 tangent=v-H-radial[:,None]*N
 q=H+r1[:,None]*N+tangent*(smooth(.0,.28,t)*.68)[:,None]
 # Add low-amplitude irregularity in the lateral flow without changing roots.
 direction=unit(np.cross(N,[0.,1.,.0]))
 flow=(.32+.58*side+.73*front)*np.sin(phase:=seed*21.+t*(7.3+seed*2.6))
 wave=.31*np.sin(phase*1.89+1.3)+.1*np.cos(phase*2.5)
 q+=direction*((wave+flow)*smooth(.04,.59,t))[:,None]
 # Sweep families of nearby roots together. Shared long waves make an
 # irregular mass, with shorter independent motion concentrated at the tips.
 fine=smooth(6.,14.,b)
 full=smooth(.21,.68,free)
 u=H[roots][ids]
 L=np.where(u[:,0]<2.,-1.,1.)
 def wind(X,Y,Z,A=1.):
  return np.sin(X*A+Y*.27-Z*.16)+.53*np.cos(Y*.6+Z*.56+X*.22)+.22*np.sin(Z*.46+Y+X*.42)
 group=wind(u[:,0]*.19,u[:,1]*.22,u[:,2]*.44)
 cohere=wind(q[:,0]*.24,q[:,1]*.17,q[:,2]*.137)
 strand=np.sin(11.21*seed+t*(3.71+seed*3.4))
 amp=(.64+.37*fine)
 lift=(2.7+2.9*group+2.0*cohere+1.68*strand)*crown+(.18+1.31*group+1.13*cohere+.81*strand)*side
 lift+=back*(.61+1.17*cohere)+.74*front*cohere
 lift=lift*amp*smooth(.03,.49,t)*smooth(.63,9.,r1)
 lift*=.73+.27*full
 lift=np.maximum(-.49*r1,lift)
 r1+=lift
 q+=N*lift[:,None]
 fringe=front*full*smooth(.37,.94,t)
 bunch=np.sin(x*.26+y*.061+z*.062)+.48*np.cos(x*.39-y*.153)
 q[:,1]+=fringe*(3.41*bunch+3.4*group+2.65*strand-1.3*fine)
 q[:,0]+=fringe*(2.0*cohere+1.63*strand+2.6*group-1.52)
 q[:,2]+=fringe*(1.36*bunch-.42*strand+.92)
 loose=(.37+.72*fine)*smooth(.03,.7,t)
 q+=direction*((.89*cohere+1.16*group+1.19*strand)*loose*(.76*full+.24))[:,None]
 # Limit bulk at the nape. Remove the gap between the crown layer and the
 # short back hair by bringing the tips continuously in toward the skull.
 skirt=back*smooth(52.,-35.,y)*smooth(.37,.94,t)
 q-=N*(.31*skirt*np.maximum(r1-2.,0.))[:,None]
 q[:,1]+=skirt*(2.6*group+1.31*cohere+1.63*strand)
 # The short low layer and the higher crown layer overlap along the back.
 # Fill their small transition gap without pushing out the whole occiput.
 rearOverlay=(sizes[ids]==19)
 th=smooth(-68.,-24.,y)
 prof=(8.2+6.6*smooth(9.,87.,y))*(.72+.28*th)
 prof*=.90+.085*seed+.075*group+.045*cohere
 prof*=smooth(0.,.31,t)*(1.-.48*smooth(.64,1.,t))
 prof+=.47*strand*smooth(.21,.46,t)
 prof*=1.-.26*smooth(-132.,-95.,z)
 q[rearOverlay]=(H+N*prof[:,None]+direction*((.96*cohere+.79*strand+.43*group)*smooth(.02,.68,t))[:,None])[rearOverlay]
 r1[rearOverlay]=prof[rearOverlay]
 # Integrate the short flyaways near the part with the main crown silhouette.
 crest=smooth(96.,138.,q[:,1])*gauss(q[:,0]-9.,17.)
 q[:,1]-=crest*(5.43+3.18*gauss(q[:,2]+49.,18.))*smooth(.0,.27,t)
 q[:,0]+=smooth(.22,.8,t)*(1.96*side+1.65*crown)*np.sign(q[:,0])*smooth(16.,49.,a)*smooth(18.,68.,y)
 # Soften overly straight vertical tips over the ears.
 temporal=smooth(48.,69.,a)*smooth(-13.,-31.,z)*smooth(-70.,-45.,z)*smooth(28.,-21.,y)*smooth(.37,.96,t)
 q[:,2]-=temporal*2.7
 q[:,1]+=temporal*(4.73+3.01*strand)
 # Filter each spline independently, restore exact endpoints.
 for size in np.unique(sizes):
  grid=roots[sizes==size,None]+np.arange(size)
  q[grid]=gaussian_filter1d(q[grid],.72,axis=1,mode='nearest')
 q[roots]=H[roots]
 from loft import loft
 q,r1=loft(q,H,N,r1,sizes,roots,t,ids,seed,fine,full,group,cohere,strand,front,back,crown)
 from scalp_contact import groom_contact
 # Contact is established along the full spline before binding its support.
 for count in np.unique(sizes):
  grid=roots[sizes==count,None]+np.arange(count)
  q[grid]=groom_contact(q[grid])
 # Re-evaluate the supports at the new coordinates.
 oldI=I[roots].copy();oldW=W[roots].copy()
 prev=H.copy()
 H,N,I,W=pin(q)
 I[roots]=oldI;W[roots]=oldW;H[roots]=prev[roots]
 r1=np.maximum(.0,((q-H)*N).sum(1))
 # The hair cap sits just below the short guide layer.
 HC,NC,IC,WC=pin(shell)
 capR=((shell-HC)*NC).sum(1)
 line=np.tile(np.linspace(0,1,26),len(HC)//26)
 hc=HC+NC*(np.minimum(3.1,capR*.38)*smooth(.02,.3,line)-.63)[:,None]
 low=(line<.13)
 hc[low]-=NC[low]*.23
 # Reuse the material coordinate of a nearby skin sample all along each strand.
 # Exact root weights and approximate interior interpolation are stored separately.
 d0=whole.closest(v[roots])[0];rd=whole.closest(q[roots])[0]
 rootTest=np.percentile(rd,[50,95,100]).tolist()
 # Quantized positions and barycentric chart for the web runtime.
 tIndex=np.concatenate((IC,I));tw=np.concatenate((WC,W))
 assert np.isfinite(tw).all() and abs(tw.sum(1)-1).max()<1e-5
 tRest=np.concatenate((hc,q))
 # Constant run-lengths of repeated contacts make these arrays highly compressible.
 U=np.round(clamp(tw[:,:2])*10000).astype('u2')
 rest=P=np.round(tRest*100.).astype('i2')
 restored=(p[tIndex]*np.column_stack([U/10000.,1.-U.sum(1)/10000.])[:,:,None]).sum(1)
 hd=rest.astype('f8')*.01-restored
 err=np.linalg.norm(hd[len(hc)+roots],axis=1)
 stat=dict(guides=len(m),cap=len(hc),samples=len(q),oldRootMedian=float(np.median(d0)),oldRootP95=float(np.percentile(d0,95)),oldRootMax=float(max(d0)),zero=rootTest,quantizedRootMax=float(max(err)),maxAltitude=float(max(r1)),meanAltitude=float(r1.mean()))
 print('Groom',stat,flush=True)
 store('groom.bin',dict(style=style,points=rest,support=tIndex.astype('u4'),uvBary=U,lift=np.rint(r1*100.).astype('i2')),stat)
 writejson('build/groom.json',stat)
 np.savez('build/roots.npz',root=roots,idx=tIndex,weight=tw,position=tRest)
if __name__=='__main__':fit()

