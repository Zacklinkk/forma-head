"""Encode the deterministic capture and mux the original full recordings."""
import json,subprocess
from pathlib import Path
import imageio_ffmpeg as ff
conf=json.load(open('build/film.json'));fps=conf['fps']
assert all(Path(f'build/film/{i:04}.jpg').stat().st_size>24000 for i in range(conf['total']))
paths=['build/profile.mp3'if k=='profile'else'src/assets/'+k+'.mp3' for k,*_ in conf['schedule']]
out=['-nostdin','-y','-v','warning','-threads','4','-framerate',str(fps),'-i','build/film/%04d.jpg']
fx=''
for j,(k,offset,*_)in enumerate(conf['schedule']):
 out+=['-i',paths[j]]
 fx+=f'[{j+1}:a]aresample=48000,adelay={round(offset*1000)}:all=1[v{j}];'
fx+=''.join(f'[v{i}]'for i in range(4))+'amix=inputs=4:duration=longest:normalize=0,apad[a]'
out+=['-filter_complex',fx,'-map','0:v:0','-map','[a]','-t',str(conf['duration']),'-threads','6','-c:v','libx264','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-crf','16','-pix_fmt','yuv420p','-preset','fast','-c:a','aac','-b:a','160k','-movflags','+faststart','deliver/Forma.mp4']
subprocess.run([ff.get_ffmpeg_exe()]+out,check=True)

