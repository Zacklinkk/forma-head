"""Perspective renders of the anonymous geometry, without texture, background cues or camera metadata for the learner."""
from pathlib import Path
import os,json,sys
sys.path.insert(0,'tests')
from ast_render import rig,raster,unit,interp,normals
from split import parts
import numpy as np, cv2
from scipy.spatial.transform import Rotation
from multiprocessing import Pool
root=Path('build/v76')
out=root/'images'
out.mkdir(parents=True,exist_ok=True)
s=448
def setup(i,j):
 r=np.random.default_rng(127044+733*i+29*j)
 a=r.uniform
 if j<16:
    yaw=[-36,-30,-25,-20,-15,-11,-8,-4,-1,1,4,8,11,15,20,25,30,36]
    return [yaw[j]+a(-1.8,1.8),a(-12,12),a(-8,8),a(585,2240),a(1.7,2.12),a(-.8,.8),a(-.26,.94),a(.48,1.),a(.22,.46),a(.1,.65),a(.7,1.1),a(.7,1.22),a(.6,1.15),a(-10,10),a(-9,9)]
 if j<18:
    return [30+6*(j-16)+a(-1.8,1.8),a(-12,12),a(-8,8),a(585,2240),a(1.7,2.12),a(-.8,.8),a(-.26,.94),a(.48,1.),a(.22,.46),a(.1,.65),a(.7,1.1),a(.7,1.22),a(.6,1.15),a(-10,10),a(-9,9)]
 return [
 [1,5,-3,880,1.865,.85,.42,.53,.47,.88,.94,.89,.93,6,-8],
 [-19,9,7,1975,1.739,-.24,.92,.6,.30,.25,.99,1.09,.62,-10,11],
 [29,-8,-6,711,1.93,-.78,.1,.44,.44,.72,.96,.98,1.23,5,4],
 [-42,4,-3,1752,1.76,.7,.26,.82,.32,.36,.96,.89,.82,3,5]
 ][j-18]
def render(p,F,N,opt):
 yaw,pitch,roll,D,m,lx,ly,lz,diff,bg,exposure,gamma,ao,ox,oy=opt
 R=Rotation.from_euler('yxz',[yaw,pitch,roll],degrees=True).as_matrix()
 Q=(p-[0,0,-30.])@R.T
 k=m*(D-58)/(D-Q[:,2])
 A=np.c_[s*.5+ox+Q[:,0]*k,s*.5+oy-Q[:,1]*k,Q[:,2]]
 z,cell,bary=raster(A,F,s,s)
 y,x=np.where(cell>=0);q=bary[y,x];fi=cell[y,x]
 b=np.stack((1-q.sum(1),q[:,0],q[:,1]),axis=1)
 n=unit(interp(N,F,fi,b))@R.T
 shade=(.84-diff)+diff*np.clip(n@unit(np.array([lx,ly,lz])),0,1)+.22*np.clip(n[:,2],0,1)
 pz=z.copy();pz[cell<0]=-46
 for radius,amount in [(1.38,.49),(4.15,.46),(9.2,.49),(16,.39)]:
    recess=(cv2.GaussianBlur(pz,(0,0),radius)-z)[y,x]
    shade*=1-ao*amount*np.clip(recess/(1.46+.20*radius),0,1)
 I=np.full((s,s,3),255*bg,'B')
 I[y,x]=np.clip((shade[:,None]**gamma)*np.array([172,200,223])*exposure,0,255)
 return I
def person(i):
 p,f=rig(i);n=normals(p,f)
 jobs=[];cv2.setNumThreads(1)
 for j in range(22):
    if j>=18 and i in parts['train']and i>8:continue
    if j<18 and i in parts['test']:continue
    key=f'view-{i:03d}-{j}'
    dest=out/(key+'.png')
    if not dest.exists():assert cv2.imwrite(str(dest),render(p,f,n,setup(i,j)))
    jobs.append(dict(id=key,path=str(dest),mask=False))
 return jobs
if __name__=='__main__':
 jobs=[]
 with Pool(int(os.getenv('WORKERS',5)))as pool:
    for rows in pool.imap(person,[*parts['train'],*parts['validation'],*parts['test']]):
        jobs+=rows
        print(rows[0]['id'],len(jobs),flush=True)
 (root/'aug-jobs.json').write_text(json.dumps(jobs))

