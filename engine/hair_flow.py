"""Groom construction in local scalp frames, with spatially correlated locks.

A strand has a root on the scalp, a center path, a change in natural bend
along arc length, and a small individual deviation. Use a coarse density
field to relax the latter two without pushing the pins or the hair tie.
"""
from geom import *
from scipy.ndimage import gaussian_filter,gaussian_filter1d,map_coordinates
from numpy import sin,cos,pi
def V(x,y,z):return np.stack(np.broadcast_arrays(x,y,z),-1)

def spread(q,free,passes=2,amount=1.):
 # Approximate contact pressure with the gradient of an occupancy grid.
 # Density uses arc-length weights; extra samples do not add extra mass.
 orig=q.copy()
 cell=4.2;origin=np.array([-205.,-360.,-337.]);shape=(99,133,102)
 mass=np.linalg.norm(np.gradient(orig,axis=1),axis=2)/cell
 mass=np.clip(mass,.12,3.6)
 for k in range(passes):
  idx=((q.reshape(-1,3)-origin)/cell).T
  dens=np.zeros(shape,dtype='f4')
  index=[np.rint(a).astype('i4').clip(0,shape[i]-1)for i,a in enumerate(idx)]
  np.add.at(dens,tuple(index),mass.ravel())
  dens=gaussian_filter(dens,1.12)
  grad=np.stack([map_coordinates(a,idx,order=1,mode='nearest') for a in np.gradient(dens)],axis=1).reshape(q.shape)
  dr=grad/(np.linalg.norm(grad,axis=2,keepdims=True)+.90)
  # Bend out of a lock instead of sliding up or down along its length.
  T=unit(np.gradient(q,axis=1))
  dr-=T*(dr*T).sum(axis=2,keepdims=True)
  q-=free[...,None]*gaussian_filter1d(dr,1.,axis=1)*amount
 return q

def comb(q,t,base,id,phase,fine,free,scale=1.,kind=2):
 # Parallel transport the two bending directions down the free part. The
 # low frequency phase varies smoothly across the head. The high frequency
 # component varies with each individual follicle.
 arclen=np.linalg.norm(np.diff(q,axis=1),axis=2)
 arclen=np.c_[np.zeros(len(q)),np.cumsum(arclen,axis=1)]
 angle=np.arctan2(q[:,0,0],q[:,0,2]+74.)[:,None]
 wave=arclen/(27.+4.*sin(id*3.8))
 U=np.gradient(q,axis=1)
 T=unit(U)
 first=unit(np.cross(T[:,0],unit((q[:,0]-[0.,12.,-74.])/[73.,97.,102.])))
 A=[first]
 for j in range(1,q.shape[1]):
  prev=A[-1];d=T[:,j]
  A.append(unit(prev-d*(prev*d).sum(1,keepdims=True)))
 A=np.stack(A,1)
 B=unit(np.cross(T,A))
 m=scale*free*(.68+.45*fine)
 w=wave+phase*.26+sin(1.7*angle)+base*2.1
 w2=1.37*wave+id*1.21+2.4*base+1.1*angle
 shake=(.6+1.8*fine)*free
 delta=A*((1.69*sin(w)+.91*cos(w2))*m+shake*(.71*sin(2.15*wave+3.4*id)+.31*sin(3.62*wave+id)))[:,:,None]
 delta+=B*((1.7*sin(w2+.4)+.93*cos(w*1.07))*m+shake*.59*sin(2.57*wave+5.*id))[:,:,None]
 return q+delta

