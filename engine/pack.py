"""Build a small, typed, gzip-compressed rig shared by the live renderer and Blender."""
from geom import *
import mh,portrait,gzip,struct,zlib,edge_guides
def store(file,a,info):
 out=bytearray();d={}
 for name,val in a.items():
  val=np.ascontiguousarray(val)
  assert np.isfinite(val).all(),name
  d[name]=[len(out),val.dtype.str[1:],val.size]
  out.extend(val.tobytes());out.extend(b'\0'*(-len(out)%4))
 meta=json.dumps({'head':info,'arrays':d},ensure_ascii=False,separators=(',',':')).encode()
 meta+=b' '*(-len(meta)%4)
 contents=gzip.compress(struct.pack('<I',len(meta))+meta+out,compresslevel=6,mtime=0)
 Path('build/'+file).write_bytes(contents)
 print(file,len(out),'->',len(contents),flush=True)
def packv(p):return np.rint(p*100).astype('i2')
def ind(p):
 # Signed deltas of the flattened triangle strip; decompress with a running sum.
 return np.diff(p.ravel(),prepend=0).astype('i4')
def U(a):return np.rint(clamp(a)*255).astype('u1')
def morphs(p,w,v=None,face=True):
 x,y,z=p.T;ax=abs(x);s=np.sign(x)
 m={}
 def add(k,dx=0,dy=0,dz=0):
  m[k]=np.stack(np.broadcast_arrays(dx,dy,dz,x)[:3],1)
 g=gauss
 # Soft tissue thickness and attachments
 cheek=g(ax-42,22,y+44,24,z-9,24)*smooth(11,31,ax)
 buccal=g(ax-48,15,y+57,16,z+8,17)*smooth(18,35,ax)
 muscle=g(ax-55,13,y+60,21,z+38,22)
 temple=g(ax-65,12,y-15,27,z+23,22)
 ear=g(ax-80,11,y+21,27,z+81,16)*smooth(55,78,ax)
 add('cheekFill',s*(cheek*2.9+buccal*2.6),-.54*buccal,cheek*4.4+buccal*1.12)
 add('masseter',s*muscle*5.6,-muscle*.92,muscle*.82)
 add('temple',s*temple*4.9,temple*.4,temple*1.18)
 add('ears',s*ear*5.1,(y+20)*.166*ear,ear*5.8)
 # Upper / lower lip masks from the mouth-opening topology rather than world Y.
 lit=w['lower'];L=w['lip'];U1=(1-lit)*L;L1=lit*L
 corner=g(ax-28,11,y+69,9,z-13,11)
 philtrum=g(x,14,y+60,9,z-23,9); chin=g(x,22,y+88,10,z-17,15)
 from labial import lip_form
 m.update(lip_form(p,w))
 add('philtrum',.35*s*L,-3.36*g(x,26,y+69,14,z-20,13),.38*L)
 add('smile',s*(3.95*corner+1.1*cheek-.45*buccal),6.25*corner+1.64*cheek+1.01*U1+.27*L1,-2.8*corner+1.74*cheek-.62*L)
 add('wide',x*.21*L+s*2.5*corner,1.4*corner+.84*U1-.99*L1,-1.54*corner-1.3*L)
 add('round',x*(-.39*L-.14*corner),.98*U1-.68*L1+.38*corner,5.9*L+6.22*corner+1.24*philtrum)
 add('part',-.055*x*L,3.28*U1-3.16*L1+.73*philtrum-1.26*chin,.66*U1-.53*L1)
 add('bite',0,1.77*L1+.42*U1,-3.86*L1+.34*U1)
 add('press',.026*x*L,-.17*U1+.14*L1,-.72*L)
 add('sneer',s*(.77*philtrum+.75*corner),2.9*philtrum+.81*U1+.66*cheek,.9*philtrum)
 nares=g(ax-16,7,y+43,6,z-23,8)
 add('flare',1.87*s*nares,1.16*nares,.34*nares)
 lid=w['lid'];lo=w['lo'];hi=w['hi']
 u=(ax-32.7)/13.9
 bell=clamp(1-(u/1.06)**2)
 # Upper lid rolls over the corneal dome, lower lid rises only a fraction.
 blinkY=-(5.88*bell+.26)*hi+(1.15*bell+.21)*lo
 blinkZ=-.35*bell*hi+.2*lo
 add('blinkL',-.12*s*bell*hi*(x>0),blinkY*(x>0),blinkZ*(x>0))
 add('blinkR',-.12*s*bell*hi*(x<0),blinkY*(x<0),blinkZ*(x<0))
 add('eyeSize',s*(ax-32.7)*.124*lid,(2.04*hi-1.33*lo)*bell,(-.18*hi+.03*lo)*bell)
 add('slant',s*.36*lid,(ax-28)*.173*lid,.24*lid)
 add('squint',0,1.96*lo*bell-.44*hi*bell+.91*cheek,.6*lo*bell+.54*cheek)
 add('lookLift',0,(1.16*hi+.57*lo)*bell,-.23*hi*bell)
 brow=g(ax-31,24,y-21,12,z-17,17)*smooth(4,17,ax)*smooth(2,14,y)
 medial=g(ax-14,16,y-18,13,z-18,13)*smooth(0,10,y)
 add('raise',-.36*s*brow,6.83*brow+1.58*medial,.45*brow)
 add('knit',-s*2.5*medial*smooth(1,12,ax),-3.45*medial-.76*brow,.94*medial)
 add('larynx',0,2.55*g(x,22,y+145,18,z+49,21),1.14*g(x,17,y+140,13,z+48,15))
 from controls import controls
 return controls(p,w,m)
