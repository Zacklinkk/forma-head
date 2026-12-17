from ast_metric import *
extra='--extra'in sys.argv
source=folder.parent/('ast-extra'if extra else 'ast-direct')
modes=['known','rim','rimThree','neutral']if extra else ['small','front','depth','volume']
job=int(os.getenv('JOB',0));jobs=int(os.getenv('JOBS',1))
for f in sorted(source.glob('scan-???.samples'))[job::jobs]:
    out=f.with_suffix('.scores')
    if out.exists()and not os.getenv('REPLACE'):continue
    tag=int(f.stem[-3:]);t=Target(tag)
    P=np.fromfile(f,'f').reshape(4,len(ids),3).astype('d')
    data={m:score(a,t)for m,a in zip(modes,P)}
    data['seed']=score(base,t)
    out.write_text(json.dumps(data))
    print(tag,{k:v['mean'] for k,v in data.items()},flush=True)

