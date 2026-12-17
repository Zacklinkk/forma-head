"""Development cameras only. Every output comes from an operator fitted
without any frame of that person, including the two oblique cameras.
This analysis is a follow-up to the frozen three-view diagnostic."""
from shipping import *
from multiprocessing import Pool
d=training(False)
folder=root/'cameras'
folder.mkdir(exist_ok=True)
cfg=configs()
def worker(person):
 if person==0:
    dt=d;q=full(data(['validation'],'train'))
    q=subdata(q,np.char.startswith(q['names'],'scan-'))
    typ='clay'
 else:
    dt=subdata(d,d['pid']!=person)
    q=subdata(d,(d['pid']==person)&~np.char.startswith(d['names'],'pair-'))
    typ='photo'if person<200 else'studio'
 assert len(q['names']) and not set(dt['pid'])&set(q['pid'])
 dest=folder/f'pred-{person}.json'
 if dest.exists():return typ,read(dest)
 if not person:
    rob,det,gate,_=make(dt,cfg)
    w=gate(q)[:,None]
    out=(1-w)*apply_model(q,rob)+w*apply_model(q,det)
 else:
    w=support(dt,cfg['rank'])[1](q)
    a=linear(dt,cfg['default'],targets(dt))
    b=reg(dt,cfg['reflection'])
    out=(1-cfg['coefficient'])*apply_model(q,a)+cfg['coefficient']*apply_model(q,b)
    if np.any(w>0.):
       ref=controlled(dt)
       c=linear(ref,cfg['light'],targets(ref))
       out=(1-w[:,None])*out+w[:,None]*apply_model(q,c)
       print('local gate',q['names'].tolist(),w.round(4),flush=True)
 doc={}
 for key,y in zip(q['names'],out):
    v=inv.parameters(y)
    g=v.pop('character')
    v0=np.array([v[k]for k in inv.keys])
    overflow=np.mean(((y[:inv.m]-v0)/(inv.hi-inv.lo))**2)**.5
    doc[key]=dict(values=v,warp=g,overflow=float(overflow))
 dest.write_text(json.dumps(doc,separators=(',',':'),allow_nan=False))
 print(typ,person,len(doc),flush=True)
 return typ,doc
if __name__=='__main__':
 with Pool(int(os.getenv('WORKERS',2)))as pool:
    answers=pool.map(worker,[0,*np.unique(d['pid'][dev(d)]).tolist()],chunksize=1)
 for typ in ('clay','photo','studio'):
    labels={k:x for name,z in answers if name==typ for k,x in z.items()}
    plan=[]
    for k in sorted(labels):
       if not k.endswith('-0'):continue
       left,right={'clay':[-34,34],'photo':[-24,24],'studio':[3,4]}[typ]
       q=[k,k[:-1]+str(left),k[:-1]+str(right)]
       if not all(f in labels for f in q):continue
       plan.append(q)
    (folder/(typ+'.json')).write_text(json.dumps(dict(labels=labels,plan=plan),allow_nan=False))
    print(typ,len(plan),'triplets',flush=True)
