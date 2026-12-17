"""Select a single, fixed surface sample for the cross-sectional inverse rig.
Do not use the original holdout draw for regression. No scan read here.
"""
from sections import *
from ast_metric import maparea,faces,fit
from scipy.ndimage import maximum_filter
def prepare():
 d=root/os.getenv('BASIS','fold')
 V=mat(d/'center.f32');R=mat(d/'rest.f32')
 area,n,P=maparea(V,T);_,_,S=maparea(R,T)
 x,y,z=P.T;x=abs(x)
 normal=n*np.sign(np.median(n[(x<48)&(z>12)&(y<12)&(y>-92),2]))
 # Exposed skin. Eyelid apertures, the lip seam, the ear, and the neck
 # are intentionally excluded. Extend the sample beyond the scoring zone.
 near=(x<88)&(y<84)&(y> -138)
 grid=np.round((P[near,:2]+[122,148])*1.5).astype(int)
 top=np.full((384,384),-200.)
 np.maximum.at(top,(grid[:,0],grid[:,1]),z[near])
 top=maximum_filter(top,4)
 exterior=np.zeros(len(P),bool)
 exterior[near]=z[near]>top[grid[:,0],grid[:,1]]-4.8
 mask=(y>-119)&(y<50)&(x<74)&(z> -42)&exterior
 mask&=(((x-32)/17.7)**2+((y+1.7)/7.15)**2>1)
 mask&=~((abs(y+71.5)<2.45)&(x<24))
 mask&=(normal[:,2]>.017)|((normal[:,0]*np.sign(P[:,0])>.74)&(normal[:,2]>-.16))
 mask&=(y> -83)|(z> -21)
 # Ensure no evaluation triangle is intentionally reused by the extra draw.
 used=set(tuple(q)for q in faces)
 ok=np.ones(len(T),bool)
 for i in np.where(mask)[0]:
    if tuple(T[i])in used:ok[i]=False
 side=mask&ok&((x>=39)|(y>18)|(y< -85))
 prob=side*area*(1+(x>=47)*.5)
 rng=np.random.default_rng(2026112)
 extra=T[rng.choice(len(T),size=1664,replace=False,p=prob/prob.sum())]
 subset=np.vstack([faces[fit],extra])
 subset.astype(np.int32).tofile(d/'triangles')
 mean=V[extra].mean(1)
 print(len(subset),len(extra),np.sum(abs(mean[:,0])>49),np.sum(mean[:,2]<-10),np.sum(mean[:,1]>15),flush=True)
if __name__=='__main__':prepare()