def skin_weights(p,T,vis,vs):
 x,y,z=p.T;ax=abs(x)
 O=T@mh.morph('mouth-open')[vis]
 C=T@(mh.morph('eye-left-closure')+mh.morph('eye-right-closure'))[vis]
 # Weight from a reference open pose. Retain the rigid mandible at the chin.
 lower=smooth(-4,-22,O[:,1])
 jaw=smooth(.04,.94,clamp((-O[:,1]+.5)/28.5))
 angle=smooth(-36,-85,y)*smooth(-92,-40,z)*smooth(-147,-108,y)
 jaw=mix(jaw,angle,smooth(20,54,ax)*.8)
 jaw*=smooth(-145,-110,y)
 jaw=mix(jaw,np.ones_like(jaw),smooth(-79,-94,y)*smooth(-45,-2,z)*smooth(-131,-115,y))
 lip=gauss(x,25,y+70,8.7,z-23,10)
 # Eyelid labels inherited from the source cage, smooth falloff into the adjacent skin.
 side=gauss(ax-32,19,y,12,z-14,13)
 lid=smooth(25,12,abs(ax-32.7))*smooth(17,4,abs(y))*smooth(3,11,z)
 rim=smooth(19,13,abs(ax-32.7))*smooth(4,11,z)
 line=-1.57+.107*(ax-32)+.008*(ax-32)**2
 upper=mix(smooth(line-.86,line+.33,y),smooth(-.17,-1.1,C[:,1]),smooth(12,6,abs(y)))
 hi=upper*rim*smooth(13,4.6,y)
 lo=(1-upper)*rim*smooth(-13,-4.3,y)*smooth(1.5,-1.6,y)
 from hinge import blend
 jaw=blend(p,jaw,lower)
 return dict(lip=lip,lower=lower,jaw=jaw,lid=lid,hi=hi,lo=lo)
def into(a,info,p,w,face=True,f=None):
 M=edge_guides.couple(p,morphs(p,w,face=face))
 from membrane import fair_fields
 import fascia
 fascia.additional(p,M)
 fascia.transfer(p,f,M,w)
 fair_fields(p,f,w,M)
 a['jaw']=U(w['jaw'])
 fascia.capture_pads(M,w['jaw'])
 info['morphs']={}
 for k,v in M.items():
  thr=.018 if face else .028
  scale=max(abs(v).max(),.1)/127.
  i=np.nonzero(np.max(np.abs(v),axis=1)>max(thr,.5*scale))[0]
  if not len(i):continue
  a[k+'I']=np.diff(i,prepend=0).astype('u4')
  a[k+'D']=np.rint(v[i]/scale).astype('i1')
  info['morphs'][k]=float(scale)
