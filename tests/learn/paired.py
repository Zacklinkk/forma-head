"""Open calibrated photogrammetry. Digital Reality Lab, HSRD-100 CC BY 4.0.
https://huggingface.co/datasets/digitalrealitylab/HSRD-100
Select only needed metadata, geometry, and individual RGB files via byte ranges.
"""
import os,sys,json,subprocess,io,zipfile,zlib,struct,time,hashlib,re
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
root=Path('build/v76')
folder=root/'paired';folder.mkdir(exist_ok=True)
version='d4d8029fd97e4823573555a5812743d21553693a'
base='https://huggingface.co/datasets/digitalrealitylab/HSRD-100/'
def get(url,f,extra=None):
    if f.exists():return f
    retry=0
    while retry<=3:
        r=subprocess.run(['curl','-sSLf','--max-time','135',*(extra or []),url,'-o',str(f)+'.part'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        if not r.returncode:
            Path(str(f)+'.part').rename(f);return f
        retry+=1;time.sleep(.2+retry)
    raise ValueError(f.name,r.returncode)
def meta(entry):
    z=entry.split('/')[2]
    return json.loads(get(base+'raw/'+version+'/'+entry,folder/(z+'.json')).read_bytes())
def metadata():
    info=root/'hsrd-info'
    if not info.exists():get('https://huggingface.co/api/datasets/digitalrealitylab/HSRD-100',info)
    entries=[a['rfilename']for a in json.loads(info.read_bytes())['siblings']if a['rfilename'].endswith('pose_meta.json')]
    with ThreadPoolExecutor(max_workers=4)as pool:
        for q in pool.map(meta,entries):
            x=q['accessories'];print(q['pose_id'],q['pose_type'],q['activity'],x.get('head'),x.get('face'),flush=True)
if __name__=='__main__'and 'meta' in sys.argv:metadata()
poses=['0015-023','0023-017','0027-053','0028-062','0040-004','0042-018','0081-054','0102-034','0112-018','0161-002']
def address(id,fmt):
 n,t=id.split('-');k=f'HSR{n}-Body-{t}';name='source' if fmt=='Images'else 'scans'
 return base+'resolve/'+version+f'/data/HSR{n}/{k}/{name}/{k}-{fmt}.zip'
def suffix(id,fmt):
 from depth_input import End
 p=folder/f'{id}-{fmt}.idx'
 if not p.exists():
    r=subprocess.run(['curl','-sSfL','--max-filesize','530000','--max-time','58','-r','-524288',address(id,fmt),'-D','-','-o',str(p)+'.tmp'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    k=re.findall(br"content-range:\s*bytes .*?/(\d+)",r.stdout,re.I)
    if r.returncode or not k:raise RuntimeError('Index not available for '+id+fmt+' '+str(r.returncode))
    p.write_bytes(struct.pack('<Q',int(k[-1]))+Path(str(p)+'.tmp').read_bytes())
    Path(str(p)+'.tmp').unlink()
 data=p.read_bytes();size=struct.unpack('<Q',data[:8])[0]
 return zipfile.ZipFile(End(data[8:],size)),size
def probe(x):
 try:
    z,size=suffix(*x)
    print(*x,size,len(z.filelist),[(k.filename,k.compress_size)for k in z.filelist[:4]],z.namelist()[-1],flush=True)
 except Exception as e:print('err',x,str(e)[:110])
if __name__=='__main__'and 'list' in sys.argv:
 with ThreadPoolExecutor(4)as pool:list(pool.map(probe,[(k,f)for k in poses for f in ('Images','Scan')]))
def grab(args):
 id,fmt=args
 path=folder/(id+'-'+fmt+'.zip')
 z,size=suffix(id,fmt)
 if not path.exists():
    # Short range requests can be retried independently on a slow link.
    block=14_000_000
    part=path.with_suffix('.temp')
    count=part.stat().st_size if part.exists()else 0
    url=address(id,fmt)
    with open(part,'ab')as g:
      for a in range(count,size,block):
        m=min(block,size-a)
        for trial in range(6):
            r=subprocess.run(['curl','-sSfL','--max-time','130','--max-filesize',str(m+100),'-r',f'{a}-{a+m-1}',url,'-D',str(path)+'.head'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            bounds=re.findall(br'content-range:\s*bytes\s*(\d+)-(\d+)/(\d+)',Path(str(path)+'.head').read_bytes(),re.I)
            Path(str(path)+'.head').unlink()
            if len(r.stdout)==m and bounds and list(map(int,bounds[-1]))==[a,a+m-1,size]:
                g.write(r.stdout);g.flush()
                if a==count or a//block%8==0:print(id,fmt,a+m,size,flush=True)
                break
            time.sleep(.22*trial+.24)
        else:raise ValueError((id,a,m,len(r.stdout)))
    assert part.stat().st_size==size
    part.rename(path)
 with zipfile.ZipFile(path)as check:
    assert check.testzip()is None
 print(id,fmt,'checked',size,flush=True)
if __name__=='__main__'and 'grab' in sys.argv:
 with ThreadPoolExecutor(3)as pool:
    list(pool.map(grab,[(id,'Scan')for id in poses if len(sys.argv)==2 or id in sys.argv[2:]]))
