"""Person-disjoint transfer test. Freeze everything BEFORE running a test fit.
Use a separate process for the reference-driven upper comparison and never
import test geometry into any of the RGB prediction commands.
"""
from pathlib import Path
from split import parts
from input import read,root,old,rows
from biwi import people
from hashlib import sha256
import os,sys,json,datetime
qa=Path('qa/v76');bench=root/'blind'
save=lambda f,j:f.write_text(json.dumps(j,ensure_ascii=False,indent=1,allow_nan=False)+'\n')
def captures():
    a=[(n,f'scan-{n:03d}-0',0) for n in parts['test']]
    b=[(n,k,int(k.split('-')[-1])) for n,k in rows('test','stress')]
    c=[(n,f'real-{n:02d}-{view}',view)for n in people for view in (0,-22,22)]
    return dict(plain=a,stress=b,real=c)
def plans():
    bench.mkdir(exist_ok=True,parents=True)
    for group,items in captures().items():
        modern=[];legacy=[]
        for i,name,view in items:
            for key,mode in [('joint',0),('pred',1)]:
                modern.append(dict(key=name+'_'+key,name=name,mode=mode))
            if not view:
                left,right=[name[:-1]+str(v)for v in ([-34,34]if group=='plain'else[-22,22])]
                modern.append(dict(key=name+'_three',name=name,mode=0,extra=[left,right]))
            if group!='plain':legacy.append(dict(key=name+'_legacy',name=name))
        for tag,plan in [('new',modern),('old',legacy)]:
            if plan:save(bench/(group+'-'+tag+'.json'),plan)
def sha(f):return sha256(f.read_bytes()).hexdigest()
def hashes():
    files=['qa/v76/design.json','qa/v76/real-inputs.json','qa/v76/studio-inputs.json','qa/v76/model.json',
      'src/rig.js','src/cranial.js','src/limits.js','src/tuning.js','engine/photo-lab.mjs','engine/transverse.mjs',
      'tests/learn/webfit.mjs','tests/learn/shipping.py','tests/learn/inverse.py','tests/learn/symmetric.py',
      'tests/learn/reliability.py','tests/learn/sections.py','tests/learn/measured.py','tests/learn/holdout.py',
      'tests/learn/score_blind.py','tests/ast_metric.py','tests/ast_depth.py','tests/ast_render.py',
      'build/v75/ast-outputs/conn.i32','build/v75/ast-outputs/seed.f32','build/portable75/build/photo.bin',
      'build/face.bin','build/photo.bin','build/regression.json','build/fields.bin','build/v76/full-mean.json',
      'build/v76/fold/triangles','build/v76/fold/basis.json','build/v76/fold/center.f32',
      'build/v76/real/results.json','build/v75/ast-pixels/results.json','build/v76/aug/results.json']
    files+=sorted(str(x)for x in Path('src/photo').glob('*.js')if x.stem not in ['panel','sidepanel','workbench','align','atlas'])
    files+=sorted(str(x)for x in Path('src/lib').glob('*.json')if x.name.startswith('groom')or x.name.startswith('cranial'))
    files+=['src/lib/'+k+'.js'for k in ('groom-styles','auricular','ear-area','pinna-relief','facial-planes','registration')]
    files+=sorted(str(x)for x in bench.glob('*-*.json')if x.stem.split('-')[-1]in ('old','new'))
    return {f:sha(Path(f))for f in files}
def freeze():
    plans()
    model=read(qa/'model.json')
    assert not set(model['data'][0]['labels'])&set(parts['test'])
    assert model['people']==94 and model['controls']==113 and len(parts['test'])==24 and len(people)==20
    hashes0=hashes()
    assert hashes0['qa/v76/design.json']=='47a63295671fc150cbe4cdc324cea9f61053c67c999297421f8aa74e42818930'
    assert hashes0['qa/v76/real-inputs.json']=='d353ea7f4f8cfa2f24919b163b4584dabfc977e3a899750a4347c18e58d95be5'
    assert model['digest']==hashes0['build/regression.json']
    out=qa/'lock.json'
    if out.exists():assert hashes0==read(out)['files']
    else:
        assert not list((bench/'run').glob('**/*.f32'))
        save(out,dict(id='forma-76.lock.1',created=datetime.datetime.now(datetime.timezone.utc).isoformat(),
          files=hashes0,cohorts=captures(),model=model['digest'],
          primary='One frontal exposure per held-out AST person. Mean and median of per-person 11392-point surface MAE / reference width, percent. Include archived v7.5, old middle-depth reset, train mean, image prediction, shipped joint and full-3D fit.',
          external='BIWI first sequence / participant, nearest to yaw zero. Fused depth held separately, primary error in mm. Template sensitivity separately.',
          spatial='Mean absolute error of projected depth retreat on paired 3D sections and outer tangent inclination. Same rays across comparison methods.',
          secondary='AST 4 held-out exposure settings, BIWI +/-22 nominal, each fitted individually. Average by person. Three real viewpoints diagnostic only.',
          incomplete='Report detector errors, fallbacks and missing views. Never convert an unavailable output into a zero error.',
          inference='Realistic colour operator plus lighting-dependent confidence. Renders, real cameras and joint results are reported separately. Joint is the UI default.',
          reference='Fixed robust regularized inverse, 113 sliders and 99x3 field. Parameters have non-unique visual effects. An inverse reference is not a ground-truth vector.',
          statistics='Paired nonparametric 20000-draw bootstrap over participants. Descriptive percentile 95% intervals; positive paired gain means lower error.'))
    print('Frozen',len(hashes0),sha(out),flush=True)
def verify():
    expected=read(qa/'lock.json')['files']
    new=hashes()
    for k in sorted(set(expected)|set(new)):
        assert new.get(k)==expected.get(k),k
    print('Lock verified',sha(qa/'lock.json'),flush=True)
def reference(job):
    from measured import geometry
    import inverse
    i,mode=job
    out=bench/f'ref-{i:02d}-{mode}.json'
    if out.exists():return read(out)
    q,t=inverse.solve(geometry(i,mode))
    record=dict(key=f'real-{i:02d}_{mode}',pose=q)
    save(out,record)
    print(i,mode,len(t),flush=True)
    return record
def oracle():
    verify()
    from multiprocessing import Pool
    with Pool(int(os.getenv('WORKERS','3')))as pool:
        items=pool.map(reference,[(i,k) for i in people for k in ('fused','template')],chunksize=1)
    for i in parts['test']:
        label=read(root/f'fold/teachers/{i:03d}.json')
        items.append(dict(key=f'scan-{i:03d}_direct',pose=label))
    items.append(dict(key='mean',pose=read(root/'full-mean.json')))
    (bench/'oracle').mkdir(exist_ok=True)
    save(bench/'oracle/input.json',items)
if __name__=='__main__':
    dict(plan=plans,freeze=freeze,verify=verify,oracle=oracle)[sys.argv[1]]()

