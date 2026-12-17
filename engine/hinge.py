from geom import *
def blend(p,reference,lower=None):
 x,y,z=p.T;a=abs(x)
 # Use the original topological lip label at the midline. Along the corners the two
 # weights come together over a broad arc, before spreading through the cheek.
 side=smooth(-47.,-100.,y)
 arc=clamp((1.-(a/25.65)**2)/.982)**.81
 hinge=.438+(.50-y-70.)*.012
 base=clamp(.635*side+.365*hinge,0.,1.)
 if lower is None:lower=reference
 b=.052+lower*.798
 target=mix(base,b,arc)
 aperture=smooth(22.5,8.,abs(y+70.))*smooth(-7.,13.,z)*smooth(52.,32.,a)
 # A continuous transition between the chin and the lip, across the mentolabial groove.
 w=mix(reference,target,aperture)
 fan=smooth(-60.,-20.,z)*smooth(32.,52.,a)*smooth(-125.,-89.,y)*smooth(-14.,-45.,y)
 body=smooth(-32.,-105.,y)*(.86+.09*smooth(-38.,8.,z))
 jaw=clamp(mix(w,body,.44*fan))
 from jawline import ribbon
 adherence,_=ribbon(p)
 return mix(jaw,.934,.64*adherence)
def internal(p,ids,jaw):
 m=(ids>=82)&(ids<=103)
 q=jaw.copy();q[m]=blend(p[m],q[m])
 # The platysma glides over the masseter. The dermal insertions near the
 # commissure move more with the lower lip, the cervical ends are fixed below.
 ix=(ids==195)|(ids==196)
 x,y,z=p[ix].T
 tether=smooth(-133.,-91.,y)*smooth(-79.,-41.,z)*smooth(-45.,-72.,y)
 w=clamp(.72+.17*smooth(-39.,-3.,z)-.22*smooth(30.,62.,abs(x)))
 q[ix]=mix(q[ix],w,.63*tether)
 return q

