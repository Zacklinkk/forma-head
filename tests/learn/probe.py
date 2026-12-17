from ridge import *
from ast_metric import score,Target,samples,solve_transform
from multiprocessing import Pool
def series():
 train=data(['train'],'train');base=data(['validation'],'base')
 tag=root/'validate'
 tag.mkdir(exist_ok=True)
 preds={}
 for form in ('norm','xyz','z','sides','rim','xy'):
    config=read(root/f'select-{form}.json')[0]['config']
    f=fit(train,**config)
    preds[form]=predict(base,f)
 preds['mixed']=np.mean([preds[k]for k in ('norm','xyz','z','sides')],0)
 preds['mean']=np.tile(f['avg'],(len(base['pid']),1))
 save(tag,base,preds)
def save(tag,base,preds):
 tag.mkdir(parents=True,exist_ok=True);jobs=[]
 for name,y in preds.items():
    for ident,vec in zip(base['names'],y):
        jobs.append(dict(key=ident+'_'+name,pose=controls(vec)))
 (tag/'input.json').write_text(json.dumps(jobs,allow_nan=False))
def probe(row):
 tag,i=row
 k=f'scan-{i:03d}'
 out={'pid':i,'old':read(old/f'ast-score/{k}.json')['methods']['frontal']['relative'],'oracle':read(old/f'ast-direct/{k}.scores')['volume']['relative'],'half':read(old/f'ast-relief/{k}.metrics')['half']['surface']}
 t=Target(i)
 for f in sorted(tag.glob(k+'-0_*.f32')):
    P=np.fromfile(f,'f').reshape(-1,3).astype(float)
    out[f.stem.split('_')[-1]]=score(samples(P),t)['relative']
 return out
def summary(tag,stages=('validation',)):
 with Pool(4) as pool:sc=pool.map(probe,[(root/tag,i)for stage in stages for i in parts[stage]])
 (root/tag/'results.json').write_text(json.dumps(sc))
 for label in sc[0]:
    if label=='pid':continue
    v=[r[label]for r in sc]
    print(label,'median/mean',np.median(v).round(4),np.mean(v).round(4),'wins/mean',sum(r[label]<r['mean']for r in sc),flush=True)
if __name__=='__main__':
 if 'score' in sys.argv:summary(sys.argv[-1])
 else:series()
