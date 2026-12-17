"""Recompute published aggregates and integrity checks without research data.
Run from the project root with Python 3.9+. Optional --dense compares all
625 prediction files in the internal research workspace. No external I/O.
"""
import hashlib, json, math, gzip, statistics, sys
from pathlib import Path
from collections import Counter
if not __debug__:
    raise RuntimeError('Run verification without -O')
base=Path(__file__).resolve().parents[2]
qa=base/'qa/v76'
def read(tag):
    return json.loads((qa/(tag+'.json')).read_bytes())
def sha(f):
    return hashlib.sha256((base/f).read_bytes()).hexdigest()
def close(x,y):
    assert math.isclose(x,y,abs_tol=1.e-7,rel_tol=1.e-7),(x,y)
avg=statistics.mean
def check_model():
    prior=read('lock.preflight')
    lock=read('lock')
    a=lock['amendment']
    assert sha('qa/v76/lock.preflight.json')==a['parent']
    assert sha('qa/v76/prediction-checksums.json')==a['predictions']
    changes={k for k in set(lock['files'])|set(prior['files'])if lock['files'].get(k)!=prior['files'].get(k)}
    assert changes=={a['path']}=={'tests/learn/score_blind.py'}
    assert a['before']==prior['files'][a['path']] and a['after']==lock['files'][a['path']]
    needed={'build/v76/real/results.json','build/v75/ast-pixels/results.json','build/v76/aug/results.json'}
    assert len(lock['files'])==89
    missing=[]
    for k,h in lock['files'].items():
        if k in needed and '--dense'not in sys.argv:
            missing.append(k)
            continue
        assert sha(k)==h,k
    traces=read('prediction-checksums')
    assert len(traces)==625 and all(len(v)==64 for v in traces.values())
    if '--dense'in sys.argv:
        for k,h in traces.items():
            assert sha(k)==h,k
    for k,h in read('followup-inputs').items():
        assert sha(k)==h,k
    info=read('model')
    groups=read('design')['groups']
    train,dev,test=[set(groups[k])for k in ('train','validation','test')]
    assert [len(s)for s in (train,dev,test)]==[60,14,24] and train|dev|test==set(range(1,99))
    assert set(info['data'][0]['labels'])==train|dev
    assert sum(v['images']for v in info['data'])==info['frames']==2031
    ids=[v for x in info['data']for v in x['labels']]
    assert len(set(ids))==len(ids)==info['people']==94 and not set(ids)&test
    assert info['digest']==sha('build/regression.json')
    model=json.loads(gzip.decompress((base/'build/photo.bin').read_bytes()))
    estimator=json.loads((base/'build/regression.json').read_text())
    assert estimator==model['regression']
    assert [estimator['rank'],estimator['detail']['rank']]==info['rank']
    assert len(estimator['keys'])==113 and len(estimator['nodes'])==99 and len(estimator['average'])==410
    print('Locked inputs',89-len(missing),'of 89. Unbundled feature sets',len(missing),'. Predictions rehashed',len(traces) if '--dense'in sys.argv else 0)
    print('Operator precision, source groups and disjoint split OK')
    return test
