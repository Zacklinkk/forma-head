"""Cut Qwen recordings at the joint minima of sound power and voiced energy.
Use all detected syllables including insertions; mismatches do not shift later boundaries.
"""
from voice_slice import *
def transcript(G,tokens,tt):
 # A few isolated sounds get transcribed as Latin words in the multilingual decoder.
 maps={'o':'欧','p':'批','no':'耨','v':'微','yo':'哟','hooma':'剖'}
 token=[(maps.get(a.strip().lower(),a.strip()),float(b))for a,b in zip(tokens,tt)if re.search('[一-鿿a-zA-Z]',a)]
 token=[(a,t)for a,t in token if len(a)>0]
 n=len(token);m=len(G)
 D=np.zeros((m+1,n+1));D[0,:]=np.arange(n+1);D[:,0]=np.arange(m+1)
 C=np.zeros((m,n))
 for i,(k,c)in enumerate(G):
  for j,(a,t) in enumerate(token):
   C[i,j]=0. if a==c else .02 if k in piny(a) else .94
   D[i+1,j+1]=min(D[i,j]+C[i,j],D[i+1,j]+1.,D[i,j+1]+1.)
 idx={}
 while m*n:
  if abs(D[m,n]-D[m-1,n]-1.)<.001:m-=1;continue
  if abs(D[m,n]-D[m,n-1]-1.)<.001:n-=1;continue
  m-=1;n-=1;idx[n]=(m,bool(C[m,n]<.5))
 return idx,token

def cuts(y,expected):
 hop=120
 sig=np.pad(y,(0,-len(y)%hop)).reshape(-1,hop).astype(float)
 raw=np.std(sig,1);low=np.std(signal.sosfilt(signal.butter(3,1250,fs=FS,output='sos'),sig.ravel()).reshape(sig.shape),1)
 def normalize(z,sig):return gaussian_filter1d(np.minimum(1.,z/(np.percentile(z,95)+.001)),sig)
 W=normalize(raw,1.18);V=normalize(low,1.6);N=len(raw);n=len(expected)
 time=(np.arange(N+1)*hop/FS)
 K=np.r_[0.,np.cumsum(V)]
 def reward(a):return np.r_[np.minimum(a,np.r_[0.,a[:-1]]),0.]
 cost=(reward(W)**.69*.91+reward(V)**.62)*2.3
 peaks=np.maximum.accumulate(np.rint(np.asarray(expected)*FS/hop)).astype(int)
 # A boundary can be either a local minimum or a long intervening silence.
 paths=[];prev=np.array([0]);rank=np.array([0.])
 strong=V>.174
 hmax=np.maximum.accumulate(np.where(strong,np.arange(N),-1))
 hmin=np.minimum.accumulate(np.where(strong,np.arange(N),N)[::-1])[::-1]
 for j in range(n):
  t=peaks[j];a=prev[None,:]
  if j==n-1:idx=np.array([N])
  else:
   u=peaks[j+1]
   idx=np.arange(max(1,t+6,u-112),min(N,u+34))
   if len(idx)==0:idx=np.array([min(N-1,t+8)])
  b=idx[:,None]
  voiced=np.maximum(K[b]-K[a],0)
  score=rank[None,:]+cost[b]
  P=hmin[np.minimum(a,N-1)];Q=hmax[b-1]
  duration=np.maximum(Q-P+1,0.)
  # The decoder marks the syllable near its consonant attack. Minimise
  # discontinuity without throwing away the attack of an unvoiced fricative.
  score+=.52*((P-t-1.)/16.)**2
  score+=.25*((duration-38.)/25.)**2+.21*((voiced-19.)/13.)**2
  score+=.024*np.maximum(t-Q+10.,0.)**2
  score+=.11*np.maximum(6.9-voiced,0.)**2+.04*np.maximum(17.-duration,0.)**2
  if j<n-1:
   score+=.17*((b-u+4.)/18.)**2+.044*np.maximum(b-u-8.,0.)**2
  score[b-a<12]=1.e18;pick=np.argmin(score,1)
  rank=score[np.arange(len(idx)),pick];paths.append((pick,idx));prev=idx
 ends=[];k=0
 for picks,idx in paths[::-1]:ends.append(int(idx[k]));k=picks[k]
 ends=[0]+ends[::-1];out=[]
 for a,b,t in zip(ends,ends[1:],peaks):
  sig=W[a:b];good=np.flatnonzero(sig>max(.029,.043*sig.max()))if len(sig)else []
  if len(good)==0:out.append([0,0,0.,0.]);continue
  l=max(a,a+good[0]-2);r=min(b,a+good[-1]+3)
  low=V[l:r];k=np.argmax(low>max(.079,.25*low.max()))
  qual=.45*max(0,1.-abs(l-t)/23.)+.43*(2-W[l]-W[r-1])+.48*min(1.,float(low.sum())/14.)
  out.append([int(l*hop),int(r*hop),round(float(k+.5)*.005,4),round(float(qual),4)])
 return out
def annotate():
 folder=Q/'units';candidates={};asr=ASRCheck()
 for filename,prefix in [('requested','line'),('extra','fix'),('redo','redo')]:
  if not (folder/(filename+'.json')).exists():continue
  Gs=json.load(open(folder/(filename+'.json')))
  for i,G in enumerate(Gs):
   file=folder/(prefix+'-%02d.wav'%i)
   if not file.exists():continue
   y=decode(file)
   content,tk,tt=asr(signal.resample_poly(y,2,3),16000)
   mapping,token=transcript(G,tk,tt)
   seg=cuts(y,[t for a,t in token])
   flags=[]
   for j,(idx,same)in mapping.items():
    k,c=G[idx];a,b,o,ph=seg[j];heard,T=token[j]
    if a>=b:continue
    amp=float(np.std(y[a:b]));dur=(b-a)/FS
    m=dict(char=c,heard=heard,same=same,file=file.name,a=a,b=b,onset=o,energy=amp,confidence=ph,ctc=T)
    if not same or ph<.82 or amp<.015 or dur<.106:flags.append((k,heard,round(a/FS,2),round(dur,2)))
    candidates.setdefault(k,[]).append(m)
   print(file.stem,content,flags,flush=True)
 Path('build/qwen/candidates.json').write_text(json.dumps(candidates,ensure_ascii=False,indent=1))
if __name__=='__main__':annotate()
