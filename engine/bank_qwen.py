"""Assemble the no-network bank with the same Andre timbre as the multiword takes."""
from sound.dsp import *
from sound.tones import unit
from voice_slice import Q,window,align
import shutil
def main():
 folder=Q/'units'
 from sound.tones import isolate
 from cue_bank import annotate
 p=Path('build/qwen/candidates.json')
 if not p.exists():annotate()
 choices={};chunks={}
 targets=json.loads((Q/'syllable-keys.json').read_text())
 for k,rows in json.loads(p.read_text()).items():
  score=-1.e9
  for v in rows:
   if v['file'] not in chunks:chunks[v['file']]=decode(folder/v['file'])
   wave=chunks[v['file']][v['a']:v['b']]
   try:
    l,r=isolate(wave)
   except ValueError:continue
   dur=(r-l)/FS
   if dur<.089:continue
   quality=2.*v['same']+v['confidence']+min(1.,v['energy']/.04)-abs(dur-.29)*3.7-(.95 if dur<.137 else 0.)
   if v['file'].startswith('redo-') and k in ('hao','ke','hua','di','xi'):continue
   if v['file'].startswith('redo-')and k in ('me','fa','zhi','jia','zha','mian','er','duo','yin','bin')and v['same']:quality+=.68
   if quality>score:
    choices[k]=v;score=quality
 chosen={};extra={}
 for k in targets:
  py=k[:-1]
  if py not in choices:continue
  v=choices[py]
  if v['file'] not in chunks:chunks[v['file']]=decode(folder/v['file'])
  y=chunks[v['file']][v['a']:v['b']]
  if len(y)<.08*FS:
   print('too short',k,len(y));continue
  try:
   a=unit(k,y,v['onset'],tone_amount=.78,tempo=.98)
   if a['duration']<.065:raise ValueError('short')
   chosen[k]=a
  except Exception as e:print('skipped',k,str(e)[:128])
 print('unmatched',[(k,choices[k]['char'],choices[k]['heard'])for k in choices if not choices[k]['same']])
 dest=Path('build/qwen_bank')
 dest.mkdir(exist_ok=True)
 pack(chosen,rate='56k',dest=dest)
 shutil.copy(dest/'syllables.json',Q/'syllables.json')
 shutil.copy(dest/'out/syllables.mp3','src/assets/syllables.mp3')
 (dest/'units.json').write_text(json.dumps(choices,ensure_ascii=False,indent=1))
 print('base syllables',len(set(k[:-1]for k in chosen)),'missing',sorted({k[:-1]for k in targets}-{k[:-1]for k in chosen}))
if __name__=='__main__':main()

