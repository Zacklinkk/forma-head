"""Anatomically localized additional control fields. The same functions are evaluated
on skin, mobile tissue and inferred pads; rigid support has its own channels."""
from geom import *
def controls(p,w,M):
 x,y,z=p.T;a=abs(x);s=np.sign(x);g=gauss
 def add(k,dx=0,dy=0,dz=0):
  M[k]=np.stack(np.broadcast_arrays(dx,dy,dz,x)[:3],1).astype('f4')
 # The corners shift along all three axes. The superior and inferior margins are
 # separately labelled by their topology (not by the sign of the world Y position).
 lid=w['lid'];up=w['hi'];lo=w['lo']
 inner=g(a-20.,5.9,y+2.,7.,z-13.,11.)*smooth(6,16,a)
 outer=g(a-44.6,6.4,y,7.5,z-12,12.)
 eye=g(a-32.,15.,y,10.,z-13.,14.)*smooth(3,14,a)
 rim=clamp(1.-((a-32.45)/13.4)**2)
 add('innerEyeX',s*inner*2.42,-.18*inner,.24*inner)
 add('innerEyeY',-.1*s*inner,2.36*inner,.23*inner)
 add('outerEyeX',s*outer*3.28,.14*outer,-1.26*outer)
 add('slant',s*.18*outer,3.35*outer,.42*outer)
 add('eyeDepth',0.,-.21*eye,2.95*eye)
 add('upperLid',.09*s*up,1.83*up*rim,-.31*up*rim)
 add('lowerLid',-.1*s*lo,1.49*lo*rim,.16*lo*rim)
 add('upperArc',0.,1.84*up*rim*(1.-5.32*((a-32.9)/13.4)**2),-.23*up*rim)
 add('lowerArc',0.,1.38*lo*rim*(1.-5.32*((a-32.9)/13.4)**2),.14*lo*rim)
 add('innerFold',s*.45*inner,0.,1.37*inner)
 # Brow landmarks attach individually, retaining a small shared motion at the arch.
 brow=g(a-32,20,y-22,11,z-17,15)*smooth(1.,14.,y)*smooth(4.,13.,a)
 for name,c in [('browInner',15.),('browArch',33.),('browTail',49.)]:
  band=g(a-c,10.5)*brow
  add(name,.25*s*band,5.22*band,.33*band)
 add('browLength',s*(a-30.)*.212*brow,0.,-.2*brow)
 # Cartilage envelope and laterobasal nose. Hard cartilage shares these shapes.
 wing=g(a-15.,7.,y+42.,6.,z-24.,10.)*smooth(2.,11.,a)
 nostril=g(a-10.4,4.,y+44.2,3.1,z-29.,6.2)
 add('wingY',-.25*s*wing,3.31*wing,.3*wing)
 add('wingZ',.21*s*wing,-.22*wing,3.79*wing)
 add('nostril',s*(a-10.4)*.48*nostril,1.88*nostril,1.11*nostril)
 radix=g(a,10.,y+7.,14.,z-21.,10.)
 add('rootWidth',.32*x*radix,.2*radix,.4*radix)
 add('noseLength',.012*x*radix,-4.1*g(x,19.,y+40.,17.,z-32.,16.),.99*radix)
 add('tipWidth',.38*x*g(x,9.,y+36.,7.,z-34.,7.),0.,-.21*nostril)
 add('columella',0.,-2.33*g(x,4.2,y+46.,4.7,z-30.,8.),1.03*g(x,4.,y+44.,4.,z-28.,7.))
 # Roll the lip vermilion across the dental support, keeping the white lip in the same arc.
 lower=w['lower'];L=w['lip'];upper=1.-lower
 front=smooth(1.,14.,z);side=smooth(0.,16.,a)
 mouth=g(y+70,12.3,z-17,16.)*smooth(44,26,a)
 phi=g(x,18.,y+55.4,9.,z-22.,11.)
 plinth=g(x,25.,y+58.,10.4,z-23.,14.)
 bulb=g(a-27.,13.,y+68.9,13.,z-13.,15.)*side
 arc=g(y+70.,15.,z-18.,14.)*smooth(47.,31.,a)
 face=g(a-40,19,y+47,24,z-8,24)*smooth(10,28,a)
 jowl=g(a-44.,18.,y+73.,21.,z-1.,28.)*smooth(15.,34.,a)
 add('lipSupport',0.,-.38*phi,3.64*phi+.47*plinth)
 # Lip shape in coordinates intrinsic to the resting fissure. Keep the seal fixed.
 # Changes to surface height, lip support and depth have independent derivatives.
 h=y+70.34-1.62*smooth(9.,30.,a)
 atlas=25.9-.0119*np.minimum(a,38.)**2
 layer=smooth(34.,19.,a)*smooth(-14.,-4.,z-atlas)*smooth(17.,8.,z-atlas)
 def extend(r,crest,end):
  t=clamp((r-.49)/(crest-.49))
  return (t*t*(2.30-1.30*t))*(1.-smooth(crest-.65,end,r))
 sup=extend(h,6.84,19.6)*layer*(1.-.92*lower)
 inf=extend(-h,9.6,24.)*layer*(.10+.90*lower)
 add('upperLip',0.,2.47*sup)
 add('lowerLip',0.,-3.04*inf)
 add('lips',0.,1.13*sup-1.40*inf)
 add('oralSupport',0.,0.,1.87*L+1.61*plinth+.58*g(x,22,y+87,10,z-17,15))
 # These fields slide along the z axis while the visible margins keep their height.
 add('upperDepth',0.,0.,2.28*layer*smooth(-1.7,3.7,h)*smooth(19.,7.,h))
 add('lowerDepth',0.,0.,2.63*layer*smooth(1.6,-3.6,h)*smooth(-22.,-8.,h))
 # Width tracks the spreading fan of orbicularis / commissure. No posterior motion.
 sweepX=(.109+.098*smooth(3.,29.,a))*x*smooth(57.,25.,a)
 lateralband=g(h,14.,z-(21.-.0079*np.minimum(45.,a)**2),21.)*smooth(-21.,5.,z)
 add('mouthWidth',sweepX*lateralband)
 add('cornerDepth',0.,0.,3.27*bulb)
 # Eversion rotates the visible surface around a local transverse axis.
 rotateX=smooth(34.,17.,a)*g(z-atlas,7.)
 add('eversion',0.,.188*(z-atlas+2.3)*rotateX*smooth(.19,4.,h)*smooth(14.,6.,h),
     .31*(5.81-h)*rotateX*g(h-4.9,5.1)*smooth(-1.4,1.66,h))
 add('lowerEversion',0.,-.19*(z-atlas+2.9)*rotateX*smooth(-.2,-4.,h)*smooth(-20.,-8.,h),
     .23*(7.42+h)*rotateX*g(h+4.1,6.1)*smooth(1.2,-1.9,h))
 add('philtrum',.09*x*.04*L,-3.27*arc,.78*phi+.11*L)
 add('cheekLower',2.3*s*jowl,-1.84*jowl,2.26*jowl)
 add('underEye',.74*s*face*g(y+16.,9.),-.48*face*g(y+22.,10.),3.15*g(a-34.,13.,y+16.,8.6,z-14.,14.))
 # Distributed perioral traction. Both margins slide as a pair during an unvoiced smile.
 lateral=smooth(3.,31.,a)
 commissure=(.24+.76*lateral)*g(y+68.,14.,z-16.,19.)*smooth(54.,31.,a)
 cheekLift=face*(.98+.5*g(y+38.,14.))
 add('smile',s*(3.01*commissure*side+.89*face),2.81*commissure+1.63*cheekLift+.36*L,-1.58*commissure+1.73*cheekLift-.42*L)
 add('wide',s*(3.81*lateral+.92*side)*mouth,.444*bulb+.45*upper*L-.34*lower*L,-1.38*bulb-.86*L+.68*face)
 tube=g(y+70.,9.8,z-21.,13.)*smooth(37.,19.,a)
 add('round',-.306*x*tube-1.31*s*bulb,.52*(1.-2.*lower)*L,5.21*tube+2.33*bulb+.96*phi)
 add('part',-.032*x*L,2.58*upper*L-2.37*lower*L+.32*phi-.76*g(x,20.,y+89.,12.,z-14.,13.),.61*upper*L-.53*lower*L)
 add('openSoft',s*(1.14*jowl-.87*bulb),.59*jowl-.44*bulb,.88*face+1.05*jowl+.52*bulb+2.75*lower*L)
 add('lowerCover',s*.044*L,1.84*lower*L-.83*upper*L,1.11*lower*L+.72*upper*L)
 seal=g(y+70.,8.1,z-19.,10.8)*smooth(30.8,14.,a)
 add('speechRise',.008*x*seal,2.8*seal+.48*phi+.39*bulb+.52*seal*g(x,2.9),-.18*seal+.22*bulb)
 # Expression correctives. The modiolus moves laterally and superiorly
 # together. Upper lip retraction fades at the oral commissures and the
 # lower lip follows the mandible without exposing the entire lower arcade.
 gather=smooth(4.,31.,a)
 cornerRing=g(y+68.,14.,z-16.,18.)*smooth(52.,34.,a)
 hoop=cornerRing*(.04+.96*gather)
 cheekHigh=g(a-42.,19.,y+34.,20.,z-9.,23.)*smooth(11.,32.,a)
 squeeze=g(a-34.,17.,y+13.,10.,z-17.,13.)*smooth(12.,22.,a)
 add('joyPull',s*(1.99*hoop+1.27*cheekHigh),4.93*hoop+1.22*cheekHigh,-.68*hoop+1.35*cheekHigh)
 add('cheekRaise',s*(1.36*cheekHigh+.33*squeeze),3.70*cheekHigh+1.18*squeeze,.99*squeeze+2.1*cheekHigh)
 # Shift the central seal across the teeth, preserving lip thickness while
 # raising the mid-lip and lowering the activation near the corners.
 cover=g(y+68.,13.,z-21.,17.)*smooth(36.,15.,a)
 add('lipRaise',0.,4.53*cover+.36*phi,.68*cover+.47*phi)
 add('eyeOpen',.05*s*up*rim,(2.59*up-.90*lo)*rim,(-.29*up+.11*lo)*rim)
 add('innerRaise',0.,3.63*g(a-16.,12.,y-20.,12.,z-16.,17.)*smooth(5.,14.,y),.17*brow)
 # The auricular base stays coupled to the scalp. Each adjustment has a distinct direction.
 root=smooth(64.8,76.4,a)*smooth(-114,-92,z)*smooth(-36,-57,z)*smooth(-67.,-44.,y)*smooth(32.,8.,y)
 ear=g(a-79.,14.,y+16.,35.,z+79.,22.)*root
 lobe=g(a-77,12.,y+41,10.,z+76.,13.)*root
 helix=g(y-4.,14.,z+86.,16.)*root
 add('ears',s*6.75*ear,-.53*ear,4.18*ear)
 add('earScale',s*.16*(a-69.)*ear,.20*(y+18.)*root,.16*(z+81.)*root)
 add('earUp',s*.59*root,8.54*root,.36*root)
 add('earForward',s*.33*root,.16*root,8.78*root)
 add('earTop',.51*s*helix,6.51*helix,-1.27*helix)
 add('earTilt',.31*s*root,-(z+80.)*.25*root,(y+17.)*.25*root)
 add('earWidth',s*(a-70.)*.25*root,.21*root,.26*(z+80.)*root)
 add('earLobe',.94*s*lobe,-5.98*lobe,1.15*lobe)
 add('earRim',1.3*s*helix,.17*helix,-2.75*helix)
 add('earBowl',-s*2.31*g(a-78.,6.,y+16.,9.,z+75.,7.)*root)
 return M