def skin():
 p,vs,f,vid,ix,uv,T,vis=portrait.prepare()
 weights=skin_weights(p,T,vis,vs);occ=np.load('build/ao.npy')
 a=dict(P=packv(p),F=ind(ix),V=vid.astype('u4'),UV=np.rint(uv*65535).astype('u2'),ao=U(occ),jaw=U(weights['jaw']))
 info={'mesh':'skin','edges':edge_guides.surface((p,f))}
 into(a,info,p,weights,f=f)
 store('face.bin',a,info)
 # Small oral bundle included here so normal skin mode does not require the atlas download.
def anatomy():
 A=np.load('build/atlas.npz');o=np.load('build/ao_anat.npz');p=A['p'];ids=A['id'];f=A['f']
 J=json.loads(Path('build/parts.json').read_text())
 def extract(choose,path):
  meta=[];vs=0;fs=0
  for P in J:
   if P['id'] in choose:
    nv=P['ve']-P['vs'];nf=P['fe']-P['fs']
    meta.append(dict(P,vs=vs,ve=vs+nv,fs=fs,fe=fs+nf))
    vs+=nv;fs+=nf
  m=np.isin(ids,list(choose));idx=np.cumsum(m)-1
  F=idx[f[m[f[:,0]]]];P=p[m];I=ids[m]
  assert F.max()<=len(P)-1
  from hinge import internal
  a=dict(P=packv(P),F=ind(F),ID=I.astype('u2'),ao=U(o['ao'][m]),oc=U(o['all'][m]),jaw=U(internal(P,I,A['jaw'][m])),uv=np.rint(A['uv'][m]*64).clip(-32767,32767).astype('i2'),tendon=U(A['tendon'][m]),root=U(A['root'][m]))
  info={'mesh':path,'parts':meta,'morphs':{}}
  if path=='atlas':
   # Label muscle-driven details separately from rigid supports.
   mobile=((I>=68)&(I<=115))|(I>=171)|(I==116)|(I==117)
   lip=A['lip'][m];lid=A['lid'][m];x,y,z=P.T
   hi=clamp(lid);lo=clamp(-lid)
   w=dict(lip=abs(lip),lower=clamp(-lip*1.5+.03),lid=abs(lid),hi=hi,lo=lo)
   Ms=edge_guides.couple(P,morphs(P,w,face=False),I);info['morphs']={}
   import fascia
   from orbital import eyelid
   a.update(eyelid(P,I))
   fascia.additional(P,Ms)
   joint=internal(P,I,A['jaw'][m])
   fascia.attach_pads(P,I,Ms,joint)
   a['jaw']=U(joint)
   for k,d in Ms.items():
    if k.startswith('ear') or k=='eyeDepth':continue
    fac=.86
    if k in ('cheekFill','temple'):fac=.61
    if k=='masseter':fac=1.04
    if k=='larynx':fac=1.07
    if k.startswith('blink'):fac=1.28
    if 'Pad' in k:fac=.93
    m=mobile.copy()
    if k in ['wingY','wingZ','nostril','tipWidth','columella','noseLength','rootWidth']:m|=(I>=22)&(I<=26)
    if k=='gonialShape':m|=(I==21)
    if k in ['cheekFill','buccalPad','malarPad','mentalPad','browPad','submental','jowl']:d*=np.where(I>=250,1.,.49)[:,None]
    d[~m]=0;d*=np.where(I>=250,1.,fac)[:,None]
    i=np.nonzero(np.max(np.abs(d),axis=1)>.036)[0]
    if not len(i):continue
    sc=abs(d).max()/127.;a[k+'I']=np.diff(i,prepend=0).astype('u4');a[k+'D']=np.rint(d[i]/sc).astype('i1')
    info['morphs'][k]=float(sc)
  store(path+'.bin',a,info)
 teeth=set(range(31,62))
 extract(teeth,'oral')
 extract(set(np.unique(ids))-teeth,'atlas')
def fields():
 D=np.load('build/elastic.npz')
 info=json.loads(Path('build/elastic.json').read_text())
 info.update({'off':D['off'].tolist(),'dims':D['dims'].tolist(),'scale':.0625})
 A=np.load('build/avatar.npz')
 info['body']={'dims':list(A['v'].shape[:3]),'off':A['off'].tolist(),'step':float(A['step'])}
 store('fields.bin',{'B':np.rint(D['modes']/info['scale']).clip(-127,127).astype('i1'),'W':A['v']},info)
if __name__=='__main__':
 skin();anatomy();fields()

