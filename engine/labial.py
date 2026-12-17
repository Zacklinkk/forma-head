"""Static lip edits are independent of smiling, opening the jaw or forming a vowel."""
from geom import *
def lip_form(p,weights):
 x,y,z=p.T;a=abs(x);s=np.sign(x);g=gauss
 # The corner height follows a broad arc through the convergence region and into the cheek.
 line=-70.11+2.32*smooth(8.1,29.,a)
 guide=24.-.0122*np.minimum(35.,a)**2
 d=y-line
 verm=g(d,8.,z-guide,8.7)*smooth(40.,27.,a)
 front=smooth(-6.,12.,z)
 roll=g(d,12.,z-guide,15.)*smooth(48.,29.,a)
 t=clamp(a/30.)
 from scipy.interpolate import PchipInterpolator
 tip=PchipInterpolator([0,8,14,17.5,21,23,26,29,34,42,50],[0.,.018,.068,.122,.21,.34,.66,.985,1.,.81,.51])(clamp(a,0.,50.))
 lift=tip*(.79*roll+.21*g(d,21.,z-6.,21.)*smooth(57.,32.,a))
 lift*=front
 side=smooth(0.,11.,a)
 bow=g(x,11.5,d,7.8,z-guide,10.)
 upper=g(d-4.,4.25,z-guide-1.,7.)*smooth(31.,17.,a)*front
 lower=g(d+5.5,4.3,z-guide-.4,6.8)*smooth(30.,19.,a)*front
 ridge=(g(a-7.,3.8)-.62*g(x,4.3))*g(d-5.65,4.1,z-guide,7.1)*front
 arc=(.94*g(d,14.5,z-guide,14.)+.06*g(d,24.,z-9,17.))*smooth(49.,23.,a)*front
 def v(dx=0,dy=0,dz=0):return np.stack(np.broadcast_arrays(dx,dy,dz,x)[:3],1)
 return dict(lipSide=v(0,2.1*g(a-19.,4.96,d,7.6,z-guide,9.)*side,.33*g(a-19.,4.84,d,9.,z-guide,9.)*side),
             cornerLevel=v(.38*s*lift,4.85*lift,-.32*lift),
             lipCurve=v(0,-2.64*bow+.41*lift,.22*bow),
             eversion=v(.022*x*upper,.284*(d-.8)*upper,3.11*upper),
             lowerEversion=v(.022*x*lower,.188*(d+.35)*lower,2.68*lower),
             lipPeak=v(0,1.73*ridge,.33*ridge),
             lipDepth=v(0.,0.,3.27*arc))

