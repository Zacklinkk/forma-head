"""Aggregate the signed and absolute anterior depth differences. Report the
validation split only; no vertex arrays, surfaces or individual scans leave here."""
from ast_depth import *
from scipy.sparse import csr_matrix
q=Path('qa/v75')
ids=[k for k in range(9,99)if (out/f'scan-{k:03d}.npz').exists()]
if '--complete'in sys.argv:
 assert len(ids)==json.loads((q/'ast-report.json').read_bytes())['validation']['paired']
def unpack(i):
 d=np.load(out/f'scan-{i:03d}.npz')
 assert d['modes'].tolist()==modes
 return d['delta'].astype(float)
E=np.stack([unpack(k)for k in ids])
ok=np.isfinite(E[:,0])
assert np.array_equal(ok[:,None].repeat(len(modes),1),np.isfinite(E))
med=lambda x:round(float(np.nanmedian(x)),5)
def stats(X):
 Y=np.nanmean(abs(X),axis=-1)
 return {'medAbs':med(Y),'p90':round(float(np.percentile(Y,90)),5),
  'signed':med(np.nanmean(X,axis=-1))}
N,K,P=E.shape
X=base[check];x,y,z=X.T
regions={**{k:v[check]for k,v in zones.items()},'tip':(abs(x)<8)&(y< -26)&(y>=-44)&(z>28),'all':np.ones(len(X),bool)}
for name,Q in regions.items():
 assert sum(Q)>25
 assert np.min(ok[:,Q].sum(1))>0
r={}
r['n']=N;r['inputDraws']=P
r['common']=[int(t)for t in [ok.sum(1).min(),np.median(ok.sum(1)),ok.sum(1).max()]]
r['summary']={k:{t:stats(E[:,i,Q])for t,Q in regions.items()}for i,k in enumerate(modes)}
r['protocol']='On validation faces only, in a common orthographic front view after each 7-DOF alignment, subtract z of first ground-truth surface intersection at the same projected x,y from the sampled prediction z. Positive points towards viewer. Normalize by the standardized scan width. Keep rays present for every method per scan. Bin using the fixed seed, then take medians over scans. Eye openings, lip seam and all unsupported regions are blank.'
# Cells show a robust population summary. No raw target coordinates are saved.
nx,ny=33,39
gx=np.floor(x/4+nx*.5).astype(int);gy=np.floor((-36-y)/4+ny*.5).astype(int)
cell=gy*nx+gx
assert min(cell)>=0 and max(cell)<nx*ny
unique=np.where(np.bincount(cell)>=3)[0]
bins=csr_matrix((np.ones(P),(cell,np.arange(P))),shape=(nx*ny,P))[unique]
tot=(bins@ok.T).T
active=(tot>=2).sum(0)>=.9*N
def binmed(Z):
    hist=(bins@np.nan_to_num(Z).T).T
    return np.nanmedian(hist[:,active]/np.where(tot[:,active]>=2,tot[:,active],np.nan),axis=0)
r['grid']={'cols':nx,'rows':ny,'key':unique[active].tolist(),'scale':1000,'maps':{}}
for name in ['seed','frontal','three','known','rim','rimThree','volume']:
 D=E[:,modes.index(name)]
 r['grid']['maps'][name]={s:np.rint(binmed(a)*1000).astype(int).tolist()for s,a in [('abs',abs(D)),('signed',D),('delta',abs(D)-abs(E[:,modes.index('frontal')]))]}
tests={}
rng=np.random.default_rng(2721)
draws=rng.integers(0,N,size=(3000,N))
for a,b in [('frontal','three'),('three','known'),('three','neutral'),('frontal','rim'),('three','rimThree'),('three','volume')]:
    tests[a+'-'+b]={}
    for reg,Q in regions.items():
        sm=lambda mode:np.nanmean(abs(E[:,modes.index(mode),Q]),axis=1)
        change=sm(b)-sm(a)
        tests[a+'-'+b][reg]=dict(wins=int((change<0).sum()),median=med(change),
            ci=np.percentile(np.median(change[draws],axis=1),[2.5,97.5]).round(5).tolist())
r['paired']=tests
print(r['n'],r['common'],sum(active))
for k,t in r['summary'].items():
 print(k,*[str(round(z['medAbs'],3))for z in t.values()])
file=q/('depth-report.json'if '--complete'in sys.argv else 'depth-preview.json')
file.write_text(json.dumps(r,separators=(',',':'),allow_nan=False))