def crew(c,helpers):
 bottom,sphere,surface,shell,curve,align,slerp=helpers
 # A true cropped cut. Follicles on top are longer and upright. Below the
 # parietal ridge hair follows the temple, turning downward behind the ear.
 c.make(8120,8,3);coin=c.shared;rand=c.rand;level=c.layer;t=c.t
 # Sample the cut domain by available area. A uniform azimuth would pack
 # three to five times as many roots into each frontal square centimetre
 # as it would place behind the whorl.
 theta=np.linspace(-pi,pi,2501)
 density=(1.-sin(bottom(theta)))**.79*(1.+.45*smooth(1.66,.98,abs(theta)))
 span=np.cumsum(density);span=(span-span[0])/(span[-1]-span[0])
 a=np.interp(coin(),span,theta)+rand()*.041
 # A cropped cut reveals individual edges. Avoid cutting the forehead
 # along one contour traced by a handful of identical tufts.
 aa=np.degrees(np.abs(a))
 hairline=np.interp(aa,[0,10,22,35,43,52,60,66,70,73,77,80,86,92,97,101,105,109,115,120,134,152,180],
     [68.2,69.4,70.7,66.2,58.1,43.,22.,-1.,-13.,-12.,-.5,6.,9.,9.,7.,1.,-21.,-40.,-54.,-59.,-68.,-75.,-78.])
 low=np.arcsin(clamp((hairline-12.)/98.,-.973,.92))+.009*sin(7.*a+1.3)+.006*cos(11.*a)+.021*rand()
 # Sample above the auricular attachment instead of projecting a
 # swathe of candidates onto the same edge at Y=11.
 contour=smooth(70.,78.,aa)*smooth(107.,98.,aa)
 safe=-.035+.029*cos((aa-87.)*.145)+.015*rand()
 low+=contour*np.logaddexp(0.,48.*(safe-low))/48.
 frac=coin()**1.136*.991+(.013-.010*contour)*rand()+.009
 b=np.arcsin(clamp(sin(low)+(1.-sin(low))*frac+(.014-.010*contour)*rand(),-.99,.99995))
 root=sphere(a,b)
 scalp=surface(root)
 x,y,z=scalp.T
 temple=smooth(34.,68.,abs(x))*smooth(89.,8.,y)
 front=smooth(1.5,.57,abs(a))*smooth(-64.,12.,z)
 back=smooth(-112.,-155.,z)
 high=smooth(.273,1.18,b)
 fade=smooth(.009,.43-.16*front-.10*contour,b-low)
 sweep=sin(a)
 # Field on tangent plane of the head. Curl around the eccentric crown.
 N=unit(root/[73.,97.,102.])
 radial=unit(V(x-8.,0.,z+109.))
 whirl=V(radial[:,2],0.,-radial[:,0])
 swirl=gauss(x-8.,46.,z+108.,41.)*smooth(47.,96.,y)
 # Blend the occiput into the vortex. Forehead follicles project forward
 # and rise slightly. Both temporal regions sweep toward the nape.
 f=sin(4.62*a+2.1*b)+.42*cos(7.2*b-.87*a)
 vector=V(-.21*high-.016+.118*rand()+.16*f,-.93+(1.39*front+.64)*high+front*.26,
         -.41*temple+high*1.13+.38*front-.43*back+.09*rand()+.1*f)
 # A single eccentric whorl feeds both side flows. Vanish at its core,
 # without creating a hard circular switch from vortex to gravity.
 vector=unit(mix(vector,1.15*radial+.96*whirl,swirl[:,None]))
 D=unit(vector-N*(N*vector).sum(1)[:,None])
 H=unit(np.cross(D,N))
 degree=mix(.54,1.072,high)+.141*front+.209*rand()+.081*f*(1.-.37*front)
 length=(2.13+3.93*fade+high*3.68+front*.42+.28*level+.31*f)*(.82+.34*coin()+.14*rand())
 length*=1.-.36*temple-.37*back*smooth(18.,-67.,y)
 length*=.59+.41*smooth(-.035,.124,b-low)
 d=t*length[:,None]
 angle=(degree+.11*rand())[:,None]-(.23+.18*high[:,None])*t
 bend=.064*sin(3.*t+c.phase)+.117*rand()[:,None]
 q=scalp[:,None,:]+d[...,None]*(N[:,None,:]*sin(angle)[...,None]+D[:,None,:]*cos(angle)[...,None]+H[:,None,:]*bend[...,None])
 # Cull near-ear surface anchors without using a rectangular skin mask.
 trim=smooth(52.,72.,abs(x))*smooth(15.8,2.,y)*smooth(-47.,-74.,z)*smooth(-120.,-88.,z)
 width=(.38+.63*smooth(-.034,.238-.061*front,b-low))*(1.-.26*temple-.16*back)*(1.-trim*.82)
 slots=np.where((level==0)&(coin()<.25),0,level+1)
 c.save(q,np.choose(level,[1.87,1.07,.53])*width,slots,.073+.16*high+.04*rand(),0)

