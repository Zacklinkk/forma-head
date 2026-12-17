"""Non-commercial geometry evaluation only. Select standardised anonymised
AUs directly from the AST-Face public tier, CRC check each ZIP stream.
No textures, identifiers, raw scans or controlled-access files are used.
https://osf.io/xk4f6/  https://doi.org/10.1038/s41597-026-07098-2
"""
import os,re,zlib,zipfile,struct,subprocess,sys,hashlib,json
from io import BytesIO
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
folder=Path('build/v75/ast');folder.mkdir(exist_ok=True,parents=True)
origin='https://osf.io/download/ym24q/'
size=1468196926
def piece(start,n):
    assert start>=0 and n<4_000_000 and start+n<=size
    body=bytearray()
    for retry in range(8):
        a=start+len(body)
        res=subprocess.run(['curl','-sSLf','--max-time','195','--max-filesize',str(n+200),'-r',f'{a}-{start+n-1}',origin],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        if res.stdout and len(res.stdout)<=n-len(body):
            body.extend(res.stdout)
        if len(body)==n:return bytes(body)
    raise OSError((start,n,len(body)))
def cd():
    path=folder/'central.idx'
    if not path.exists():
        f=folder/'footer'
        tail=f.read_bytes()[-22:] if f.exists() else piece(size-22,22)
        magic,_,_,num,num2,n,ptr,_=struct.unpack('<4s4H2IH',tail)
        assert magic==b'PK\x05\x06' and ptr+n+22==size
        stream=piece(ptr,n)+tail
        assert zipfile.is_zipfile(BytesIO(stream))
        path.write_bytes(stream)
    return path.read_bytes()
idx=cd()
class Blocks:
    def __init__(self,i,v):self.i=i;self.v=v;self.pos=0
    def seek(self,offset,whence=0):
        self.pos=int([0,self.pos,size][whence]+offset)
        return self.pos
    def tell(self):return self.pos
    def seekable(self):return True
    def read(self,count=-1):
        at=self.pos
        b,ptr=(idx,size-len(idx)) if at>=size-len(idx) else (self.v,self.i)
        if count<0:count=len(b)
        assert at>=ptr
        data=b[at-ptr:at-ptr+count];self.pos+=len(data);return data
with zipfile.ZipFile(Blocks(0,b''))as z:
    members={Path(k.filename).name:k for k in z.infolist()if not k.is_dir()}
    print(len(members),'index entries',list(members)[:4],flush=True)
    for key in ['ast001_au0.txt','ast001_au0.obj','ast098_au0.obj']:
        k=members[key];print(key,k.header_offset,k.compress_size,k.file_size,flush=True)
def fetch(key):
    k=members[key];path=folder/key
    assert path.parent==folder
    if not path.exists()or path.stat().st_size!=k.file_size:
        n=k.compress_size+min(480,size-k.header_offset-k.compress_size)
        data=piece(k.header_offset,n)
        with zipfile.ZipFile(Blocks(k.header_offset,data))as z:
            out=z.read(k.filename)
            assert k.file_size==len(out)
            path.write_bytes(out)
    contents=path.read_bytes()
    assert len(contents)==k.file_size and zlib.crc32(contents)==k.CRC,key
    return key,hashlib.sha256(contents).hexdigest()
def files():
    count=int(sys.argv[1]) if len(sys.argv)>1 else 98
    for i in range(1,count+1):
        for au in os.getenv('AU','au0').split(','):
            for ext in os.getenv('EXT','obj').split(','):
                yield f'ast{i:03d}_{au}.{ext}'
if __name__=='__main__':
    listing=list(files())
    assert all(k in members for k in listing)
    log={}
    with ThreadPoolExecutor(int(os.getenv('WORKERS','5'))) as pool:
        for i,(key,sha) in enumerate(pool.map(fetch,listing)):
            log[key]=sha
            if i%4==0:print(i,key,flush=True)
    prefix='hashes-'if os.getenv('EXT','obj')=='obj'else 'other-hashes-'
    (folder/(prefix+str(len(log))+'.json')).write_text(json.dumps(log,indent=1))
    print(len(log),'CRC verified')