def scores(test):
    measures=read('scores')
    raw=read('individual')
    followup=read('cameras-followup')
    assert followup['files']==read('followup-inputs')
    for k in ('plain','stress','sensor','other','template'):
        info=measures[k]; metric=info['metric']
        rows=info['peopleScores'];n=len(rows)
        cohort={row['person']for row in rows}
        assert len(cohort)==n==info['people']
        if k in ['plain','stress']: assert cohort==test
        else: assert n==20
        assert info['eligible']==info['detected']==info['supervised']==n*{'stress':4,'other':2}.get(k,1)
        group,mode={'plain':('plain','surface'),'stress':('stress','surface'),'sensor':('real','fused'),'other':('real','fused'),'template':('real','template')}[k]
        rec={r['i']:r for r in raw if r['group']==group and r['target']==mode}
        assert set(rec)==cohort
        for row in rows:
            # From per-frame scalar observations, first average over views of a person.
            source=rec[row['person']]['arms']
            for arm,form in row['arms'].items():
                for field in [metric,'inclination','retreat','sideMM']:
                    samples=[s[field]for a,s in source.items()if a.split('@')[0]==arm and (arm in ('direct','mean') or ('@'in a)==(k in ('other','stress'))) and s.get(field)!=None]
                    if samples:close(avg(samples),form[field])
        for arm,levels in info['values'].items():
            for field in [metric,'retreat','inclination','sideMM']:
                a=[r['arms'][arm][field]for r in rows if field in r['arms'].get(arm,{})]
                if k=='plain' and arm=='half' and field!=metric:
                    # The historical ablation was published with surface distance only.
                    assert not a and field not in levels
                    continue
                assert len(a)==n,(k,arm,field,len(a))
                close(avg(a),levels[field]['mean'])
                close(statistics.median(a),levels[field]['median'])
        for field in [metric,'retreat','inclination','sideMM']:
            p=info['paired']['joint-legacy'][field]
            b=[[r['arms'][a][field]for a in ('legacy','joint','direct')]for r in rows if all(field in r['arms'].get(a,{}) for a in ('legacy','joint','direct'))]
            x,y,z=map(avg,zip(*b))
            close(x-y,p['gain']);close(y-z,p['remaining'])
            close((x-y)/(x-z),p['closed'])
            assert p['wins']==sum(a-b>1e-6 for a,b,_ in b)
            if '--bootstrap'in sys.argv:
                import numpy as np
                pair=np.array([a-b for a,b,_ in b])
                rng=np.random.default_rng(76017)
                vals=pair[rng.integers(len(pair),size=(20000,len(pair)))].mean(axis=1)
                for i,j in zip(np.percentile(vals,[2.5,97.5]),p['ci']):close(i,j)
        arm=info['values']
        if k in ('plain','sensor'):
            f=followup['results'][k]
            close(arm['joint'][metric]['mean'],f['values']['single'][metric])
            close(f['values']['single'][metric]-f['values']['adjusted'][metric],f['gains']['single']['average'])
        print(k,n,*[round(arm[a][metric]['mean'],5)for a in ('legacy','pred','joint','direct')])
def groom():
    bank=read('salon')
    assert len(bank['keys'])==len(set(bank['keys']))==53
    assert sorted(bank['order'])==list(range(19))
    assert sum(v['kind']>=2 for v in bank['items'])==9
    static=read('curves')
    turn=read('turn')
    volume=read('volume')
    cloth=read('drape')
    assert len(volume)==95 and all(not q['invalid'] and q['rootMax']<.001 for q in volume)
    assert Counter(t['id']for t in turn)=={k:6 for k in range(19)}
    assert all(not t['inside05']for t in list(static.values())+turn+list(cloth.values()))
    assert all(not q['over105']for q in static.values())
    live=read('native/report')
    assert sorted(q['id']for q in live)==list(range(19))
    for q in live:
        g=static[str(q['id'])]
        assert q['curves']==g['count'] and q['points']==g['points']
        assert q['title']==bank['items'][q['id']]['title']
    probe=read('probes/report')
    assert len(probe)==19 and max(x['maxErrorMM']for x in probe.values())<.00001
    rev=read('reverse')
    used=rev['score']
    t=[v for v in rev['rows']if v['detected']and v['preset']>=0]
    assert len(rev['rows'])==120 and len(t)==used['asked']==used['count']==114
    assert Counter(v['preset']for v in t)=={i:6 for i in range(19)}
    assert sum(v['ranked'][0]['id']==v['preset']for v in t)==used['top1']
    for k in ['top','breadth','back']:
        for name in ['combined','skin']:
            close(avg(abs(v[name][k]-v['truth'][k])for v in t),used['metrics'][k][name]['mae'])
    assert len(read('earD')['results'])==200
    assert all(not(q['nan']or q['small']or q['opposite'])for q in read('earD')['results'])
    print(len(live),'grooms',sum(q['curves']for q in live),'curves',sum(q['points']for q in live),'points')
    print('Reverse',len(t),'cases',*[round(used['metrics'][k]['combined']['mae'],3) for k in ('top','breadth','back')])
