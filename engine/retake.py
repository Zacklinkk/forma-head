"""Optional additional syllables from alternate readings in short phrases."""
from qwen_line import generate
from voice_proxy import catalog
from pathlib import Path
import json,time
extra=[
 [('fa','发'),('yin','音'),('lian','脸'),('jia','颊'),('zha','眨'),('yan','眼'),('jing','睛')],
 [('shi','什'),('me','么'),('zen','怎'),('me','么'),('wo','我'),('de','的'),('tian','天'),('ya','呀')],
 [('bin','宾'),('ke','客'),('pou','剖'),('xi','析'),('dei','得'),('dao','到'),('fa','发'),('xian','现')],
 [('ni','你'),('hao','好'),('yo','哟'),('dia','嗲'),('ma','吗'),('a','啊'),('lin','林'),('zi','子')],
 [('er','耳'),('duo','朵'),('mian','面'),('jia','颊'),('tou','头'),('fa','发'),('bi','鼻'),('zi','子')],
 [('ying','影'),('yin','音'),('ta','他'),('di','低'),('zui','嘴'),('ba','巴'),('shuo','说'),('hua','话')]
]
if __name__=='__main__':
 model='qwen3.5-omni-plus'
 api,_,_,state=catalog()
 if model in state['unavailable'] or model not in [x['id']for x in api['data']]:raise ValueError('Model unavailable')
 folder=Path('source/qvoice/units')
 (folder/'redo.json').write_text(json.dumps(extra,ensure_ascii=False))
 for i,row in enumerate(extra):
  name='redo-%02d'%i
  if (folder/(name+'.wav')).exists():continue
  text='，'.join(''.join(c for k,c in row[t:t+2])for t in range(0,len(row),2))+'。'
  for attempt in range(2):
   try:
    result=generate(text,model,'Andre',name,1,directory=folder)
    if result:break
   except (OSError,RuntimeError)as e:
    print(type(e).__name__,flush=True);time.sleep(16)
  if i<len(extra)-1:time.sleep(12)

