"""Development variants share image capture, camera settings and topology."""
from split import parts
from pathlib import Path
import json
from paired import poses
root=Path('build/v76')
cfg={
'landmark':{},
'moving':dict(spatial=1,depth=dict(nose=.53,maxilla=.63,chin=.55)),
'learn':dict(spatial=1,learned=True),
'mild':dict(spatial=1,learned=True,editGain=.46),
'mixed':dict(spatial=1,learned=True,editGain=1.27,trust=.79,projection=.91),
'strong':dict(spatial=1,learned=True,editGain=2.1)}
variants={
'color':dict(spatial=1,learned=True,editGain=.33),
'pose':dict(spatial=1,learned=True,editGain=.78),
'refit':dict(spatial=1,learned=True,editGain=1.55,trust=.92),
'core':dict(spatial=1,learned=True,editGain=.14),
'prior':dict(spatial=1,learned='prediction',precise=False)}
def tests(tag,names,options=variants):
    rows=[dict(name=n,options=p,key=n+'_'+k,delta=dict(color=.12,pose=.22,refit=.31,core=.065).get(k))for n in names for k,p in options.items()]
    (root/f'{tag}.json').write_text(json.dumps(rows))
def jobs(tag,names,options=cfg):
    rows=[dict(name=n,options=p,key=n+'_'+k)for n in names for k,p in options.items()]
    (root/f'{tag}.json').write_text(json.dumps(rows))
if __name__=='__main__':
    tests('b',['R3','R1','R2'])
    tests('b-clay',[f'scan-{i:03d}-0'for i in parts['validation']])
    tests('b-photo',[f'textured-{i}-0'for i in poses])
    jobs('trial',['R3','R1','R2'])
    jobs('trial-clay',[f'scan-{i:03d}-0'for i in parts['validation']],{k:v for k,v in cfg.items() if k not in ('landmark','strong')})
    jobs('trial-photo',[f'textured-{i}-0'for i in poses])

