"""Encode the actual WebGL frames and check chapter timing, motion, and pixels.
The clip is deliberately silent so the nine hairline/ear/nape checks can be
scrubbed anywhere. Speech and facial controls are in the interactive editor.
"""
import subprocess as sp
import json,os,sys,hashlib,re
from pathlib import Path
import imageio_ffmpeg as ff
import numpy as np
base=Path(__file__).resolve().parents[2]
src=base/os.getenv('TAKE','build/v76/reel')
cfg=json.loads((src/'take.json').read_bytes())
proof='--proof' in sys.argv
video=src/'proof.mp4' if proof else base/'deliver/Forma-v7.6-女士发型动态.mp4'
temp=video.with_suffix('.tmp.mp4')
report=src/'proof.json' if proof else base/'qa/v76/reel.json'
for dest in (video.parent,report.parent):dest.mkdir(exist_ok=True,parents=True)
limit=int(os.getenv('PROOF_CUTS','1')) if proof else len(cfg['takes'])
assert 1<=limit<=len(cfg['takes'])
takes=cfg['takes'][:limit]
if not proof:assert len(takes)==9
fps,span=cfg['fps'],cfg['span']
length=span*len(takes)
w,h=cfg['w'],cfg['h']
files=[src/f'{i:04}.jpg' for i in range(length)]
if any(not f.is_file() or f.stat().st_size<31000 for f in files):
    raise RuntimeError('Frame set incomplete')
hashes=[hashlib.sha256(f.read_bytes()).hexdigest() for f in files]
assert len(set(hashes))==length
marker=[';FFMETADATA1','title=相形 7.6   ·   女士发型动态','artist=Forma']
data=[]
for i,(id,a,b,zoom,pan,pitch,hint,label)in enumerate(takes):
    shots=json.loads((src/f'log-{i}.json').read_text())
    assert len(shots)==span and all(q and q['j']==j for j,q in enumerate(shots))
    turn=np.array([q['yaw']for q in shots])
    camera=np.array([q['camera']for q in shots])
    blink=np.array([q['blink']for q in shots])
    disp=np.array([q['delta']for q in shots])
    assert disp.shape==(span,4 if id in (9,11,17)else 3)
    assert np.isfinite(disp).all() and np.all(disp>=0) and np.all(disp[0]==0)
    assert np.all(disp.max(0)>.25),disp.max(0)
    assert np.ptp(turn)>32
    assert np.allclose([camera[0],camera[-1]],[-a,-b])
    assert blink.max()>.8 and abs(turn[-1])<5.
    row=dict(index=i,id=id,title=label,startFrame=i*span,endFrame=(i+1)*span-1,
        camera=[a,b],turn=[turn.min(),turn.max()],blink=blink.max(),
        peakP90mm=disp.max(0).round(4).tolist(),endP90mm=disp[-1].round(4).tolist(),
        meanEndP90mm=disp[-8:].mean(0).round(4).tolist())
    marker+=['[CHAPTER]','TIMEBASE=1/'+str(fps),'START='+str(i*span),'END='+str((i+1)*span),f'title={i+1:02}  {label}']
    data.append(row)
meta=src/'chapters.ffmeta'
meta.write_text('\n'.join(marker)+'\n')
key=','.join(str(i*span/fps)for i in range(1,len(takes)))
executable=ff.get_ffmpeg_exe()
args=[executable,'-hide_banner','-loglevel','error','-y','-threads','2','-framerate',str(fps),'-i',str(src/'%04d.jpg'),
      '-f','ffmetadata','-i',str(meta),'-map','0:v:0','-map_metadata','1','-map_chapters','1','-an','-threads','4','-filter_threads','2',
      '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
      '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-frames:v',str(length),'-c:v','libx264',
      '-profile:v','high','-crf','15','-preset','medium','-movflags','+faststart']
if key:args+=['-force_key_frames',key]
sp.run([*args,str(temp)],check=True)
# Check both the MP4 chapter table and key image sequence via a full decode.
pr=sp.run([executable,'-hide_banner','-i',str(temp)],capture_output=True,text=True)
chapters=re.findall(r'Chapter #\d+:\d+: start ([\d.]+), end ([\d.]+)',pr.stderr)
assert len(chapters)==len(data),pr.stderr[-1200:]
for i,(s,e)in enumerate(chapters):
    assert abs(float(s)-i*span/fps)<.002 and abs(float(e)-(i+1)*span/fps)<.002
    assert data[i]['title']in pr.stderr
raw=temp.read_bytes()
assert 0<raw.find(b'moov')<raw.find(b'mdat') and 'Audio:' not in pr.stderr
sequence=ff.read_frames(str(temp),input_params=['-threads','2'],output_params=['-threads','2'])
info=next(sequence)
assert info['fps']==fps and info['size']==(w,h)
last=None
change=[];count=0;distinct=set()
for i,frame in enumerate(sequence):
    # The sample excludes captions, numeric readouts and timeline.
    roi=np.frombuffer(frame,'u1').reshape(h,w,3)[31:704:3,476:1246:3,:]
    assert roi.std()>12
    distinct.add(hashlib.sha1(roi.tobytes()).digest())
    if i%span and last is not None:
        change.append(float(np.abs(roi.astype('i2')-last).mean()))
    if (i+1)%span==0:
        band=np.percentile(change,[0,25,50,75,100])
        assert band[1]>.015 and band[3]>.45 and len(change)==span-1,band
        data[i//span]['change']=band.round(5).tolist()
        change.clear()
    last=roi.copy();count+=1
assert count==length and len(distinct)==length,(count,len(distinct))
result=dict(filename=video.name,sha256=hashlib.sha256(raw).hexdigest(),fps=fps,frames=count,chapters=len(chapters),
    uniqueViews=len(distinct),duration=count/fps,dimension=[w,h],bytes=len(raw),
    order=['front and top','temples','back','ponytail if present'],takes=data)
temp.replace(video)
report.write_text(json.dumps(result,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
print(video.name,len(raw),count,len(chapters),len(distinct),flush=True)
