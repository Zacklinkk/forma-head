from ear_view import *
def paths(V,axis,value,sign=1):
 k=(V[:,axis]-value)
 sel=F[((k[F].min(1)<=0)&(k[F].max(1)>0))]
 ids=np.unique(sel)
 if not len(ids):return []
 p=V[ids];mask=(p[:,0]*sign>51)&(p[:,2]<-36)&(p[:,2]>-113)&(p[:,1]<31)&(p[:,1]>-70)
 keep=np.zeros(len(V),bool);keep[ids]=mask
 tri=sel[keep[sel].any(1)]
 Edges={};loc={}
 for face in tri:
    line=[]
    for v,w in zip(face,np.roll(face,-1)):
        if (k[v]>0)==(k[w]>0):continue
        name=tuple(sorted((int(v),int(w))))
        line.append(name)
        if name not in loc:loc[name]=V[v]+(V[w]-V[v])*k[v]/(k[v]-k[w])
    if len(line)!=2:continue
    a,b=line;Edges.setdefault(a,set()).add(b);Edges.setdefault(b,set()).add(a)
 lines=[]
 while Edges:
    key=next((i for i in Edges if len(Edges[i])==1),next(iter(Edges)))
    line=[loc[key]]
    while key in Edges:
        n=Edges.pop(key)
        if not n:break
        nex=next(iter(n))
        if nex in Edges:Edges[nex].remove(key)
        key=nex;line.append(loc[key])
    if len(line)>=4:lines.append(np.stack(line))
 return lines
def section(V,axis,value):
 v=paths(V,axis,value)
 print(value, end=':')
 for line in v:
    q=line[:,[0,2 if axis==1 else 1]]
    c=cv2.approxPolyDP(q.astype('f'),.44,False).reshape(-1,2)
    print(' ',np.round(c,1).tolist(),end=';')
 print()
if __name__=='__main__':
 v=load(sys.argv[1]) if len(sys.argv)>1 else load('rest')
 for y in [10.13,6.35,4.61,.63,-7.06,-14.97,-26.11,-35.12,-41.13,-44.91]:section(v,1,y)

