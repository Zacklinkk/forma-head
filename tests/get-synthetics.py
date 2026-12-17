"""Public MS Face Synthetics research samples only. No images are redistributed."""
import concurrent.futures as cf
import json,os,zipfile,subprocess,tempfile,sys,re
from pathlib import Path
size=int(sys.argv[1]) if len(sys.argv)>1 else 1000
assert size in (100,1000)
base=Path('build/v75')
base.mkdir(parents=True,exist_ok=True)
name='synth'+str(size)
url='https://facesyntheticspubwedata.z6.web.core.windows.net/iccv-2021/dataset_'+str(size)+'.zip'
f=base/(name+'.zip')
def curl(*args):
 return subprocess.check_output(['curl','--max-time','180','-LfsS',*map(str,args),url])
def fetch():
 n=int(re.search(rb'content-length:\s*(\d+)',curl('-I').lower())[1])
 path=base/(name+'-parts');path.mkdir(exist_ok=True)
 block=512*1024
 def request(i):
  start=i*block;end=min(n,start+block);dest=path/f'{i:05d}'
  if dest.exists()and dest.stat().st_size==end-start:return dest
  for k in range(6):
   have=dest.stat().st_size if dest.exists()else 0
   if have>=end-start:dest.unlink();have=0
   try:
    data=curl('-r',f'{start+have}-{end-1}')
    if len(data)!=end-start-have:continue
    with dest.open('ab')as fd:fd.write(data)
    return dest
   except subprocess.CalledProcessError:continue
  raise IOError(f'block {i}')
 target=base/(name+'.complete')
 with target.open('wb') as out,cf.ThreadPoolExecutor(8)as pool:
  for i,t in enumerate(pool.map(request,range((n+block-1)//block))):
    out.write(t.read_bytes())
    if i%16==0:print('downloaded',i,'/',n//block,flush=True)
 assert zipfile.is_zipfile(target)
 target.replace(f)
if not zipfile.is_zipfile(f):fetch()
with zipfile.ZipFile(f)as z:
 d=base/name;d.mkdir(exist_ok=True)
 todo=[]
 for file in z.namelist():
  p=Path(file).name
  if not re.fullmatch(r'[0-9]+(_seg\.png|_ldmks\.txt|\.png)',p):continue
  (d/p).write_bytes(z.read(file))
  if p[:-4].isdigit():todo.append({'id':p[:-4],'path':str(d/p),'mask':True})
 assert len(todo)==size,(len(todo),z.namelist()[:9])
 (base/(name+'-jobs.json')).write_text(json.dumps(sorted(todo,key=lambda x:x['id'])))
 print('ready',len(todo))