def curtains(c,H,long):
 bottom,sphere,surface,shell,curve,align,slerp=H
 # Separate strata. The outermost guide family is thin, long and airy. Early
 # directions are offset to avoid a straight cap edge and a symmetric part.
 for idx,total in enumerate([1410,1300,1040]):
  n=40 if long else 30
  c.make(total,n,3);coin=c.shared;rand=c.rand;L=c.layer
  t=c.t
  g=coin();side=np.where(coin()>.487,1.,-1.)
  base=.984+g*(pi-.984)
  if idx==1:base=.945+(pi-.945)*g**1.14
  if idx==2:base=.932+(pi-.932)*g**1.1
  aa=base*side
  curl=sin(7.8*aa+.45)+.68*cos(12.3*aa-1.1)+.24*sin(19.1*aa)
  a=(base+.043*curl+.074*(coin()-.5)+.018*rand())*side
  # A handful of face-framing locks fall over the shoulder, the rest fall back.
  fore=(base-.08*sin(aa*5.15+.3)+.16*(coin()-.5)<1.384+.051*side)
  bangs=smooth(1.55,.86,base)
  front=smooth(1.72,.87,base)
  wing=sin(base)
  part=-10.7+5.64*g+1.37*sin(5.3*g)+.69*rand()+2.12*coin()
  section=1.22+.144*coin()-1.35*g+rand()*.039
  ray=unit(V(part/76.,cos(section-.54),sin(section-.54)))
  if idx==1:
   rootA=a*(.59+.44*coin())+.065*rand()
   low=bottom(rootA)
   ray=sphere(rootA,np.maximum(low+.02,.23+coin()*.96+rand()*.055))
  if idx==2:
   ray=unit(V((part+5.*side+3.*rand())/73.,cos(section-.48),sin(section-.48)))
  angle=a+.072*side*cos(base*4.5)
  end=sphere(angle,.12+.071*rand()+.088*front+.042*curl)
  k=16 if long else 15
  path=np.linspace(0.,1.,k)[None,:]
  route=slerp(ray,end,path)
  twist=sin(path*pi)
  route[:,:,2]+=twist*(.113*sin(aa*4.1)+.048*rand()-.087*front)[:,None]
  route[:,:,0]+=twist*(.031*cos(aa*5.6)+.021*rand())[:,None]
  route=unit(route)
  bias=coin()
  band=(.53*curl+sin(4.25*aa))
  loft=[18.57,6.1,23.02][idx]+(bias-.5)*9.+2.8*band+L*.87+1.47*rand()
  loft+=1.93*sin(aa*8.46+2.3*idx)+1.25*cos(13.*aa+.8)
  if idx==1:loft=np.maximum(loft,2.18)
  distance=smooth(.0,.41,path)
  height=loft[:,None]*distance*(1.05-.16*path)+.05
  height+=twist*(4.9+6.25*front[:,None])*(.41+.59*bias[:,None])
  height+=distance*(1.87*sin(7.*path+c.phase)+.81*sin(10.*path+aa[:,None]*3.1))
  q=shell(route,height)
  lift=gauss(q[:,:,0]+10.,22)*smooth(.0,.28,path)*smooth(.91,.37,path)
  q[:,:,1]+=lift*(4.2+3.7*front[:,None])
  q[:,:,0]+=twist*(6.56*front[:,None]+3.21)
  q[:,:,2]+=twist*bangs[:,None]*7.3
  q[:,:,1]-=twist*bangs[:,None]*(4.6+1.9*side[:,None])
  root=q[:,-1];x,y,z=root.T
  # A bit of loft at the ears, reducing toward the front cheek layers.
  limit=87.-28.*smooth(1.42,.82,base)
  extent=side*np.maximum(np.abs(x),limit)
  xx=mix(x,extent,smooth(.3,.92,wing))
  xx+=side*((3.+2.9*curl+2.7*bias)*wing+1.8*rand())
  zz=z+front*3.2
  family=aa*5.1+.81*sin(aa*13.)+.35*coin()
  path2=coin()*2*pi
  variable=1.8*rand()
  offset=(12.*(coin()-.5)+7.*cos(aa*8.+.68)+2.1*rand())
  # Use smooth bends of independent axes and wavelengths instead of a
  # synchronous sine deformation of the whole coiffure.
  if not long:
   # Layered lob. Shorter nape, face-framing ends at the jaw.
   endY=-114.-13.*front+17.*(1.-wing)+3.2*band+offset*.73+5.8*rand()
   endY+=smooth(.42,.95,bias)*17.+(idx==2)*7.+5.6*sin(aa*5.22)+.035*x
   turn=.17+.62*coin()+.19*rand()
   target=side*(abs(xx)*(1.-.267*turn)-6.*front+4.83*sin(family)+3.57*rand())
   tgtZ=zz+5.3*cos(aa*6.22)+11.*front*turn+31.*(1.-wing)-4.1*rand()+5.*(1.-front)
   shoulder=V(xx,-19.+3.8*curl,zz-3.*front+3.1*rand()+6.*(1.-wing))
   l=[root,shoulder,
      V(xx+side*(.42*wing+4.6*sin(family)+2.*rand()),-47.+3.5*curl,mix(zz,tgtZ,.249)+4.5*cos(family*.82)-.6*front),
      V(mix(xx,target,.649)+side*(4.84*sin(family*1.4)+2.42*rand()),endY*.74,mix(zz,tgtZ,.63)+4.24*cos(family)),
      V(target,endY,tgtZ)]
   sub=curve(l,n-k+1,[0.,.294,.53,.742,1.])
  else:
   # Anticipate collar contact gradually. Shoulder depth and width vary
   # continuously with the handedness of each lock, layer and bundle.
   back=~fore
   endY=-284.+(coin()-.5)*44.+7.*rand()+bangs*(23.+43.*coin())
   endY+=16.*cos(aa*5.24)+23.*sin(family)+(idx==2)*25.+16.*(idx==1)+13.*sin(aa*9.1)
   endY=np.clip(endY,-319.+coin()*14.,-184.-coin()*21.)
   spreadZ=coin();spreadX=coin();foam=7.*sin(aa*6.9+.7)+3.5*rand()
   tox=side*(47.+.37*abs(xx)+26.*spreadX+foam-12.5*bangs)
   aft=side*(116.*sin(base)*(.79+.39*spreadX)+4.*sin(aa*2.71)+foam*.68)
   endX=np.where(fore,tox,aft)
   midX=mix(xx,endX,.44)
   fz=-23.1+.29*abs(xx)-.0026*xx**2+21.*spreadZ+4.5*rand()
   rz=-197.+.106*abs(xx)-23.*spreadZ+6.*rand()
   leadZ=np.where(fore,fz,rz)
   def point(x,y,z,j):
    return V(x+2.*rand()+3.8*sin(family+j),y+2.25*rand(),z+2.8*rand()+5.3*cos(family*.89+j))
   # The depth approaches the garment over a full handspan. The initial
   # split is hidden by overlapping sections along the sides of the neck.
   mx=side*np.maximum(np.abs(xx)-6.,61.)*wing+xx*(1.-wing)
   endZ=leadZ+np.where(fore,36.+9.*coin(),-18.-5.*coin())
   a1=np.where(fore,.041,.076)
   a2=np.where(fore,.25,.37)
   a3=np.where(fore,.75,.745)
   l=[root,
      point(xx,-24.,mix(zz,leadZ,a1),0.),
      point(mx,-66.,mix(zz,leadZ,a2),.96),
      point(midX,-116.,mix(zz,leadZ,a3),2.1),
      point(mix(midX,endX,.47),-153.,leadZ,3.2),
      point(mix(midX,endX,.83),-191.,mix(leadZ,endZ,.42),4.64),
      point(endX+6.*side*sin(family),.61*endY-73.,mix(leadZ,endZ,.84),6.1),
      point(endX+side*(9.41*sin(family*1.3)+8.*rand()-3.),endY,endZ+5.*sin(family*.74)+3.2*rand(),7.85)]
   sub=curve(l,n-k+1,[0.,.16,.30,.47,.603,.74,.876,1.])
  q=np.concatenate([q,sub[:,1:]],axis=1)
  free=smooth(.012,.43,t)
  layer=.11+.54*L[:,None]+.17*(idx==2)
  v=variable[:,None]
  q=comb(q,t,aa[:,None],v,c.phase,layer,free,1.3 if long else 1.1)
  # Gravity acts on the free section. Layer one provides coverage underneath;
  # the finer outside strata have prominent ripples and varied free ends.
  norm=unit(q-[0,25,-74.])
  mod=(.27+layer*.5)*free
  q+=norm*(mod*(3.8*sin(12.61*t+c.phase+v)+1.74*cos(7.5*t+v*2.1)))[:,:,None]
  q=spread(q,free*(.68+.26*layer),passes=2,amount=1.64)
  q[:,:,1]=np.maximum(-322.,q[:,:,1])
  # Maintain volume at the cheek without imposing a single vertical curtain.
  x,y,z=np.moveaxis(q,-1,0)
  swayMask=smooth(12.,-96.,y)
  nearFace=smooth(-43.,14.,z)*smooth(82.,25.,y)*smooth(-171.,-82.,y)
  edge=(64.5+3.3*cos((y+3.)*.042+aa[:,None]*2.31)+3.4*rand()[:,None]+5.8*smooth(-108.,-4.,y))
  bound=np.maximum(.0,edge-abs(x))
  x+=side[:,None]*bound*nearFace
  # A few families form loose locks with differing wavelengths; the ends of
  # neighbouring locks gather slightly before they diverge again.
  wrap=aa*6.34+(2.*bias-1.)*1.69
  phi=(.034+.007*sin(aa*6.1))[:,None]*y+wrap[:,None]
  endTwist=swayMask*(4.83+3.6*layer+swayMask*2.7)
  x+=endTwist*(sin(phi)+.41*cos(1.29*phi))*(.62 if not long else 1.)
  z+=endTwist*(.77*sin(phi*1.04+.9)+.49*cos(1.56*phi))*(.62 if not long else 1.)
  if not long:
    x-=side[:,None]*smooth(7.,-88.,y)*(6.61+2.1*wing[:,None])
    z+=smooth(-16.,-108.,y)*smooth(-84.,-165.,z)*20.6
  q=gaussian_filter1d(q,.645,axis=1,mode='nearest')
  q[:,0]=surface(ray)
  width=np.choose(L,([2.26,1.13,.51],[3.29,1.72,.77],[1.16,.68,.35])[idx])
  sl=np.choose(L,([1,2,3],[0,1,2],[2,2,3])[idx])
  c.save(q,width,sl,.62+.29*coin(),np.where(fore,1,2),(k-3.)/(n-1))

