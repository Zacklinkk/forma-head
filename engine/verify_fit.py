"""Evaluate sampled internal clearances and relative slip on paired anchors after deformation."""
from envelope import *
from geom import *
from scipy.spatial import cKDTree
path=Path('build/attachment-qa')
f=np.fromfile(path/'skin.tri','u4').reshape(-1,3)
j=np.fromfile(path/'atlas.id','u2');k=np.fromfile(path/'oral.id','u2');id_all=np.r_[j,k]
atlas=np.load('build/atlas.npz')
all_ids=atlas['id'];mask=(all_ids>=31)&(all_ids<62)
ind=np.where(mask,np.cumsum(mask)-1+len(j),np.cumsum(~mask)-1)
links=np.load('build/attachments.npz');tri=ind[links['tri']];v=links['vertices'];b=links['bary'];normal=links['n']
jaw=links['bands'][v]>.12
padmap=np.load('build/padmap.npz');results={}
def qdist(x):return np.round(np.percentile(x,[5,50,95,100]),4).tolist()
for name,ctrl,*_ in json.load(open(path/'inputs.json')):
 skin,internal,oral=[np.fromfile(path/(name+'.'+tag),'f4').astype('f8').reshape(-1,3)for tag in ['skin','atlas','oral']]
 a=np.r_[internal,oral]
 T=skin[f]
 n=unit(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]))
 occ,d,caps=evaluate(skin,f,a,id_all,False)
 bad={k:[row['penetrating'],row['clearance']]for k,row in occ.items()if row['penetrating']}
 allCount=sum(v['n']for v in occ.values())
 if name=='basis':baseSkin=skin;baseInternal=a
 diff=(skin-baseSkin)[v]-((a-baseInternal)[tri]*b[:,:,None]).sum(1)
 axial=(diff*normal).sum(1)
 slide=np.linalg.norm(diff-axial[:,None]*normal,axis=1)
 pads={}
 for key in padmap:
  px=padmap[key];outer,inner=np.split(internal[j==int(key)],2)
  now=np.linalg.norm(skin[px]-outer,axis=1)
  deep=np.linalg.norm(outer-inner,axis=1)
  pads[key]=[qdist(now),qdist(deep)]
 stats=dict(probed=allCount,bad=bad,borderCount=int(jaw.sum()),slip=qdist(slide[jaw]),normal=qdist(abs(axial[jaw])),pads=pads)
 results[name]=stats
 print(name,'outside sampled envelope',sum(p[0] for p in bad.values()),'of',allCount,bad,'jaw p95 slip',stats['slip'][2],flush=True)
writejson('qa/attachments.json',results)