def lift_grid(tag):
    meta=read(tag)
    info,rows,cases=meta['results'],meta['rows'],meta['cases']
    levels=info['scale']
    assert levels==[-.64,-.32,0,.38,.76]
    assert len(info['styles'])==9 and len(info['variants'])==6 and len(rows)==info['sets']==270
    assert set(info['styles'])=={i for i,q in enumerate(read('salon')['items'])if q['kind']>=2}
    index={(r['id'],r['head']):r for r in rows}
    assert len(index)==270 and len(cases)==info['cases']==54
    assert {(r['id'],r['k'])for r in cases}=={(i,k)for i in info['styles']for k in info['variants']}
    for item in cases:
        q=[index[item['id'],item['k']+str(j)]for j in range(5)]
        for j,name in enumerate(('skinHash','rootHash','joinHash')):
            assert item['fixed'][j]==(len({u[name]for u in q})==1)
            assert item['fixed'][j] and len(q[0][name])==64
        assert item['join']==q[0]['joined']
        for key,x in item['fit'].items():assert x==[u[key][1]for u in q]
    assert info['unchanged']==[54,54,54] and sum(c['join']>0 for c in cases)==info['ties']==18
    assert all(not x['invalid']for x in rows)
    close(max(q['rootMax']for q in rows),info['maxError'])
    assert info['maxError']<.0001
    for key,stat in info['growth'].items():
        series=[r['fit'][key]for r in cases]
        assert stat['monotone']==sum(x==sorted(x)for x in series)
        for column,b in [('fromNormal',2),('total',0)]:
            gain=[v[4]-v[b]for v in series]
            close(min(gain),stat[column][0]);close(max(gain),stat[column][1])
    for drape in (True,False):
        section=[row['draped']for row in rows]if drape else rows
        group=info['draped']if drape else info
        assert group['bands']==sum(v['bends' if drape else 'edges']for v in section)
        assert group['over105']==sum(v['over105']for v in section)
        close(group['peak'],max(v['peak' if drape else 'lastAngle']for v in section))
    print(tag,len(rows),'states, stationary anchors, sharp bends before/after cloth',info['over105'],info['draped']['over105'])
    return info
def native_check():
    r=read('native-lift/report')
    q=r['models']
    f=base/'deliver'/r['artifact']
    # The native document and the H.264 export are independent deliverables.
    if f.is_file():assert sha(f)==r['sha256']
    assert len(q)==len(set(t['id']for t in q))==9
    for t in q:
        title=read('salon')['items'][t['id']]['title']
        assert t['title']==title and list(u['at']for u in t['levels'])==r['samples']
        assert min(t['response'])>.1
        assert all(not u['worstRoot']and not u['worstTie']for u in t['levels'])
        assert all((u['at']in r['knots'])==u['exact']for u in t['levels'])
    assert len(r['knots'])==17 and len(r['samples'])==33
    for key,inTable in [('knots',True),('between',False)]:
        pieces=[(m['points'],v)for m in q for v in m['levels']if v['exact']==inTable]
        s=r['stats'][key]
        assert s['samples']==len(pieces) and s['points']==sum(n for n,_ in pieces)
        close(max(v['maximum']for _,v in pieces),s['maximum'])
        close(sum(n*v['mean']for n,v in pieces)/s['points'],s['mean'])
        assert s['over05']==sum(v['over05']for _,v in pieces)
    assert r['stats']['knots']['maximum']<.00025
    print('Blender',r['version'],len(q),'models',len(r['samples']),'settings each')
def trajectory_checks():
    ids={q['id']for q in read('native-lift/report')['models']}
    for name in ('volume-before','volume-path'):
        v=read(name)
        assert len(v['schedule'])==33 and v['schedule'][16]==0
        assert {s['id']for s in v['result']}==ids and len(v['result'])==9
        for row in v['result']:
            r=row['rows']
            assert row['transparentCache'] and row['maxPins']<.0001
            assert [a['value']for a in r]==v['schedule']
            assert len([t for t in r if 'mid'in t])==16
            close(max(t['stepMM']for t in r[1:]),row['worst'])
            close(max(t['mid']['max']for t in r if 'mid'in t),row['midpoint'])
            assert all(0<=t['over105']<=t['bends'] and 0<=t['peak']<=180 for t in r)
        print(name, 'max step',round(max(t['worst']for t in v['result']),3),
              'post-drape >105',sum(t['over105']for q in v['result']for t in q['rows']))
    check=read('volume-clearance')
    assert check['schedule']==v['schedule'] and {q['id']for q in check['rows']}==ids
    byid={q['id']:q for q in v['result']}
    for key in ('before','current'):
        if key not in check:
            assert key=='before'
            continue
        group=[t[key]for t in check['rows']]
        for j,row in zip(check['rows'],group):
            assert row['samples']==len(v['schedule'])*byid[j['id']]['affected']
            assert 0<=row['below']<=row['valid']<=row['samples']
            if key=='before':assert j['sameNeutral']
        for k in ('samples','valid','below'):assert sum(t[k]for t in group)==check[key][k]
        close(min(t['minMM']for t in group),check[key]['minMM'])
        close(max(t['stepMaxMM']for t in group),check[key]['stepMaxMM'])
        print(key,'eye/cheek centres',check[key]['valid'],'below threshold',check[key]['below'])
    assert check['current']['below']==0
    if 'before'in check:assert check['current']['stepMaxMM']<check['before']['stepMaxMM']
    short=read('short-final')
    assert len(short)==6 and all(v['id']==15 and v['inside05']==0 for v in short)
    gap=read('short-gap')
    assert {v['key']for v in gap['frames']}=={v['tag']for v in short}
    assert gap['count']==sum(t['points']for t in gap['frames'])
    assert gap['within1']==sum(t['within1']for t in gap['frames'])==0
    close(gap['nearest'],min(t['minMM']for t in gap['frames']))
    jobs=read('support-bind')
    assert {q['id']for q in jobs}=={12,8,15,17}
    reference={q['id']:q['cases'] for q in read('support-before')}
    for row in jobs:
        b=reference[row['id']]
        assert [v['tag']for v in b]==[v['tag']for v in row['cases']]
        assert b[1]['tag']=='registered' and row['cases'][1]['movementMM']<=b[1]['movementMM']+.00001
        assert {'registered','replaced','brushed','moved','restored'}<={r['tag']for r in row['cases']}
        assert all(r['updated']and r['errorMM']<.00001 for r in row['cases'])
        assert all(r['movementMM']>.01 for r in row['cases'][1:])
    for folder in ('tryLift','tryLift-mobile','tryLiftLab'):
        result=read(folder+'/result')
        assert all(result[k]for k in ('applied','undo','cancel'))
        if not result['lab']:assert result['http']==0
        assert 'live'in result['shots']
        for frame in result['shots'].values():
            assert frame['labels']==['贴服 −64','自然 0','丰盈 +76']
            assert len({tuple(row[:2])for row in frame['hashes']})==1
            assert len({row[2]for row in frame['hashes']})==3
    print('Lift previews, branch history and nape verified')

