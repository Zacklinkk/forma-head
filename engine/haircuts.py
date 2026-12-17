"""Generate independent glabellar, side, occipital and tied guides from skin samples."""
from geom import *
from scalp_contact import nuchal,groom_contact
from strata import Surface
from pack import store
from scipy.ndimage import gaussian_filter1d,map_coordinates
from scipy.interpolate import CubicSpline
import trimesh,sys
from numpy import sin,cos,pi
def V(x,y,z):return np.stack(np.broadcast_arrays(x,y,z),-1)
C=np.array([0.,12.,-74.]);R=np.array([73.,97.,102.])
scalp=np.array(json.loads(Path('src/lib/scalp.js').read_text().split('scalp=')[1].split(';')[0])).reshape(97,97)/1e4+1.
def bottom(a):
 d=np.degrees(abs(a));rows=np.array([[0,73],[12,72],[22,71],[30,68],[39,61],[47,52],[54,40],[61,24],[65,10],[68,-5],[70,-14],[73,-11],[76,1],[80,8],[88,10],[94,7.5],[99,3],[104,-9],[108,-31],[114,-51],[121,-61],[136,-69],[153,-77],[178,-82],[180,-82]])
 return np.arcsin(clamp((np.interp(d,*rows.T)-12.)/98.,-.973,.92))
def sphere(a,b):return V(sin(a)*cos(b),sin(b),cos(a)*cos(b))
def surface(d):
 a=np.abs(np.arctan2(d[...,0],d[...,2]))
 b=np.arcsin(clamp(d[...,1],-1.,1.))
 s=map_coordinates(scalp,np.stack([a*96/pi,(b+1.45)*(96/(pi/2+1.45))]),order=1,mode='nearest')
 s=mix(s,1.015,smooth(-.59,-1.21,b)*smooth(1.6,2.,a))
 return nuchal(C+d*R*s[...,None],d,a,b)
def align(v):return unit((v-C)/R)
def shell(d,h):return surface(d)+unit(d/R)*h[...,None]
def curve(P,n,knots=None):
 nodes=len(P)
 return CubicSpline(np.linspace(0.,1.,nodes)if knots is None else knots,np.stack(P,1),axis=1,bc_type='natural')(np.linspace(0.,1.,n))
def slerp(a,b,t):
 w=np.arccos(clamp((a*b).sum(-1),-.999,.999))
 return unit(a[:,None,:]*sin((1.-t)*w[:,None])[...,None]+b[:,None,:]*sin(t*w[:,None])[...,None])
