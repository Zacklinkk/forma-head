"""Stratified model selection on DEV only; side photos of a calibration
participant are a group with their front photo, never independent tests.
Rank with tangent-space errors then verify finalists on nonlinear geometry.
"""
from photometry import *
sets={
  'orthogonal':dict(xyz=.28,band=.11,flow=.25,local=.18,strip=.18),
  'transverse':dict(xyz=.17,edge=.13,flow=.22,local=.2,strip=.28),
  'profiles':dict(xyz=.18,strip=.32,local=.38,band=.12),
  'contours':dict(edge=.14,local=.19,flow=.31,shaded=.19,band=.17),
  'rays':dict(xyz=.2,shaded=.34,local=.18,flow=.28),
  'tangent':dict(both=.21,local=.27,flow=.38,band=.14),
  'surface':dict(xyz=.12,local=.32,flow=.56),
  'screen':dict(xy=.13,xyz=.18,band=.13,local=.28,flow=.28),
  'slope':options['slope'],'diffuse':options['diffuse']
}
def split(primary=False,calib=False):
 train=ap(trainset(primary))
 front=full(data(['validation'],'base'))
 rest=full(data(['validation'],'stress')) if calib else subdata(train,dev(train))
 return train,ap(combine(front,rest))
def trial():
 train,tests=split(False,True)
 u,it,count=ids(train)
 ref=subdata(train,train['pid']<100)
 both=combine(train,tests)
 H=np.eye(len(u))[it];F=matrixOf(u)
 G=impact()
 n=len(it);C={}
 for form in sorted(set(k for t in sets.values()for k in t)):
    A=basis(both,form,features(ref,form))
    C[form]=np.asfortranarray(A@A[:n].T)
 print('assembled',n,len(tests['names']),list(C),flush=True)
 base=dev(train)
 # Seven actual views per camera subject. 5 views of the textured scans.
 views=np.char.startswith(train['names'],'studio-')|np.char.startswith(train['names'],'textured-')
 subset=subdata(train,views)
 group=subdata(train,base)
 class0=np.char.startswith(tests['names'],'scan-')
 masks=[include(subset,g)&o for g in ('rgb','studio')for o in (base[views],~base[views])]
 y=targets(tests);z=targets(subset)
 cohort=np.r_[np.repeat(0,len(tests['names'])),np.repeat(1,views.sum())]
 scale=np.array([.41,.31,.22,.06])
 def evaluate(P,Q):
    e=distances(P,y,G)
    d=distances(Q[views],z,G)
    result=np.vstack([e[class0].mean(0),e[~class0].mean(0)]+[d[m].mean(0)for m in masks])
    a=result@scale
    value=float(a@[.24,.12,.11,.08,.28,.17])
    return value,result.tolist(),a.tolist()
 stack=[];selected={}
 for name,params in sets.items():
    A=sum(v*C[k] for k,v in params.items())
    trials=[]
    for mode,fw in [('balanced',1),('direct',1)]:
     for alpha in (.042,.13,.29,.58,1.0):
      for rgb,studio in ([(1.4,1.4),(3.4,3.4),(.64,.71)]if mode=='balanced'else[(1.4,1.4)]):
       cfg=dict(features=params,mode=mode,alpha=alpha,color=rgb,camera=studio)
       w=weighted(train,mode,rgb);w[include(train,'studio')]*=studio/rgb
       V,B=loo(A,H,w,F,train,alpha,1)
       score,s,loss=evaluate(V,B)
       item=dict(name=name,tag=len(stack),config=cfg,score=score,loss=loss,errors=s)
       trials.append(item);stack.append(item)
       selected[item['tag']]=V,B[base]
    b=min(trials,key=lambda v:v['score'])
    print(name,b['config']['alpha'],b['config']['color'],b['config']['mode'],round(b['score'],4),np.round(b['loss'],3),flush=True)
 stack.sort(key=lambda a:a['score'])
 (root/'profile-search.json').write_text(json.dumps(stack,indent=1))
 best={}
 for name in sets:
    best[name]=next(q for q in stack if q['name']==name)
 best['prior']=next(q for q in stack if q['name']=='slope' and q['config']['alpha']==.29 and q['config']['color']==1.4 and q['config']['mode']=='balanced')
 (root/'profile-picks.json').write_text(json.dumps(best,indent=1))
 for j,(c,d)in enumerate([('clay',subdata(tests,class0)),('photo',group)]):
    pred={k:(selected[v['tag']][0][class0] if not j else selected[v['tag']][1])for k,v in best.items()}
    pred['direct']=targets(d)
    save_input(root/('profile-'+c),d,pred)
 # Explicit refit checks all pre-processing and weights.
 for item in [best['prior'],stack[0]]:
    v,b=selected[item['tag']]
    reg=linear(train,item['config'],targets(train))
    assert abs(apply_model(tests,reg)-v).max()<1e-5
    i=v1[1]+201;q=train['pid']==i
    ref=subdata(train,~q);reg=linear(ref,item['config'],targets(ref))
    err=abs(apply_model(subdata(group,group['pid']==i),reg)-b[group['pid']==i]).max()
    print('explicit refit max dev error',err,flush=True)
    assert err<1e-5
def make4(name,key,primary):
    cfg=read(root/'profile-picks.json')[key]['config']
    train,test=split(primary)
    pid=np.unique(train['pid']);average=matrixOf(pid).mean(0)
    assert not set(pid)&set(parts['test'])
    y=targets(train)
    reg=linear(train,cfg,y)
    q=serialize(reg,name,len(pid),len(y),cfg,average)
    (root/(name+'-mean.json')).write_text(json.dumps(inv.parameters(average)))
    z=apply_model(test,q)
    print('compression mae',np.mean(np.abs(z-apply_model(test,reg))),flush=True)
    (root/(name+'-verify.json')).write_text(json.dumps(dict(zip(test['names'],z.tolist()))))
def assess():
    tasks=[]
    for d in [root/'profile-clay',root/'profile-photo']:
        todo=read(d/'input.json')
        tasks.extend((d,x)for x in sorted(set(q['key'].rsplit('_',1)[0]for q in todo)))
    with Pool(4)as pool:res=pool.map(score_one,tasks)
    (root/'profile-scores.json').write_text(json.dumps(res))
    for k in sorted(res[0]['scores']):
        table=[]
        for groupName in ['clay','rgb','studio']:
            q=[m['scores'][k]for m in res if m['name']==groupName]
            table.append(np.mean([[r['relative'],r['lateral'],r['sections']['retreat'],r['sections']['inclination'],r['chin']]for r in q],0))
        print(k,np.round(table,4).tolist(),flush=True)
if __name__=='__main__':
 if sys.argv[1]=='cv':trial()
 elif sys.argv[1]=='evaluate':assess()
 else:make4(sys.argv[1],sys.argv[2],'final'in sys.argv)

