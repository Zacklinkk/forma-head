from strata import *
path=Path("build/hairlines")
F=np.fromfile(path/'skin.u32','u4').reshape(-1,3)
records=[]
for k in range(6):
 for name in ['high','low']:
  tag=str(k)+'-'+name
  skin=np.fromfile(path/(tag+'.skin'),'f4').reshape(-1,3).astype(float)
  roots=np.fromfile(path/(tag+'.roots'),'f4').reshape(-1,3).astype(float)
  d,j,t=Surface(skin,F).closest(roots)
  worst=int(np.argmax(d))
  result={'groom':k,'pose':name,'count':len(d),'gap':np.quantile(d,[.5,.95,1]).round(5).tolist(),'where':roots[worst].round(3).tolist(),'overLimit':int((d>.015).sum())}
  print(tag,result['gap'],result['overLimit'],result['where'],flush=True)
  records.append(result)
writejson('qa/roots.json',records)
assert not sum(r['overLimit'] for r in records)
