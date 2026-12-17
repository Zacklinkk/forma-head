"""Package the actual stepped WebGL frames as a silent turntable clip."""
from pathlib import Path
import json, subprocess, hashlib, os
import imageio_ffmpeg as ff
import numpy as np
root=Path(__file__).resolve().parents[1]
frames=root/'build'/os.getenv('TAKE','hair-film')
cfg=json.loads((frames/'look.json').read_text())
n=len(cfg['looks'])*cfg['span']
files=[frames/f'{k:04}.jpg' for k in range(n)]
assert not [f for f in files if not f.exists() or f.stat().st_size<28000]
hashes=[hashlib.sha256(f.read_bytes()).digest()for f in files]
assert len(set(hashes))==n
dest=root/'deliver'/'Forma-毛流与转头.mp4'
run=[ff.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y','-threads','3',
 '-framerate',str(cfg['fps']),'-i',str(frames/'%04d.jpg'),'-an','-threads','4',
 '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
 '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
 '-frames:v',str(n),'-c:v','libx264','-crf','16','-preset','fast','-movflags','+faststart',str(dest)]
subprocess.run(run,check=True)
seq=ff.read_frames(str(dest),output_params=['-threads','3'])
meta=next(seq)
assert meta['size']==(1280,800) and meta['fps']==cfg['fps']
last=None
change=[]
for i,frame in enumerate(seq):
 rgb=np.frombuffer(frame,'u1').reshape(800,1280,3)
 roi=rgb[112:675:4,498:1140:4].astype('f4')
 if last is not None:
  change.append(float(np.abs(roi-last).mean()))
 last=roi
assert len(change)==n-1
D={'frames':n,'fps':cfg['fps'],'duration':n/cfg['fps'],'resolution':meta['size'],'clipChanges':[]}
for i in range(len(cfg['looks'])):
 seg=change[i*cfg['span']:(i+1)*cfg['span']-1]
 band=np.percentile(seg,[0,25,75,100]).round(3).tolist()
 D['clipChanges'].append(band)
 assert band[2]>1
(root/'qa/hair-film.json').write_text(json.dumps(D,indent=2))
print(dest,dest.stat().st_size,'bytes',D)
