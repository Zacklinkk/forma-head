from selection import *
def run(a):
 tag,i,d=a;web=root/f'{d}-{tag}'
 if tag=='clay':
    t=Target(i);prefix=f'scan-{i:03d}-0'
    teacher=root/f'validate/{prefix}_direct.f32'
    oldp=mat(old/f'ast-outputs/scan-{i:03d}-frontal.f32')
 else:
    t=proxy(i);prefix=f'textured-{i}-0'
    teacher=root/f'dev-photo/{prefix}_direct.f32'
    oldp=mat(root/f'dev-ring-photo/{prefix}_landmark.f32')
 meshes={p.stem[len(prefix)+1:]:mat(p)for p in web.glob(prefix+'_*.f32')}
 meshes.update(old=oldp,direct=mat(teacher),pred=mat(root/f'select-{tag}/{prefix}_diffuse.f32'))
 s=compare(t,meshes)
 return s
if __name__=='__main__':
 for tag,sub in [('clay',parts['validation']),('photo',poses)]:
    if sys.argv[1:]and not (root/f'{sys.argv[1]}-{tag}').exists():continue
    name=sys.argv[1]if len(sys.argv)>1 else 'dev-ring'
    with Pool(4)as pool:res=pool.map(run,[(tag,k,name)for k in sub])
    (root/f'{name}-{tag}/scores.json').write_text(json.dumps(res))
    for k in sorted(res[0]):
        q=[m[k]for m in res]
        d=np.array([[e['relative'],e['lateral'],e['sections']['retreat'],e['sections']['inclination'],e['chin'],e['malar'],e['nose']]for e in q])
        print('dev',tag,k,np.round(d.mean(0),4),sum(m[k]['relative']<m['old']['relative']for m in res),flush=True)