class Cut:
 def __init__(self,kind):
  self.kind=kind;self.rng=np.random.default_rng(577317+kind);self.batches=[]
  self.clusters=0
 def make(self,count,n,duplicates):
  self.G=duplicates;self.N=count*duplicates
  self.random=lambda: self.rng.random(self.N)
  self.rand=lambda: self.random()*2-1
  self.shared=lambda:self.rng.random(count).repeat(duplicates)
  self.phase=self.shared()[:,None]*6.283
  self.group=(np.arange(count)+self.clusters).repeat(duplicates)
  self.clusters+=count
  self.layer=np.tile(np.arange(duplicates),count)
  self.t=np.linspace(0,1,n)[None,:]
 def save(self,q,width,level,free,region,join=.0):
  n=q.shape[1];lev=np.broadcast_to(level,(self.N,)).astype('i4').clip(0,3)
  slot=1+lev*4+self.rng.integers(4,size=self.N)
  var=.83+self.random()*.31
  seed=clamp(.73*self.random()+.27*self.shared())
  props=np.stack(np.broadcast_arrays(n,width*var,slot,free,self.rand()*.36,self.rand()*.34,seed),-1)
  self.batches.append((q,props,np.broadcast_to(region,(self.N,)),self.group,np.broadcast_to(join,(self.N,))))
 def pony(self):
  from hair_flow import spread,comb
  # A loose high tie. Children start in the same path family but diverge in
  # curvature, position and length after the band.
  self.make(2740,46,3)
  coin=self.shared;rand=self.rand;level=self.layer
  a=(coin()-.5)*2*pi+rand()*.026
  low=bottom(a)
  front=smooth(1.52,.38,abs(a));wing=sin(abs(a))
  frac=coin()**2.23
  b=low+(.98-frac*.15)*(1.47-low)*frac+rand()*.033+.040
  b+=front*(.035*sin(7.2*a)+.017*cos(14.7*a))
  root=sphere(a,b)
  centre=np.array([1.2,105.4,-151.8]);self.tie=centre
  branch=coin()
  h=(a+.62*sin(a*4.3)+.78*(branch-.5)+pi*.4)
  h=np.where(coin()>.45,h,2*pi*coin())
  r=np.sqrt(coin())*12.91
  px=r*cos(h)+rand()*.41;pz=r*sin(h)+rand()*.52
  knot=centre+V(px,.688*pz,.725*pz)
  k=20;t=np.linspace(0.,1.,k)[None,:]
  target=align(knot)
  route=slerp(root,target,t)
  boundary=smooth(-.23,-.93,(root*target).sum(1))
  turn=sin(pi*t)
  sway=.208*sin(a)+(.097+.184*boundary)*sin(a*2.11)+.035*cos(a*5.7)+.069*rand()
  route[:,:,0]+=turn*sway[:,None]
  route[:,:,1]+=turn*(.04-.44*boundary+.065*cos(a*4.1))[:,None]
  route[:,:,2]-=turn*(.036+.34*boundary+.035*rand())[:,None]
  route=unit(route)
  air=coin()
  lift=(6.84+8.73*air+2.52*rand()+.92*level+2.04*sin(a*7.-1.0)+3.11*front+1.7*wing)[:,None]
  lift*=np.where(coin()>.29,1.,.36)[:,None]
  loft=lift*(.95+turn*.37)+1.38*sin(self.phase+5.17*t)
  path=shell(route,loft*smooth(.0,.31,t))
  pul=smooth(.02,.32,t)*smooth(.92,.59,t)
  path+=pul[...,None]*V(2.69*sin(self.phase+6.*t)+1.32*rand()[:,None],2.26*sin(self.phase+7.12*t),2.25*sin(self.phase+6.2*t))
  # Tucking only the last few centimeters keeps the occiput full.
  merge=smooth(.729,1.,t)
  path=mix(path,knot[:,None,:],merge[...,None])
  path=spread(path,pul,passes=2,amount=1.32)
  path[:,0,:]=surface(root)
  u=np.linspace(0.,1.,46-k+1)[None,:]
  spin=cos(4.1*h)
  roll=3.6*rand()
  flare=(.79+.31*branch+.11*rand())
  end=-211.+coin()**1.16*118.+rand()*13.+12.*spin
  extraX=sin(h*4.+3.5*branch)*12.+10.*rand()
  extraZ=14.*cos(h*3.+branch)+7.*rand()
  dx=px*flare;dz=pz*flare
  points=[knot,knot+V(.27*dx,9.,-10.4),
          V(6.+dx*1.54,141.+dz*1.21+roll,-178.+dz*.47),
          V(14.+dx*2.16,134.+dz*1.43,-202.-dz*.98),
          V(14.+dx*2.25+extraX*.29,97.+dz*.66,-227.-dz*2.02),
          V(12.+dx*2.39+roll+extraX*.77,23.+14.*spin,-239.-dz*2.16+extraZ*.65),
          V(20.+dx*2.21+roll+extraX*.76,-65.+13.*spin,-223.-dz*1.98+extraZ*.84),
          V(19.+dx*1.79+roll*2.12+extraX*1.06,end,-231.-dz*1.49+extraZ*1.06)]
  tail=curve(points,46-k+1,[0,.048,.144,.241,.382,.593,.796,1.])
  freed=smooth(.028,.311,u)
  tail=comb(tail,u,a[:,None],rand()[:,None]*1.54,self.phase,.31+.55*level[:,None],freed,scale=1.9,kind=4)
  tail+=freed[...,None]*V(6.7*sin(13.*u+h[:,None]*1.7)+3.4*cos(8.*u+branch[:,None]*10.),2.6*cos(12.*u+self.phase),6.71*sin(11.31*u+self.phase))
  tail=spread(tail,freed,2,1.32);tail[:,:,2]=np.maximum(-319.,tail[:,:,2])
  q=np.concatenate([path,tail[:,1:]],axis=1)
  self.save(q,np.choose(level,[2.89,1.38,.68]),level+np.where(air>.51,1,0),.72+.24*coin(),3,(k-1.)/45.)
  self.flourish()
 def flourish(self):
  # Fine loose locks at the temples frame the cheek; only a minority reach
  # the jaw. Their first segment turns up with the tied roots.
  self.make(183,21,3)
  t=self.t;coin=self.shared;rand=self.rand;L=self.layer
  side=np.where(coin()>.5,1.,-1.)
  a=.53+.482*coin()
  theta=side*(a+.041*rand())
  p=surface(sphere(theta,bottom(theta)+.044+.08*coin()))
  x,y,z=p.T
  extent=coin()**4.2
  turn=coin()*2*pi
  rnd=1.75*rand()
  tx=side*(61.7+10.2*a+3.6*rand())
  h=-1.-extent*66.+rand()*6.7
  # Wisps start inside the rising sweep rather than forming a horizontal
  # shelf in front of the forehead.
  line=[p,V(x+side*(5.1+rnd),y+5.1+rnd,z-4.+1.7*sin(turn)),
     V(mix(x,tx,.52),y-4.+3.1*cos(turn),z-7.+1.8*sin(turn)),
     V(tx,1.+.43*y+3.1*sin(turn),-18.-13.*a+4.1*rand()),
     V(tx+side*sin(turn)*4.7,h*.44,-26.+4.*cos(turn)),
     V(tx-side*(5.*sin(turn)+2.),h,-18.+10.*extent+9.*rand())]
  q=curve(line,21,[0,.17,.33,.55,.769,1.])
  q+=smooth(.03,.48,t)[...,None]*V(1.31*cos(14.*t+self.phase),1.47*sin(9.38*t+self.phase),2.15*sin(11.*t+self.phase))
  self.save(q,np.choose(L,[.55,.32,.19]),L+1,.42+.29*coin(),1,.43)
 def accents(self):
  self.make(146,18,3)
  coin=self.shared;rand=self.rand;level=self.layer;t=self.t
  side=np.where(coin()>.5,1.,-1.)
  a=coin()*.443+.746
  theta=side*(a+.011*rand())
  low=bottom(theta)
  long=coin()**2
  alpha=low+.08+.22*coin()
  launch=sphere(theta,alpha)
  swing=sin(t*pi)
  roll=sin(self.phase+t*5.1)
  route=sphere(theta[:,None]+(side*(.157+.19*coin()))[:,None]*t,alpha[:,None]-(.23+.54*long)[:,None]*t)
  curl=.45*rand()+1.
  h=(5.6+3.41*coin())[:,None]*swing+.84*roll*t
  q=shell(route,h)
  q[:,:,2]+=t*(-1.+(6.*long+rand()*1.23)[:,None]*t)
  q[:,:,1]-=t*t*(2.1+14.*long[:,None])
  q[:,:,0]+=side[:,None]*t*(1.+.8*roll)
  self.save(q,np.choose(level,[.77,.55,.33]),np.where(level==0,2,3),.39+.18*coin(),0)
 def soften(self):
  self.make(580,11,2)
  coin=self.shared;rand=self.rand;level=self.layer;t=self.t
  a=(coin()-.5)*2*pi+rand()*.017
  low=bottom(a);face=smooth(1.28,.52,abs(a))
  b=low+.051+.078*coin()+.024*rand()
  # These short baby hairs stop above the helix. Leave the discontinuity
  # between the ear and the temple free of roots.
  ear=smooth(1.21,1.355,abs(a))*smooth(1.91,1.73,abs(a))
  b+=.039*ear
  down=(.076+.099*coin()+.022*rand())
  down*=1.-.72*face-.75*ear
  b-=.018*face
  if self.kind>=4:
   b+=face*(.015+.048*rand())
   down*=(.76-2.34*face)
  ang=a[:,None]+((.12*rand()+.034*np.sign(a))*(1.-.59*ear))[:,None]*t
  q=shell(sphere(ang,b[:,None]-t*down[:,None]),.5+sin(pi*t)*(1.61+coin()[:,None]*2.79))
  self.save(q,.53+coin()*.52,np.where(level==0,3,3),.221,0)
 def fringe(self,long):
  # A soft diagonal part and fine cheek-framing layers break the exposed brow line.
  self.make(347,27,3)
  coin=self.shared;rand=self.rand;level=self.layer;t=self.t
  side=np.where(coin()>.45,1.,-1.)
  a=coin()
  u=-10.+7.1*a+rand()*4.21
  z0=1.-37.*a+rand()*2.6
  direction=align(V(u,79.+a*22.,z0))
  p=surface(direction)
  curl=coin()
  end=-16.-coin()**1.13*(193. if long else 107.)
  s=side
  f=rand()*1.2
  h=6.*coin()+rand()*2.1
  near=coin()*12.+rand()*1.96
  # A continuous front sweep with one lower side. Spreading the first
  # control points out in x and z avoids two peaks above the part.
  pts=[p,V(u+side*(11.4+1.25*h),p[:,1]+6.4+h*.38+1.61*s,-1.-20.*a+f),
       V(u+side*(25.+4.*a+h),84.5+h+7.1*a+2.62*curl+2.*s,24.-13.*a),
       V(u*.5+s*(36.+5.*a+6.*curl+h),74.+h+6.*a+2.7*s,22.-13.*a+f),
       V(s*(53.+h+8.*a),57.+h,15.-15.*a+f),
       V(s*(63.+a*10.+h),29.+h,4.-14.*a+f),
       V(s*(68.+near),-2.+h,-8.+5.*a+f),
       V(s*(67.+near),end*.54,-16.+a*6.+f),
       V(s*(56.+near+8.*cos(7.1*curl)+9.*smooth(-99.,-162.,end)),end,-3.2+9.34*curl+f+smooth(-102.,-186.,end)*38.)]
  q=curve(pts,27,[0,.132,.244,.348,.451,.58,.708,.848,1.])
  q+=smooth(.0,.28,t)[...,None]*V(sin(t*8.9+self.phase)*1.9,1.36*cos(t*9.+self.phase),1.58*sin(t*7.+self.phase))
  q[:,:,0]+=smooth(.18,.734,t)*(4.15*sin(9.*t+self.phase)+.23*rand()[:,None])
  q[:,:,0]-=smooth(.82,.99,t)*(4.21+2.*cos(self.phase))*s[:,None]
  self.save(q,np.choose(level,[1.48,.79,.39]),level+1,.73+.14*coin(),1,.49)
 def undercoat(self):
  self.make(482,13,3)
  coin=self.shared;rand=self.rand;t=self.t;level=self.layer
  side=np.where(coin()>.5,1.,-1.)
  a=side*(.95+1.4*coin()+rand()*.018)
  low=bottom(a)
  delta=.17+.2*coin()
  c=low+delta+.36*coin()**2
  curl=(.12*rand()-.12*side)
  v=c[:,None]-delta[:,None]*t
  d=a[:,None]-curl[:,None]*(.64+t)
  v=np.maximum(bottom(d)+.013*rand()[:,None],v)
  dep=(2.7+3.4*coin())[:,None]*sin(t*2.91)
  q=shell(sphere(d,v),dep)
  self.save(q,np.choose(level,[3.9,2.34,1.08]),level,.16,0)
 def export(self):
  D=np.load('build/p0.npz');p=D['p'];f=D['f'];x,y,z=p.T
  # Outline of the actual helix. A rectangular exclusion projected whole
  # columns of follicles to one horizontal ridge just above the ear.
  helix=np.interp(z,[-101,-93,-90,-88,-84,-80,-76,-70,-64,-60,-55,-50],
                [-81,-55,-21,2.7,7.4,8.1,8.5,7.8,5.1,.2,-36,-82])
  valid=(y>-116.)&(z<24.)&~((abs(x)>70.)&(y<helix)&(z<-50.)&(z>-101.))
  skin=Surface(p,f[valid[f].all(1)])
  base=np.load('build/roots.npz')
  pieces=[];anch=[];styles=[];zones=[];clusters=[];joins=[];altitudes=[];rootIds=[]
  cap=3354
  pos=[base['position'][:cap]];ix=[base['idx'][:cap]];wt=[base['weight'][:cap]]
  for q,props,zone,group,jump in self.batches:
   # Pin exactly, relax curvature without collapsing the part.
   xx=q.copy()
   q=gaussian_filter1d(q,.57,axis=1,mode='nearest')
   targets=q.copy()
   count,len0,d=q.shape
   m=max(0,int(np.max(jump)*(len0-1))) if np.any(jump) else len0-1
   targets[:,0]=xx[:,0]
   if m<len0-1:targets[:,m+1:]=targets[:,m:m+1]
   _,j,h=skin.closest(targets[:,:m+1].reshape(-1,3))
   I=skin.f[j];b=trimesh.triangles.points_to_barycentric(p[I],h)
   b=np.clip(np.nan_to_num(b,nan=1./3.),0.,1.);b/=np.maximum(1e-6,b.sum(1))[:,None]
   temp=h.reshape(count,m+1,3)
   original=q[:,0].copy()
   factor=1.-smooth(0.,min(.36,3.5/(len0-1)),np.linspace(0,1,len0))
   if self.kind==1:
    # A short shaft translates rigidly as its follicle is moved onto
    # the true scalp. A partial translation creates a bend into the head.
    q+=((temp[:,0]-original)[:,None,:])
   else:
    q+=((temp[:,0]-original)[:,None,:]*factor[None,:,None])
   q=groom_contact(q,jump,self.kind==1)
   _,j,h=skin.closest(q[:,:m+1].reshape(-1,3))
   I=skin.f[j];b=trimesh.triangles.points_to_barycentric(p[I],h)
   b=np.clip(np.nan_to_num(b,nan=1./3.),0.,1.);b/=np.maximum(1e-6,b.sum(1))[:,None]
   def pad(P):
    a=P.reshape(count,m+1,3)
    return np.concatenate([a,np.repeat(a[:,-1:],len0-m-1,axis=1)],axis=1).reshape(-1,3)
   q=q.reshape(-1,3)
   rel=np.linalg.norm(q-pad(h),axis=1)
   pos.append(q);wt.append(pad(b));ix.append(pad(I))
   styles.append(props);zones.append(zone);clusters.append(group);joins.append(jump)
   altitudes.append(rel)
  styles=np.concatenate(styles).astype('f4')
  altitudes=np.concatenate(altitudes)
  clusters=np.concatenate(clusters).astype('u2');zones=np.concatenate(zones).astype('u1')
  joins=np.rint(np.concatenate(joins)*65535.).astype('u2')
  P=np.concatenate(pos)
  I=np.concatenate(ix).astype('u4');B=np.concatenate(wt)
  assert abs(P).max()<327.66,(P.min(0),P.max(0))
  Q=np.rint(P*100).astype('i2')
  U=np.round(clamp(B[:,:2])*10000.).astype('u2')
  roots=np.r_[0,np.cumsum(styles[:,0].astype(int))[:-1]]+cap
  check=(p[I[roots]]*np.c_[U[roots]/1e4,1.-U[roots].sum(1)/1e4][:,:,None]).sum(1)
  err=np.linalg.norm(Q[roots]*.01-check,axis=1)
  assert err.max()<.011
  stat=dict(kind=self.kind,cap=cap,guides=len(styles),samples=len(P)-cap,clusters=self.clusters,quantizedRootMax=float(err.max()),min=P.min(0).round(2).tolist(),max=P.max(0).round(2).tolist())
  if self.kind>=4:stat['tie']=self.tie.tolist()
  print(stat,flush=True)
  store('style%d.bin'%self.kind,dict(style=styles,points=Q,support=I,uvBary=U,lift=np.rint(np.clip(altitudes,0,36.)*100).astype('i2'),zones=zones,clusters=clusters,joins=joins),stat)
  writejson('build/cut%d.json'%self.kind,stat)
def generate(kind):
 c=Cut(kind)
 import hair_flow as flow
 H=(bottom,sphere,surface,shell,curve,align,slerp)
 if kind==1:flow.crew(c,H)
 if kind in [2,3]:flow.curtains(c,H,kind==3);c.accents()
 if kind==4:c.pony();c.accents()
 if kind in [2,3]:c.fringe(kind==3)
 if kind==5:
  from low_tie import low
  low(c,H);c.accents()
 if kind>=4:c.undercoat()
 if kind!=1:
  from hair_layers import side_layers,framing
  c.soften()
  if kind in [2,3]:side_layers(c,H)
  framing(c,H)
 c.export()
if __name__=='__main__':
 for k in sys.argv[1:]or[1,2,3,4,5]:generate(int(k))

