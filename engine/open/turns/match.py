"""Evaluate *dark hair silhouettes*, scaled by pupils / matched camera, not photographic similarity.
Input is untouched RGB from the browser and from independent concept art. No image output.
Units below are approx mm in the template's projected plane.
"""
import cv2 as cv,numpy as np,json,sys
from pathlib import Path
import argparse
cv.setNumThreads(1)
AA=1.
y,x=np.mgrid[-150:331:1/AA,-228:191:1/AA]
cuts=[7,15,18,8,10,16,9,11,17]
# front mid-pupil x, y, projected between pupils distance, profile nose tip x,
# separate scale for profile, profile eye line, back center x, eye line, scale
anchor={
7:[316,311,124,1138,2,311,1597,311,2],
15:[316,314,124,1144,2,314,1600,314,2],
18:[314,300,126,1140,2,298,1598,302,2],
8:[313,299,124,1126,1.99,299,1598,299,2],
10:[316,301,127,1138,2,301,1608,302,2],
16:[307,246,101,1105,1.67,246,1591,246,1.69],
9:[311,300,122,1138,2,300,1592,300,2],
11:[314,300,126,1134,2,300,1601,300,2],
17:[313,302,124,1146,2,302,1600,302,2]}
def segment(img,U,V):
    # Bilinear sampling in a common frame, large dark regions connected to the head.
    rgb=cv.remap(img,U.astype('f'),V.astype('f'),cv.INTER_LINEAR,borderMode=cv.BORDER_CONSTANT,borderValue=(255,255,255))
    b,g,r=rgb.astype('f').transpose(2,0,1)
    dark=(.2*b+.6*g+.2*r<138)&(r-b<48)&(r-g<39)
    n,ids,stats,_=cv.connectedComponentsWithStats(dark.astype('uint8'))
    keep=stats[:,cv.CC_STAT_AREA]>(120*AA**2)
    keep[0]=False
    return keep[ids] & dark
def design_frame(k,a,width):
    X,Y,dist,tip,sc,eyes,rear,ey,sb=anchor[k]
    cx,cy,s={0:(X,Y,dist/62.45),90:(tip-108.4*sc,eyes,sc),180:(rear,ey,sb)}[a]
    low=([0,585 if k in [9,17] else 630,1279])[a//90]
    high=([580 if k in [9,17] else 631,1272,width])[a//90]
    return cx,cy,s,low,high


def mask(d,k,a):
    if d=='ideal':
        img=cv.imread('ideal/'+str(k)+'.png')
        cx,cy,s,low,high=design_frame(k,a,img.shape[1])
        U=cx+x*s; V=cy+(y+1.4)*s
        roi=(U>=low)&(U<high)&(V>=0)&(V<img.shape[0]-1)
        return segment(img,U,V)&roi,roi
    f=Path('analysis')/d/f'{k}-{a}'
    img=cv.imread(str(f)+'.png')
    cam=json.loads(f.with_suffix('.cam').read_text())
    s=cam['h']/cam['span']
    off=cam['pivot']+70 if a==90 else 0
    U=cam['w']*.5+(x-off)*s;V=cam['h']*.5+(y+cam['center'])*s
    roi=(U>=0)&(U<cam['w'])&(V>=0)&(V<cam['h'])
    return segment(img,U,V)&roi,roi
def row(m,q):
    indices=x[0,m[np.where(abs(y[:,0]-q)<2)[0]].mean(0)>.45]
    if not indices.size:return []
    i=np.where(np.diff(indices)>3)[0]
    slices=np.split(indices,i+1)
    return [(round(g[0]),round(g[-1])) for g in slices if len(g)>2]
def paired(d,cut,a):
    m,v=mask(d,cut,a)
    goal,roi=mask('ideal',cut,a)
    valid=v&roi
    if a==0:valid&=~((abs(x)<42)&(y>=-21)&(y<102))
    if a==90:valid&=~((x>74)&(y>=-21)&(y<102))
    return m,goal,valid

def stats(d,cut,a):
    m,goal,valid=paired(d,cut,a)
    both=(goal&m&valid).sum()
    either=((goal|m)&valid).sum()
    iou=both/max(either,1)
    py=y[m]
    bars=[-96,-60,-21,0,34,74,106,141,182,210,247,282,320]
    return dict(iou=round(float(iou),4),top=int(np.quantile(py,.002)),foot=int(np.quantile(py,.998)),
        bands={str(t):row(m,t) for t in bars if row(m,t)},area=round(len(py)*.001,2))
def main():
    p=argparse.ArgumentParser()
    p.add_argument('folder',nargs='+')
    p.add_argument('--cuts',default=','.join(map(str,cuts)))
    p.add_argument('--detail',action='store_true')
    for d in p.parse_args().folder:
        allscores={}
        for k in map(int,p.parse_args().cuts.split(',')):
            if d!='ideal' and not Path(f'analysis/{d}/{k}-180.cam').is_file():continue
            r=allscores[k]=[stats(d,k,a) for a in [0,90,180]]
            print(d,k,'iou',' '.join(f"{q['iou']:.2f}" for q in r), 'top',r[0]['top'],'ends',' '.join(str(q['foot'])for q in r),'area',' '.join(str(round(q['area']))for q in r))
            if p.parse_args().detail:
                for a,q in zip('fsb',r):print(a,' '.join(f"{k}:"+','.join(f'{lo}/{hi}'for lo,hi in b) for k,b in q['bands'].items()))
        Path(f'analysis/{d}-scores.json').write_text(json.dumps(allscores))
        if allscores:print(d,'mean',np.round(np.mean([[x['iou'] for x in v]for v in allscores.values()],0),3))
if __name__=='__main__': main()
