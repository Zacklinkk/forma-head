from pathlib import Path
import sys,zlib,struct,json,re
root=Path('build/v75')
d=root/'synth1000';d.mkdir(exist_ok=True)
source=root/'synth1000.complete'
if not source.is_file():source=root/'synth1000.zip'
s=source.open('rb')
seen=set();jobs=[]
while True:
 a=s.read(30)
 if len(a)<30:break
 fields=struct.unpack('<4s5H3I2H',a)
 if fields[0]!=b'PK\x03\x04':break
 assert fields[2:4]==(0,0)
 name=s.read(fields[-2]).decode()
 assert re.fullmatch(r'\d+(_seg\.png|_ldmks\.txt|\.png)',name)
 s.read(fields[-1]);body=s.read(fields[-4])
 if len(body)!=fields[-4]:break
 assert zlib.crc32(body)==fields[6]
 (d/name).write_bytes(body);seen.add(name)
for i in range(int(sys.argv[1])):
 k=f'{i:06d}'
 if not all(k+suffix in seen for suffix in ['.png','_ldmks.txt','_seg.png']):break
 jobs.append(dict(id=k,path=str(d/(k+'.png')),mask=True))
print('first',len(jobs),'images complete')
(root/'pilot-jobs.json').write_text(json.dumps(jobs))

