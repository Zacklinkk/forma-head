from pathlib import Path
import json,hashlib,subprocess,concurrent.futures,time
base=Path('source/head')
a=json.loads((base/'makehuman.json').read_text())
files=[(b['path'],b['sha']) for b in a['tree'] if b['path'].endswith(('3dobjs/base.obj','/asian-male-young.target','/universal-male-young-averagemuscle-averageweight.target','LICENSE.md')) or '/expression/units/asian/' in b['path']]
def get(it):
 name,sha=it
 dst=base/Path(name).name
 for attempt in range(4):
  if dst.exists() and hashlib.sha1(b'blob %d\0'%len(dst.read_bytes())+dst.read_bytes()).hexdigest()==sha: return
  res=subprocess.run(['gh','api','repos/makehumancommunity/makehuman/git/blobs/'+sha,'-H','Accept: application/vnd.github.raw+json'],stdout=subprocess.PIPE)
  b=res.stdout
  if hashlib.sha1(b'blob %d\0'%len(b)+b).hexdigest()==sha:
   dst.write_bytes(b); print(dst,len(b),flush=True);return
  time.sleep(1)
 raise Exception(name)
with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(get,sorted(files,key=lambda x:('units/asian/' in x[0],x[0]))))

