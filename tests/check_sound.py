from sound.dsp import *
d=Path('build/voice-check')
items=json.loads((d/'index.json').read_text())
asr=ASRCheck()
for i,r in enumerate(items):
 if not r.get('fs'):continue
 y=np.fromfile(d/(str(i)+'.f32'),dtype='f4')
 assert np.isfinite(y).all()
 v=signal.resample_poly(y,16000,r['fs'])
 trans=asr(v,16000)[0]
 print(r['id'],r['text'],trans)
 r['asr']=trans
Path('qa/talk-check.json').write_text(json.dumps(items,ensure_ascii=False,indent=2))

