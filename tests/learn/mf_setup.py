"""Build a camera catalog of neutral open-eye frames in Multiface v1.
Read the first tar header per camera. Compression sizes of adjacent frames
are similar. Predict the *location of the next directory header* only, then
verify the tar checksum, camera name and path. No guessed pixel boundaries.
"""
from multiface import *
v1=[1,2,3,4,5,6,7,8,10,11]
def neutral(n):
 return [a.split()[-1] for a in(path(n)/'frame_list.txt').read_text().splitlines()if a.startswith(sub+' ')]
def mid(n):
 f=sorted(neutral(n));return f[len(f)//2]
def geometry_list(n):return [mid(n)+suffix for suffix in ['.obj','_transform.txt']]
def camera_order(n):
 return [key+'/'+mid(n)+'.png'for key in json.loads((path(n)/'cameras.json').read_text())]
def directories(n):
 p=path(n);get=client(n);name='images--'+sub+'.tar'
 size=json.loads((p/'sizes.json').read_text())[name]
 cameras=[q[0]for q in [x.split()for x in (p/'KRT').read_text().splitlines()]if len(q)==1]
 N=len(neutral(n));f=p/'headers.jsonl'
 rows=[json.loads(v)for v in f.read_text().splitlines()]if f.exists()else[]
 def parse(buf,lo):
    return tarfile.TarInfo.frombuf(buf[lo:lo+512],'utf-8','strict')
 def near(offset,reach=153600):
    a=max(0,offset-reach)
    raw=get(name,a,min(size-a,2*reach+2048))
    j=0
    while (j:=raw.find(b'ustar',j))!=-1:
      pos=j-257;j+=5
      if pos<0 or pos%512:continue
      try:info=parse(raw,pos)
      except tarfile.HeaderError:continue
      if info.isdir() and Path(info.name).name in cameras:return a+pos,raw[pos:pos+1024]
    return None,None
 def find(start):
    pos=start
    while pos+512<size:
        v=get(name,pos,min(1024,size-pos))
        if not v.strip(b'\x00'):break
        info=parse(v,0)
        if info.isdir() and Path(info.name).name in cameras:return pos,v
        pos+=512+512*((info.size+511)//512)
    return None,None
 if not rows:
    pos,buffer=find(0)
 else:
    pos,buffer=find(rows[-1]['offset']+512)
 with f.open('a')as out:
    while pos is not None:
        a=parse(buffer,0)
        if len(buffer)<1024:buffer=get(name,pos,1024)
        b=parse(buffer,512)
        cam=Path(a.name).name
        assert cam in cameras and b.isfile() and Path(b.name).parent.name==cam
        entry=dict(id=cam,offset=pos,file=b.name,size=b.size)
        if any(u['id']==cam for u in rows):raise ValueError(cam)
        rows.append(entry)
        out.write(json.dumps(entry)+'\n');out.flush()
        span=512*((b.size+511)//512)+512
        guess=pos+512+span*N
        if abs(size-guess)<span*.57:break
        if guess<size:
            off,buffer=near(guess)
            if off is None:off,buffer=near(guess,620544)
        else:off=None
        if off is None:off,buffer=find(pos+512+span)
        pos=off
 print(n,'cameras',len(rows),len(cameras),flush=True)
def selected(n):
 p=path(n);get=client(n);name='images--'+sub+'.tar'
 ids=set(camera_order(n));cameras=set(q.split('/')[0]for q in ids)
 rows=[json.loads(v)for v in (p/'headers.jsonl').read_text().splitlines()]
 f=p/'selected.jsonl'
 done={json.loads(s)[0]for s in f.read_text().splitlines()}if f.exists()else set()
 with f.open('a')as out:
    for q in rows:
        if q['id']not in cameras:continue
        key=q['id']+'/'+mid(n)+'.png'
        if key in done:continue
        off=q['offset']+512
        for _ in range(len(neutral(n))):
            r=get(name,off,512)
            h=tarfile.TarInfo.frombuf(r,'utf-8','strict')
            stop=off+512+512*((h.size+511)//512)
            if h.name.endswith('/'+key):
                out.write(json.dumps([key,off+512,stop,h.size])+'\n');out.flush()
                done.add(key);break
            off=stop
 if ids!=done:raise ValueError([n,'missing',ids-done])
 (p/'images-catalog.jsonl').write_bytes(f.read_bytes())
 print(n,'found',len(done),flush=True)
if __name__=='__main__':
 with ThreadPoolExecutor(4)as pool:
    list(pool.map(directories if sys.argv[1]=='index'else selected,list(map(int,sys.argv[2:]))or v1))
