"""Serialize only an aggregate, rank-compressed regression operator.
No samples, IDs, names, imagery, per-person coefficients, or geometry labels.
Fixed little-endian signed 16-bit operators, byte-for-byte browser comparison.
"""
from joint import *
from selection import config
from input import root,old,read
from pixels import indices
import base64,hashlib,sys,json
def write(reg,name,profiles,source):
    q=compress(reg,bits=16,rank=100)
    word=lambda m:base64.b64encode(m.astype('<i2').tobytes()).decode('ascii')
    m=dict(code='forma.input.v1',rank=q['U'].shape[1],forms=q['features'],U=word(q['U']),V=word(q['V']),scale=q['scale'].tolist(),bias=reg['bias'].tolist(),center=reg['avg'].tolist(),keys=keys,lo=lo[:nk].tolist(),hi=hi[:nk].tolist(),nodes=nodes.tolist(),radius=radii.tolist(),indices=indices,cohort=profiles,source=source)
    u=np.unique(batch(name=='operator')['pid'])
    m['average']=np.mean(np.stack([label(i)for i in u]),axis=0).tolist()
    out=root/f'{name}.json'
    out.write_text(json.dumps(m,separators=(',',':'),allow_nan=False))
    print(name,q['U'].shape,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest(),flush=True)
    return q
def build(primary):
    d=batch(primary)
    c=config();reg=linear(d,c)
    count=int(len(np.unique(d['pid'])))
    name='operator' if primary else 'pilot'
    q=write(reg,name,dict(people=count,frames=len(d['pid'])),c)
    # Inputs here are development images or reference app fixtures.
    dev=combine(full(data(['validation'],'base')),subdata(d,np.char.startswith(d['names'],'textured-')&np.char.endswith(d['names'],'-0')))
    r=apply_model(dev,q)
    (root/(name+'-verify.json')).write_text(json.dumps(dict(zip(dev['names'],r.tolist()))))
    avg=np.mean(np.stack([label(i)for i in np.unique(d['pid'])]),axis=0)
    (root/(name+'-mean.json')).write_text(json.dumps(controls(avg)))
if __name__=='__main__':build('final'in sys.argv)
