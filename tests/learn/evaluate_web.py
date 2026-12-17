"""Nonlinear browser replay validation. Geometry, colour, and studio are
reported separately. Those last two use complete-person deletion predictions.
"""
from third import *
def cases(tag):
 rows=[]
 for label in ['clay','photo','studio']:
    d=root/f'{tag}-{label}'
    if not d.exists():continue
    keys=sorted(set(q.stem.rsplit('_',1)[0]for q in d.glob('*.f32')))
    rows.extend((d,k)for k in keys)
 with Pool(5)as pool:out=pool.map(score_one,rows)
 (root/(tag+'-scores.json')).write_text(json.dumps(out,allow_nan=False))
 for name in sorted(set(v['name']for v in out)):
    entries=[o['scores']for o in out if o['name']==name]
    for k in entries[0]:
        q=[d[k]for d in entries if k in d]
        v=np.mean([[s['relative'],s['lateral'],s['sections']['retreat'],s['sections']['inclination'],s['nose'],s['chin'],s['mouth']]for s in q],0)
        print(name,k,len(q),v.round(4).tolist(),flush=True)
if __name__=='__main__':cases(sys.argv[1])
