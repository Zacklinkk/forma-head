"""Thin intermediate locks around the cheek, helix and neck."""
from geom import *
from hair_flow import V,comb,spread
from numpy import pi,cos,sin

def side_layers(c,H):
 bottom,sphere,surface,shell,curve,align,slerp=H
 long=c.kind==3
 # These fingers of hair bridge the split at the shoulder. They belong
 # to neither the front nor the back panel of the torso.
 c.make(352 if long else 168,25,3)
 coin=c.shared;r=c.rand;t=c.t;layer=c.layer
 side=np.where(coin()>.507,1.,-1.)
 part=coin()
 arc=1.15+.82*part
 alpha=side*(arc+r()*.028)
 root=sphere(alpha,.42+.77*coin()+.026*r())
 p=surface(root)
 lead=part+.16*r()+.073*side<.37
 width=.31*r()+coin()
 x0=side*(89.+11.*width+3.54*sin(9.*arc))
 z0=-35.8-91.4*part+6.*r()
 end=-119.-59.*coin()+r()*5.2 if long else -65.-39.*coin()+r()*4.8
 x1=side*(77.+11.*width+4.86*sin(15.1*arc+side))
 z1=z0+12.1*sin(6.52*arc)+4.5*r()+3.*side
 if long:
  # Blend back into the broad sections as the strand reaches the clavicle.
  dest=np.where(lead,6.-7.*width,-185.-8.*width)
  z1=mix(z1,dest,.85+.10*coin())
  x1+=side*(4.1+5.6*r())
 stem=shell(sphere(alpha,.37+.071*width),11.+8.9*width)
 wave=7.61*sin(21.*arc+side)
 lo=V(x0,-16.+r()*4.,z0+4.8*cos(23.*arc))
 mid=V(x1+wave,end*.59,mix(z0,z1,.53 if long else .91)+8.*cos(11.*arc)+6.2*r())
 tip=V(x1+4.3*side+3.*r(),end,z1-1.47*wave+4.*r()+4.76*side)
 q=curve([p,stem,V(x0,8.+4.1*width,z0),lo,mid,tip],25,[0.,.276,.423,.543,.739,1.])
 free=smooth(.01,.48,t)
 q=comb(q,t,alpha[:,None],1.2*r()[:,None],c.phase,.3+.37*layer[:,None],free,scale=1.45)
 q=spread(q,free,1,1.13)
 if long:
  c.save(q,np.choose(layer,[1.93,.85,.41]),np.choose(layer,[1,2,3]),.61+.33*coin(),np.where(lead,1,2),.37)
 else:
  c.save(q,np.choose(layer,[1.17,.67,.31]),np.where(layer,3,2),.58+.28*coin(),0)

def framing(c,H):
 bottom,sphere,surface,shell,curve,align,slerp=H
 # Gradually curving temple locks that fall away from the part.
 # Vary the release height and the axis of curl from one lock to the next.
 tied=c.kind>=4
 c.make(94 if tied else 157,23,3)
 r=c.rand;t=c.t;coin=c.shared;L=c.layer
 s=np.where(coin()>.45,1.,-1.)
 b=coin()
 a=s*(.26+b*.58+.026*r())
 lift=coin()
 base=bottom(a)+.016+.144*lift+.012*r()
 root=surface(sphere(a,base))
 x,y,z=root.T
 phase=3.1*coin()+s*1.3
 drop=coin()**1.54
 low=(10.-98.*drop if tied else 6.-113.*drop)+6.*r()+s*6.
 h=1.72*r()+6.1*lift
 face=26.-35.*b+3.4*cos(phase)
 far=60.6+8.*b+1.8*r()
 arc=3.81*sin(phase)+r()*1.66
 p=[root,
    V(x+4.1*s,y+5.8+h*.49,z+6.8+arc*.5),
    V(x*.43+s*(28.5+6.8*b+h),y+4.8+h,face-3.+.83*arc),
    V(s*(49.+9.5*b+h),57.4-13.2*b+3.3*lift,face+1.4*arc),
    V(s*(far+1.32*h),26.3-5.6*b+h,face-8.3-8.4*b+arc),
    V(s*(far+9.1+h+.51*arc),13.+.36*low,face-13.6-10.6*b-arc),
    V(s*(far+4.3*lift-2.7*drop+3.2*arc),low,face-13.-7.1*b+6.2*drop+r()*2.6)]
 q=curve(p,23,[0,.112,.243,.417,.609,.78,1.])
 f=smooth(.0,.46,t)
 q+=f[...,None]*V(2.3*sin(10.*t+c.phase),1.16*cos(8.*t+c.phase),1.99*cos(12.*t+phase[:,None]))
 # Finer edges keep the brow visible, including on the tied presets.
 q[:,:,0]+=s[:,None]*f*(3.2+4.53*b[:,None])
 q[:,:,2]-=f*(4.4+3.7*b[:,None])
 w=(.44 if tied else .73)*np.choose(L,[1.32,.71,.33])
 c.save(q,w,np.where((L==0)&(coin()<.32),2,3),.46+.37*coin(),1,.46)

