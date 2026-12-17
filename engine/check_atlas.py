from native import *
D=np.load('build/atlas.npz');meta=json.load(open('build/parts.json'))
S=np.load('build/p0.npz')
p=D['p'];f=D['f'];ids=D['id'];n=norm(p,f)
s=S['p'];sf=S['f'];sn=norm(s,sf)
print('nearest',np.min(p,0),np.max(p,0))
b=(ids<27)|((ids>=31)&(ids<=58))|((ids>=158)&(ids<=170))
sh=ao(p,f[b[f[:,0]]],n,res=1776,count=86,radius=420.)
sb=ao(p,f,n,res=1776,count=92,radius=420.)
occ=mix(sh,sb,np.where(b,.02,1))
np.savez('build/ao_anat.npz',ao=occ,all=sb)
print('AO',np.percentile(occ,[5,25,50,75,98]))
c=np.tile([.83,.365,.31],(len(p),1))
c[b]=[.95,.866,.70];c[(ids>=22)&(ids<=26)]=[.61,.83,.83];c[(ids>=31)&(ids<=58)]=[1,.97,.925]
c[(ids>=120)&(ids<=121)]=[.9,.79,.63];c=mix(c,np.array([.9,.74,.67]),D['tendon'][:,None])
for k in range(2):
 use=~np.isin(ids,[195]) if k else b
 proof('qa/fit%d.png'%k,p,f[use[f[:,0]]],n=n,c=c,shadow=.22+.78*(sb if k else sh),w=700,h=828,half=139,center=(0,-25,-48),yaw=31)
for a in [0,65]:
 proof('qa/layer%d.png'%a,np.r_[p,s],np.r_[f,sf+len(p)],n=np.r_[n,sn],c=np.vstack([c,np.tile([.67,.72,.76],(len(s),1))]),w=710,h=894,half=148,center=(0,-36,-54),yaw=a)

