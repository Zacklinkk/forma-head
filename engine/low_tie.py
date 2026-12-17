"""Swept sides, nuchal tie and a descending ponytail behind the shoulder."""
from geom import *
from hair_flow import V,spread,comb
from numpy import pi,cos,sin

def low(c,H):
 bottom,sphere,surface,shell,curve,align,slerp=H
 c.make(2440,43,3)
 rng=c.shared;rand=c.rand;L=c.layer
 a=(rng()-.5)*2*pi+rand()*.031
 edge=bottom(a)
 fringe=smooth(1.31,.26,abs(a))
 layer=rng()
 d=.89*rng()**2.3
 b=edge+.044+rand()*.033+(1.5-edge)*d+fringe*(.043*sin(a*8.+.7)+.027*cos(7.61*a))
 side=np.where(a<-.12+.12*d,-1.,1.)
 root=sphere(a,b)
 knotCenter=np.array([.4,-27.1,-198.5]);c.tie=knotCenter
 orient=2*pi*rng()
 dist=12.61*np.sqrt(rng())
 ux=dist*cos(orient)+.41*rand();uz=dist*sin(orient)+.48*rand()
 knot=knotCenter+V(ux,-.864*uz,.504*uz)
 n=22;t=np.linspace(.0,1.,n)[None,:]
 ease=t*(1.21-.21*t)
 destA=side*pi-.011*ux
 theta=a[:,None]+(destA-a)[:,None]*ease
 lift=sin(t*pi)
 theta+=lift*(.041*rand()[:,None]+.046*sin(5.1*t+c.phase))
 phi=mix(b[:,None],(-.418-.003*uz)[:,None],t**1.148)
 # The arc above each ear has to be traversed before the descent to the tie.
 rise=.048+.145*fringe+.157*smooth(.93,1.6,abs(a))+.061*rand()+.029*sin(a*6.)
 phi+=rise[:,None]*lift
 ear=smooth(1.13,1.42,abs(theta))*smooth(2.12,1.79,abs(theta))
 phi+=ear*np.maximum(.0,.061-.094*t-phi)*smooth(.0,.21,t)
 phi=np.minimum(phi,1.52)
 route=sphere(theta,phi)
 # Some crown locks go straight over the vertex into the top of the tie.
 # Leave a fine part and a slight bias to the side. Avoid making the
 # entire top sweep horizontally toward the ears.
 cover=(layer>.677)&(abs(a)<2.34)&(d>.027)
 zeta=(d/.89)**.51
 arc=.884-1.24*zeta
 xc=(-.123+.073*zeta+side*(.035+.21*(.98-layer)+.087*sin(a*2.))+sin(39.27*a)*.013)
 scalp=unit(V(xc,cos(arc),sin(arc)))
 sweep=slerp(scalp,align(knot),t)
 sweep[:,:,0]+=lift*(side*(.122+.181*sin(abs(a)))+.07*sin(a*4.3))[:,None]
 sweep[:,:,1]+=lift*(.033*cos(a*1.85))[:,None]
 route[cover]=unit(sweep[cover])
 root[cover]=scalp[cover]
 outline=(6.3+9.*layer+rand()*2.1+.47*L+2.65*sin(a*4.7))[:,None]
 outline*=np.where(rng()>.21,1.,.42)[:,None]
 outline[cover]=np.maximum(outline[cover],11.+2.*sin(a[cover]*3.2)[:,None])
 loft=outline*smooth(.0,.27,t)*(.87+.36*lift)+lift*(1.69*sin(7.*t+c.phase)+1.33*cos(9.*t+3.5*c.phase))
 path=shell(route,loft)
 airy=smooth(.04,.42,t)*smooth(.96,.63,t)
 path+=airy[...,None]*V(3.7*sin(c.phase+t*8.73),3.*cos(c.phase+t*6.1),1.8*sin(c.phase*.63+t*7.1))
 path=mix(path,knot[:,None,:],smooth(.707,1.,t)[...,None])
 path=spread(path,airy,2,1.26)
 path[:,0]=surface(root)
 t=np.linspace(.0,1.,43-n+1)[None,:]
 r=.79+.39*layer
 x=ux*r;z=uz*r
 edge=-282.+rng()**1.67*90.+16.*rand()+13.*sin(orient*3.)
 sway=12.*sin(orient*3.15+.23)+6.3*rand()
 foreshorten=14.*cos(orient*4.61)+5.6*rand()
 line=[knot,
  knot+V(.17*x,-6.4,-10.8),
  V(-4.+1.71*x,-49.-1.3*z,-226.+1.21*z),
  V(-8.+2.13*x,-91.+1.8*rand(),-229.+2.3*z+3.3*rand()),
  V(-4.+2.37*x+.32*sway,-143.+5.3*sin(orient),-222.+1.83*z+.32*foreshorten),
  V(1.+2.34*x+sway,.61*edge-42.+5.7*rand(),-231.+1.71*z+.65*foreshorten),
  V(-5.+1.94*x+1.13*sway+6.3*rand(),edge,-243.+1.58*z+foreshorten)]
 tail=curve(line,t.shape[1],[0,.053,.172,.374,.602,.819,1.])
 amp=smooth(.02,.31,t)
 tail=comb(tail,t,a[:,None],rand()[:,None]*1.48,c.phase,.22+.58*L[:,None],amp,scale=1.26,kind=4)
 tail+=amp[...,None]*V(4.6*sin(14.*t+orient[:,None]*1.7),1.62*cos(12.*t+c.phase),3.31*sin(11.31*t+c.phase))
 tail=spread(tail,amp,2,1.24)
 q=np.concatenate([path,tail[:,1:]],axis=1)
 c.save(q,np.choose(L,[2.89,1.39,.62]),L+np.where(layer>.49,1,0),.76+.22*rng(),3,(n-1.)/42.)
 c.flourish()
