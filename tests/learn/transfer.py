"""Calibration on textured *development* scans. Order is locked in paired.py.
These identities are deliberately not considered unseen tests.
"""
from scene import *
from multiprocessing import Pool
from ast_capacity import invert,solve_transform,seed
from labels import *
from split import parts
def teacher_job(key):
    name=folder/f'{key}-teacher.json'
    if not name.exists():
        t=proxy(key)
        d=invert(t,'volume',solve_transform(seed,t))
        name.write_text(json.dumps(d,allow_nan=False))
    return dict(key=f'textured-{key}-0_direct',pose=json.loads(name.read_bytes()))
def photo_job(key):
    q=poses.index(key)
    cv2.setNumThreads(1)
    h=orient(key)
    jobs=[]
    # Use several yaw bands for every person. Randomness independent of
    # morphology. Both albedo and clay versions share the measured geometry.
    for j in range(36):
        name='pair-%02d-%02d'%(q,j)
        out=folder/(name+'.png')
        if not out.exists():
            r=np.random.default_rng(41500+q*888+j)
            u=r.uniform
            yaw=[0,2,-2,5,-5,9,-9,16,-16,21,-21,26,-26,31,-31,36,-36,0][j%18]+u(-2,2)
            pitch=u(-11,11);roll=u(-10,10)
            R=Rotation.from_euler('yxz',[yaw,pitch,roll],degrees=True).as_matrix()
            s=416;m=u(1.33,1.78);D=u(534,2240);L=[u(-.93,.93),u(-.2,.95),u(.46,1.)]
            offset=np.array([u(-8,8),u(12,34),u(-92,-51)])
            I,z,c,b=render(h,R,offset=offset,s=s,m=m,D=D,light=L)
            # randomized training exposure, contrast and resolution
            I=np.clip(255*u(.83,1.23)*(I.astype('f')/255)**u(.73,1.29),0,255).astype('B')
            if j%3==0:
                size=r.integers(134,295)
                I=cv2.resize(cv2.resize(I,(size,size),interpolation=cv2.INTER_AREA),(s,s))
            assert cv2.imwrite(str(out),I)
        jobs.append(dict(id=name,path=str(out),mask=False))
    print(key,len(jobs),flush=True)
    return jobs
def main():
    if 'teacher' in sys.argv:
        with Pool(4)as pool:records=pool.map(teacher_job,poses)
        d=root/'dev-photo';jobs=read(d/'input.json')
        jobs=[k for k in jobs if not k['key'].endswith('_direct')]
        (d/'input.json').write_text(json.dumps(jobs+records))
    if 'images' in sys.argv:
        with Pool(4)as pool:groups=pool.map(photo_job,poses)
        (root/'color-jobs.json').write_text(json.dumps(sum(groups,[])))
if __name__=='__main__':main()
