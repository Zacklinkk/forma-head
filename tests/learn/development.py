from sections import *
from scene import proxy,poses
from multiprocessing import Pool
def assess(arg):
 name,key=arg
 d=root/f'dev-{name}'
 if name=='clay':t=Target(key);prefix=f'scan-{key:03d}-0'
 else:t=proxy(key);prefix=f'textured-{key}-0'
 meshes={f.stem.split('_')[-1]:mat(f)for f in d.glob(prefix+'_*.f32')}
 if name=='clay':
    meshes.update(old=mat(old/f'ast-outputs/scan-{key:03d}-frontal.f32'),direct=mat(root/f'validate/{prefix}_direct.f32'))
 print(name,key,len(meshes),flush=True)
 return compare(t,meshes)
if __name__=='__main__':
 from split import parts
 for name,keys in [('clay',parts['validation']),('photo',poses)]:
    with Pool(4)as pool:rows=pool.map(assess,[(name,k)for k in keys])
    (root/f'dev-{name}/scores.json').write_text(json.dumps(rows))
    for method in rows[0]:
        m=[q[method]for q in rows]
        dev=np.array([[v['relative'],v['lateral'],v['sections']['retreat'],v['sections']['inclination']]for v in m])
        win=sum(q[method]['relative']<q['mean']['relative']for q in rows)
        print('metric',name,method,dev.mean(0).round(4),win,flush=True)
