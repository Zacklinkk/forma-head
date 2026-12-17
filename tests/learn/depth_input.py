"""Retrieve *only* original binary depth frames for preselected session times.
Do not redistribute or ship files from BIWI. Supplied local copy takes priority.
"""
from pathlib import Path
import json,os,io,struct,zlib,zipfile,subprocess,time
from concurrent.futures import ThreadPoolExecutor
root=Path('build/v76')
folder=root/'measurements';folder.mkdir(exist_ok=True)
class End(io.BytesIO):
 def __init__(self,t,size):super().__init__(t);self.offset=size-len(t)
 def seek(self,offset,whence=0):
    if whence==0:offset-=self.offset
    return super().seek(offset,whence)+self.offset
 def tell(self):return super().tell()+self.offset
sizes={1:2736601059,2:3252734751}
def piece(j,start,count):
 assert 0<=start<sizes[j] and count<5500000 and start+count<=sizes[j]
 url=f'https://huggingface.co/datasets/ZihanWang1029/BIWI/resolve/main/BIWI/BK-{j}.zip'
 for trial in range(4):
    result=subprocess.run(['curl','-fsSL','--max-filesize',str(count+30),'--max-time','90','-r',f'{start}-{start+count-1}',url],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    raw=result.stdout
    if len(raw)==count:return raw
    time.sleep(.6+trial)
 raise ValueError([j,start,count,len(raw)])
def entries():
 result={}
 for i,size in sizes.items():
    f=root/f'bk{i}-idx'
    if not f.exists():f.write_bytes(piece(i,size-5242880,5242880))
    z=zipfile.ZipFile(End(f.read_bytes(),size))
    for k in z.filelist:
        if k.filename.endswith('.bin'):result[k.filename]=(i,k)
 return result
def download(it):
 id,key=it;f=folder/(id+'.bin')
 given=root/'biwi'/key
 if given.exists():
    f.write_bytes(given.read_bytes());return id
 j,k=members[key]
 if not f.exists()or zlib.crc32(f.read_bytes())!=k.CRC:
    a=k.header_offset
    x=piece(j,a,k.compress_size+340)
    if x[:4]!=b'PK\x03\x04':raise ValueError(id)
    w,h=struct.unpack('<2H',x[26:30]);assert x[30:30+w].decode()==key
    raw=x[30+w+h:30+w+h+k.compress_size]
    if k.compress_type==8:raw=zlib.decompress(raw,-15)
    assert len(raw)==k.file_size and zlib.crc32(raw)==k.CRC
    f.write_bytes(raw)
 return id
if __name__=='__main__':
 listing=json.load(open(root/'depth-list.json'))
 if any(not (root/'biwi'/v).exists()for v in listing.values()):
    members=entries()
    print(len(members),list(members)[:2],sum(k in members for k in listing.values()),flush=True)
 with ThreadPoolExecutor(max_workers=5)as pool:
    for i,k in enumerate(pool.map(download,listing.items())):
        if i%10==0:print(i,k,flush=True)
 print('done')