def detent_checks():
    expected={r['id']for r in read('native-lift/report')['models']}
    issues=[]
    for dataset in ('detents-before','detents'):
        rows=read(dataset)
        assert len(rows)==18
        for base in ('female','revised'):
            group=[r for r in rows if r['base']==base]
            assert {r['id']for r in group}==expected
            steps=list(range(-100,101)) if base=='female' else [-100,-64,0,76,100]
            for r in group:
                assert r['pins']>0 and r['n']>r['pins']
                assert [t['value']for t in r['rows']]==steps
            obs=[t for r in group for t in r['rows']]
            assert all(t['bends']>0 and 0<=t['peak']<=180 and math.isfinite(t['drapeMM']) for t in obs)
            count=sum(t['over105']for t in obs)
            print(dataset,base,len(obs),'samples, sharp bends',count,
                  'peak turn',round(max(t['peak']for t in obs),2))
            if base=='female':
                issues.append(count)
                if dataset=='detents':
                    for r in group:
                        for k in ('top','side','rear'):
                            a=[v[k]for v in r['rows']]
                            assert a[-1]>a[0] and all(y>=x for x,y in zip(a,a[1:])),(r['id'],k)
                    print('Max per step displacement',max(t['drapeMM']for t in obs))
    assert issues[-1]<=issues[0]

def movie_check():
    m=read('reel')
    assert m['fps']==24 and m['dimension']==[1280,800]
    assert m['uniqueViews']==m['frames']==792 and m['duration']==33
    assert len(m['takes'])==m['chapters']==9
    assert set(t['id']for t in m['takes'])==set(t['id']for t in read('native-lift/report')['models'])
    for i,v in enumerate(m['takes']):
        assert v['startFrame']==i*88 and v['endFrame']==i*88+87
        assert min(v['peakP90mm'])>.25 and v['change'][1]>.015
    f=base/'deliver'/m['filename']
    if f.exists():assert f.stat().st_size==m['bytes']and sha(f)==m['sha256']
    print('Turntable',m['uniqueViews'],'unique views and',m['chapters'],'chapters')
def extension():
    before=lift_grid('lift-before')
    after=lift_grid('lift-sweep')
    for k in ('styles','scale','variants'):assert before[k]==after[k]
    assert all(q['monotone']==54 for q in after['growth'].values())
    assert after['over105']<=before['over105'] and after['draped']['over105']<=before['draped']['over105']
    for cohort,c in read('matched-control')['results'].items():
        n=c['count'];assert c['pairings']==n*(n-1)
        score=read('scores')[cohort]
        assert n==len(score['peopleScores'])
        close(c['own'],score['values']['joint'][score['metric']]['mean'])
        close(c['otherAverage']-c['own'],c['gainVsAverage'])
        close(c['otherDraw']-c['own'],c['gainVsOther'])
        assert 0<=c['betterThanAverage']<=n and 0<=c['betterThanDrawMean']<=n
    native_check()
    trajectory_checks()
    detent_checks()
    movie_check()

if __name__=='__main__':
    scores(check_model());groom();extension()
    print('FORMA 7.6 checks complete')
